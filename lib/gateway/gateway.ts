import { fromJsonSchema, type AuthInfo, type CallToolResult, type JsonSchemaType, type McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { claimApproval, createApproval, type Approval } from "./approvals";
import { logCallEvent, newEvent, type CallEvent, type TraceStep } from "./log";
import { evaluate, getPolicy, type CallFacts, type Verdict } from "./policy";
import { proxyToolCall } from "./proxy";
import { checkRateLimit } from "./ratelimit";
import { discoverTools, downstreamFor, GATEWAY_NAMESPACE, getServer, parseNamespaced } from "./registry";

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
  const server = target && getServer(target.serverId);
  if (!target || !server) {
    trace.push({ step: "proxy", ms: 0, outcome: "error", detail: "server not found" });
    await logShortCircuit(base, { decision: "allow", status: "error", error: "server not found", ...extra });
    return json({ status: "error", message: `No server for ${base.tool}` }, true);
  }
  const started = performance.now();
  try {
    const { result, latencyMs, bytes, estTokens } = await proxyToolCall(downstreamFor(server, origin), target.tool, base.args as Args);
    trace.push({ step: "proxy", ms: latencyMs, outcome: result.isError ? "error" : "pass", detail: `${server.id} · ${bytes} B · ~${estTokens} tokens` });
    trace.push({ step: "output_guard", ms: 0, outcome: "skip", detail: "not enabled yet" });
    await logCallEvent(newEvent({ ...base, decision: "allow", flags: [], ...extra, latency_ms: latencyMs, bytes, est_tokens: estTokens, status: result.isError ? "error" : "ok" }));
    return result as CallToolResult;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const ms = Math.round(performance.now() - started);
    trace.push({ step: "proxy", ms, outcome: "error", detail: message });
    await logCallEvent(newEvent({ ...base, decision: "allow", flags: [], ...extra, latency_ms: ms, bytes: 0, est_tokens: 0, status: "error", error: message }));
    return json({ status: "error", message: `Downstream call failed: ${message}` }, true);
  }
}

export async function handleToolCall(toolName: string, args: Args, auth: AuthInfo | undefined, origin: string): Promise<CallToolResult> {
  const client = auth?.clientId ?? "anonymous";
  const trace: TraceStep[] = [authStep(auth)];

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
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: fromJsonSchema<Args>(tool.inputSchema as JsonSchemaType),
        annotations: tool.annotations,
      },
      (args, ctx) => handleToolCall(tool.name, args ?? {}, ctx.http?.authInfo, origin),
    );
  }
}
