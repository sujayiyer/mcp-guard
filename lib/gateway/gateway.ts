import { fromJsonSchema, type AuthInfo, type CallToolResult, type JsonSchemaType, type McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { claimApproval, createApproval, type Approval } from "./approvals";
import { logCallEvent, newEvent, type CallEvent, type TraceStep } from "./log";
import { guardText, redactValue } from "./outputGuard";
import { evaluate, getPolicy, type CallFacts, type Verdict } from "./policy";
import { proxyToolCall } from "./proxy";
import { checkRateLimit } from "./ratelimit";
import { discoverTools, downstreamFor, GATEWAY_NAMESPACE, getServer, parseNamespaced, type NamespacedTool } from "./registry";
import type { ToolRecord } from "./scanner";

/** Per-call pipeline: auth (route) → policy → rate limit → approval → proxy → output guard → log. */
type Args = Record<string, unknown>;
type Base = Pick<CallEvent, "client" | "tool" | "args" | "policy_rule">;
type Extra = Partial<CallEvent> & { trace: TraceStep[] };

const json = (value: unknown, isError = false): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
  ...(isError ? { isError: true } : {}),
});

const since = (t: number) => Math.round((performance.now() - t) * 100) / 100;

function authStep(auth: AuthInfo | undefined): TraceStep {
  const ms = Number(auth?.extra?.authMs ?? 0);
  return { step: "auth", ms, outcome: auth ? "pass" : "block", detail: auth ? `client ${auth.clientId}` : "no client" };
}

/** Log an outcome that never reached a downstream server. */
const logShortCircuit = (base: Base, fields: Pick<CallEvent, "decision" | "status"> & Extra) =>
  logCallEvent(newEvent({ ...base, latency_ms: 0, bytes: 0, est_tokens: 0, flags: [], ...fields }));

/** Policy verdict; any failure to load or evaluate the policy fails closed. */
async function verdictFor(facts: CallFacts): Promise<Verdict> {
  try {
    return evaluate(await getPolicy(), facts);
  } catch (err) {
    console.error("[mcpguard] policy evaluation failed, denying", err);
    return { action: "deny", rule: "policy error (fail closed)", ruleIndex: null, rateLimit: { limit: 1, window_seconds: 1 } };
  }
}

/** Run the call downstream and log it. */
async function execute(base: Base, origin: string, extra: Extra): Promise<CallToolResult> {
  const { trace } = extra;
  const target = parseNamespaced(base.tool);
  const server = target && (await getServer(target.serverId));
  if (!target || !server) {
    trace.push({ step: "proxy", ms: 0, outcome: "error", detail: "server not found" });
    await logShortCircuit(base, { decision: "allow", status: "error", error: "server not found", ...extra });
    return json({ status: "error", message: `No server for ${base.tool}` }, true);
  }
  const started = performance.now();
  try {
    const proxied = await proxyToolCall(downstreamFor(server, origin), target.tool, base.args as Args);
    trace.push({ step: "proxy", ms: proxied.latencyMs, outcome: proxied.result.isError ? "error" : "pass", detail: `${server.id} · ${proxied.bytes} B raw` });
    const t = performance.now();
    const guarded = guardResult(proxied.result as CallToolResult);
    const bytes = Buffer.byteLength(JSON.stringify(guarded.result.content ?? []));
    const estTokens = Math.ceil(bytes / 4);
    trace.push({ step: "output_guard", ms: since(t), outcome: guarded.flags.includes("injection_suspected") ? "block" : "pass", detail: guarded.flags.length ? guarded.flags.join(", ") : "clean" });
    const flags = [...(extra.flags ?? []), ...guarded.flags];
    await logCallEvent(newEvent({ ...base, decision: "allow", ...extra, flags, latency_ms: proxied.latencyMs, bytes, est_tokens: estTokens, status: proxied.result.isError ? "error" : "ok" }));
    return guarded.result;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const ms = Math.round(performance.now() - started);
    trace.push({ step: "proxy", ms, outcome: "error", detail: message });
    await logCallEvent(newEvent({ ...base, decision: "allow", flags: [], ...extra, latency_ms: ms, bytes: 0, est_tokens: 0, status: "error", error: message }));
    return json({ status: "error", message: `Downstream call failed: ${message}` }, true);
  }
}

