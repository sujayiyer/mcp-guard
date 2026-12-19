import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { INTERNAL_HEADER, internalSecret } from "./internal";
import { withDownstream, type Downstream } from "./proxy";

/** Downstream servers, tool discovery and `server.tool` namespacing. */
export type DownstreamServer = {
  id: string; // namespace prefix, e.g. "notes"
  name: string;
  /** Absolute URL, or a path resolved against the gateway's own origin. */
  url: string;
  enabled: boolean;
  /** In-repo server: gets the internal secret header. Never set for third parties. */
  internal: boolean;
};

export const BUILTIN_SERVERS: DownstreamServer[] = [
  { id: "notes", name: "Demo Notes", url: "/api/demo/notes/mcp", enabled: true, internal: true },
  { id: "ops", name: "Demo Ops (simulated)", url: "/api/demo/ops/mcp", enabled: true, internal: true },
  { id: "weather", name: "Weather (Open-Meteo)", url: "/api/demo/weather/mcp", enabled: true, internal: true },
];

export type NamespacedTool = Tool & { serverId: string; originalName: string };

const SERVER_ID = /^[a-z][a-z0-9_-]{0,31}$/;
/** Namespace of the gateway's own tools (e.g. mcpguard.check_approval). */
export const GATEWAY_NAMESPACE = "mcpguard";
const SEP = ".";

export function toNamespaced(serverId: string, tool: string): string {
  if (!SERVER_ID.test(serverId)) throw new Error(`Invalid server id: ${serverId}`);
  if (serverId === GATEWAY_NAMESPACE) throw new Error(`Server id "${GATEWAY_NAMESPACE}" is reserved`);
  return `${serverId}${SEP}${tool}`;
}

/** Split `notes.read_note` into its server id and downstream tool name. */
export function parseNamespaced(name: string): { serverId: string; tool: string } | null {
  const i = name.indexOf(SEP);
  if (i <= 0 || i === name.length - 1) return null;
  const serverId = name.slice(0, i);
  return SERVER_ID.test(serverId) ? { serverId, tool: name.slice(i + 1) } : null;
}

export function getServer(id: string): DownstreamServer | undefined {
  return BUILTIN_SERVERS.find((s) => s.id === id && s.enabled);
}

/** Where and how to reach a server. The internal secret goes to internal servers only. */
export function downstreamFor(server: DownstreamServer, origin: string): Downstream {
  const url = new URL(server.url, origin);
  const secret = server.internal ? internalSecret() : null;
  return secret ? { url, headers: { [INTERNAL_HEADER]: secret } } : { url };
}

// Discovery cache (per origin) so tools/list isn't a fan-out on every request.
const CACHE_TTL_MS = 60_000;
const g = globalThis as { __mcpguardTools?: Map<string, { at: number; tools: NamespacedTool[] }> };
const cache = (g.__mcpguardTools ??= new Map());

async function listServerTools(server: DownstreamServer, origin: string): Promise<NamespacedTool[]> {
  const { tools } = await withDownstream(downstreamFor(server, origin), (c) => c.listTools());
  return tools.map((t) => ({
    ...t,
    name: toNamespaced(server.id, t.name),
    serverId: server.id,
    originalName: t.name,
  }));
}

/** All namespaced tools from enabled servers. A failing server is skipped. */
export async function discoverTools(origin: string): Promise<NamespacedTool[]> {
  const hit = cache.get(origin);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.tools;
  const servers = BUILTIN_SERVERS.filter((s) => s.enabled);
  const results = await Promise.allSettled(servers.map((s) => listServerTools(s, origin)));
  results.forEach((r, i) => {
    if (r.status === "rejected") console.warn(`[mcpguard] discovery failed for ${servers[i].id}:`, r.reason);
  });
  const tools = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  // Only cache a complete discovery, so a server that was down is retried.
  if (results.every((r) => r.status === "fulfilled")) cache.set(origin, { at: Date.now(), tools });
  return tools;
}
