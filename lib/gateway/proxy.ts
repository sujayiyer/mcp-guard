import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

/** Forward calls to downstream MCP servers and measure them. */
const CLIENT_INFO = { name: "mcpguard-gateway", version: "0.1.0" };
const CALL_TIMEOUT_MS = 30_000;

export type Downstream = { url: URL; headers?: Record<string, string> };

/** Open an MCP client to a downstream server, run `fn`, always close. */
export async function withDownstream<T>({ url, headers }: Downstream, fn: (c: Client) => Promise<T>): Promise<T> {
  const client = new Client(CLIENT_INFO);
  await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers } }));
  try {
    return await fn(client);
  } finally {
    await client.close().catch(() => {});
  }
}

export type ProxyResult = {
  result: CallToolResult;
  latencyMs: number;
  bytes: number;
  /** Rough tokens this result adds to the agent's context (~4 bytes/token). */
  estTokens: number;
};

export const estimateTokens = (bytes: number) => Math.ceil(bytes / 4);

export async function proxyToolCall(
  target: Downstream,
  tool: string,
  args: Record<string, unknown>,
): Promise<ProxyResult> {
  const started = performance.now();
  const result = (await withDownstream(target, (c) =>
    c.callTool({ name: tool, arguments: args }, undefined, { timeout: CALL_TIMEOUT_MS }),
  )) as CallToolResult;
  const latencyMs = Math.round(performance.now() - started);
  const bytes = Buffer.byteLength(JSON.stringify(result.content ?? []));
  return { result, latencyMs, bytes, estTokens: estimateTokens(bytes) };
}