/** Run the output guard over every text block (and redact structured content). */
function guardResult(result: CallToolResult): { result: CallToolResult; flags: string[] } {
  const flags = new Set<string>();
  const content = (result.content ?? []).map((c) => {
    if (c.type !== "text") return c;
    const g = guardText(c.text);
    g.flags.forEach((f) => flags.add(f));
    return { ...c, text: g.text };
  });
  const structured = result.structuredContent ? { structuredContent: redactValue(result.structuredContent) } : {};
  return { result: { ...result, content, ...structured }, flags: [...flags] };
}


const QUARANTINE_REASON = { rug_pull: "its definition changed after approval (possible rug-pull)", high_risk: "its description looks poisoned" } as const;

export async function handleToolCall(toolName: string, args: Args, auth: AuthInfo | undefined, origin: string, scan?: ToolRecord): Promise<CallToolResult> {
  const client = auth?.clientId ?? "anonymous";
  const trace: TraceStep[] = [authStep(auth)];

  if (scan?.status === "quarantined") {
    const why = QUARANTINE_REASON[scan.reason ?? "high_risk"];
    const rule = `quarantine (${scan.reason ?? "high_risk"})`;
    trace.push({ step: "policy", ms: 0, outcome: "block", detail: `${rule} · risk ${scan.risk}` });
    await logShortCircuit({ client, tool: toolName, args, policy_rule: rule }, { decision: "deny", status: "blocked", flags: ["quarantined"], trace });
    return json({ status: "denied", rule, message: `${toolName} is quarantined: ${why}. A human must re-approve it in MCPGuard.` }, true);
  }

  let t = performance.now();
  const verdict = await verdictFor({ client, tool: toolName, args });
  const base: Base = { client, tool: toolName, args, policy_rule: verdict.rule };
  trace.push({ step: "policy", ms: since(t), outcome: verdict.action === "deny" ? "block" : "pass", detail: `${verdict.action} · ${verdict.rule}` });

  if (verdict.action === "deny") {
    await logShortCircuit(base, { decision: "deny", status: "blocked", trace });
    return json({ status: "denied", rule: verdict.rule, message: `Blocked by MCPGuard policy (${verdict.rule}).` }, true);
  }

  t = performance.now();
  const rl = await checkRateLimit(client, toolName, verdict.rateLimit);
  const rlDetail = `${rl.remaining}/${verdict.rateLimit.limit} left per ${verdict.rateLimit.window_seconds}s`;
  trace.push({ step: "rate_limit", ms: since(t), outcome: rl.success ? "pass" : "block", detail: rlDetail });
  if (!rl.success) {
    const decision = verdict.action === "allow" ? "allow" : "approval_required";
    await logShortCircuit(base, { decision, status: "rate_limited", flags: ["rate_limited"], trace });
    const retryAfter = Math.max(1, Math.ceil((rl.resetMs - Date.now()) / 1000));
    return json({ status: "rate_limited", retry_after_s: retryAfter, message: `Rate limit reached for ${toolName}. Retry in ${retryAfter}s.` }, true);
  }

  if (verdict.action === "require_approval") return requestApproval(base, verdict.rule, trace);
  trace.push({ step: "approval", ms: 0, outcome: "skip", detail: "not required" });
  return execute(base, origin, { trace });
}

