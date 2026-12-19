import { fromJsonSchema, type AuthInfo, type CallToolResult, type JsonSchemaType, type McpServer } from "@modelcontextprotocol/server";
import { logCallEvent, newEvent } from "./log";
import { proxyToolCall } from "./proxy";
import { discoverTools, getServer, resolveServerUrl, type NamespacedTool } from "./registry";

/**
 * The per-call pipeline. M1: authenticate (done by the route) → resolve →
 * proxy → log. Policies, rate limits and approvals slot in here in M2.
 */
type CallContext = { tool: NamespacedTool; args: Record<string, unknown>; auth?: AuthInfo; origin: string };

const errorResult = (message: string): CallToolResult => ({
  content: [{ type: "text", text: message }],
  isError: true,
});

export async function handleToolCall({ tool, args, auth, origin }: CallContext): Promise<CallToolResult> {
  const base = { client: auth?.clientId ?? "anonymous", tool: tool.name, args, decision: "allow" as const, policy_rule: null, flags: [] };
  const server = getServer(tool.serverId);
  if (!server) {
    await logCallEvent(newEvent({ ...base, latency_ms: 0, bytes: 0, est_tokens: 0, status: "error", error: "server not found" }));
    return errorResult(`Server ${tool.serverId} is not available.`);
  }
  const started = performance.now();
  try {
    const { result, latencyMs, bytes, estTokens } = await proxyToolCall(resolveServerUrl(server, origin), tool.originalName, args);
    const status = result.isError ? "error" : "ok";
    await logCallEvent(newEvent({ ...base, latency_ms: latencyMs, bytes, est_tokens: estTokens, status }));
    return result as CallToolResult;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const latency = Math.round(performance.now() - started);
    await logCallEvent(newEvent({ ...base, latency_ms: latency, bytes: 0, est_tokens: 0, status: "error", error: message }));
    return errorResult(`Downstream call failed: ${message}`);
  }
}

/** Register every discovered downstream tool on the gateway's MCP server. */
export async function registerGatewayTools(server: McpServer, origin: string) {
  for (const tool of await discoverTools(origin)) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: fromJsonSchema<Record<string, unknown>>(tool.inputSchema as JsonSchemaType),
        annotations: tool.annotations,
      },
      (args, ctx) => handleToolCall({ tool, args: args ?? {}, auth: ctx.http?.authInfo, origin }),
    );
  }
}