async function requestApproval(base: Base, rule: string, trace: TraceStep[]): Promise<CallToolResult> {
  const t = performance.now();
  const a = await createApproval({ client: base.client, tool: base.tool, args: base.args as Args, rule });
  trace.push({ step: "approval", ms: since(t), outcome: "pending", detail: `queued ${a.id}` });
  await logShortCircuit(base, { decision: "approval_required", status: "pending", approval_id: a.id, trace });
  return json({
    status: "approval_required",
    approval_id: a.id,
    expires_at: new Date(a.expires_at).toISOString(),
    message: `${base.tool} needs human approval (${rule}). Call ${GATEWAY_NAMESPACE}.check_approval with this approval_id to get the result once it is approved.`,
  });
}

const refusalMessages = {
  not_found: "No such approval for this client.",
  pending: "Still waiting for a human decision. Check again later.",
  denied: "A human denied this call.",
  expired: "This approval expired. Make the call again to request a new one.",
  already_executed: "This approval was already used. Approved calls run once.",
} as const;

/** `mcpguard.check_approval`: run an approved call once, or report its status. */
export async function checkApproval(approvalId: string, auth: AuthInfo | undefined, origin: string): Promise<CallToolResult> {
  const client = auth?.clientId ?? "anonymous";
  const claim = await claimApproval(approvalId, client);
  if (!claim.ok) {
    return json({ status: claim.reason, approval_id: approvalId, message: refusalMessages[claim.reason] }, claim.reason !== "pending");
  }
  return runApproved(claim.approval, auth, origin);
}

async function runApproved(a: Approval, auth: AuthInfo | undefined, origin: string): Promise<CallToolResult> {
  const base: Base = { client: a.client, tool: a.tool, args: a.args, policy_rule: a.rule };
  const trace: TraceStep[] = [authStep(auth), { step: "approval", ms: 0, outcome: "pass", detail: `approved by ${a.decided_by ?? "admin"} · ${a.id}` }];
  // The policy may have changed since the approval was requested.
  const t = performance.now();
  const now = await verdictFor({ client: a.client, tool: a.tool, args: a.args });
  trace.push({ step: "policy", ms: since(t), outcome: now.action === "deny" ? "block" : "pass", detail: `re-check: ${now.action} · ${now.rule}` });
  if (now.action === "deny") {
    await logShortCircuit({ ...base, policy_rule: now.rule }, { decision: "deny", status: "blocked", approval_id: a.id, flags: ["approved", "denied_by_current_policy"], trace });
    return json({ status: "denied", rule: now.rule, message: `Approved, but the current policy now blocks it (${now.rule}).` }, true);
  }
  return execute(base, origin, { approval_id: a.id, flags: ["approved"], trace });
}

/** Register the gateway's own tools plus every discovered downstream tool. */
export async function registerGatewayTools(server: McpServer, origin: string) {
  server.registerTool(
    `${GATEWAY_NAMESPACE}.check_approval`,
    {
      description: "Check a call that needed human approval. If it was approved, this runs it (once) and returns its result.",
      inputSchema: z.object({ approval_id: z.string().min(1).max(64) }),
      annotations: { idempotentHint: false },
    },
    ({ approval_id }, ctx) => checkApproval(approval_id, ctx.http?.authInfo, origin),
  );

  for (const tool of await discoverTools(origin)) {
    const exposed = exposedDefinition(tool);
    if (!exposed) continue;
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: exposed.description,
        inputSchema: fromJsonSchema<Args>(exposed.inputSchema as JsonSchemaType),
        annotations: tool.annotations,
      },
      (args, ctx) => handleToolCall(tool.name, args ?? {}, ctx.http?.authInfo, origin, tool.scan),
    );
  }
}

/**
 * What agents see in tools/list. A quarantined tool shows its last approved
 * definition (so a changed, possibly poisoned description never reaches the
 * agent) or is hidden if it was never approved.
 */
function exposedDefinition(tool: NamespacedTool): { description?: string; inputSchema: unknown } | null {
  const scan = tool.scan;
  if (!scan || scan.status === "approved") return { description: tool.description, inputSchema: tool.inputSchema };
  return scan.approved ? { description: scan.approved.description, inputSchema: scan.approved.inputSchema } : null;
}
