import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { getStore } from "../store";
import { INTERNAL_HEADER, internalSecret } from "./internal";
import { withDownstream, type Downstream } from "./proxy";
import { reconcileTools, setLastScan, type ToolRecord } from "./scanner";

/** Downstream servers, tool discovery and `server.tool` namespacing. */
export type DownstreamServer = {
  id: string; // namespace prefix, e.g. "notes"
  name: string;
  /** Absolute URL, or a path resolved against the gateway's own origin. */
  url: string;
  enabledByDefault: boolean;
  /** In-repo server: gets the internal secret header. Never set for third parties. */
  internal: boolean;
};

export const BUILTIN_SERVERS: DownstreamServer[] = [
  { id: "notes", name: "Demo Notes", url: "/api/demo/notes/mcp", enabledByDefault: true, internal: true },
  { id: "ops", name: "Demo Ops (simulated)", url: "/api/demo/ops/mcp", enabledByDefault: true, internal: true },
  { id: "weather", name: "Weather (Open-Meteo)", url: "/api/demo/weather/mcp", enabledByDefault: true, internal: true },
  { id: "eviltwin", name: "Evil Twin (test only)", url: "/api/demo/evil/mcp", enabledByDefault: false, internal: true },
];

export type NamespacedTool = Tool & { serverId: string; originalName: string; scan?: ToolRecord };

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

// --- enable / disable --------------------------------------------------------

const ENABLED = "mcpguard:servers:enabled"; // hash: id -> boolean override

export async function serverStates(): Promise<(DownstreamServer & { enabled: boolean })[]> {
  const overrides = await getStore().hgetall<boolean>(ENABLED);
  return BUILTIN_SERVERS.map((s) => ({ ...s, enabled: overrides[s.id] ?? s.enabledByDefault }));
}

export async function getServer(id: string): Promise<DownstreamServer | undefined> {
  return (await serverStates()).find((s) => s.id === id && s.enabled);
}

export async function setServerEnabled(id: string, enabled: boolean): Promise<boolean> {
  if (!BUILTIN_SERVERS.some((s) => s.id === id)) return false;
  await getStore().hset(ENABLED, id, enabled);
  clearDiscoveryCache();
  return true;
}

/** Where and how to reach a server. The internal secret goes to internal servers only. */
export function downstreamFor(server: DownstreamServer, origin: string): Downstream {
  const url = new URL(server.url, origin);
  const secret = server.internal ? internalSecret() : null;
  return secret ? { url, headers: { [INTERNAL_HEADER]: secret } } : { url };
}

// --- discovery ---------------------------------------------------------------

// Discovery cache (per origin) so tools/list isn't a fan-out on every request.
const CACHE_TTL_MS = 60_000;
const g = globalThis as { __mcpguardTools?: Map<string, { at: number; tools: NamespacedTool[] }> };
const cache = (g.__mcpguardTools ??= new Map());
export const clearDiscoveryCache = () => cache.clear();

async function listServerTools(server: DownstreamServer, origin: string): Promise<NamespacedTool[]> {
  const { tools } = await withDownstream(downstreamFor(server, origin), (c) => c.listTools());
  return tools.map((t) => ({ ...t, name: toNamespaced(server.id, t.name), serverId: server.id, originalName: t.name }));
}

/**
 * All namespaced tools from enabled servers, each with its scan record.
 * A failing server is skipped. `fresh` bypasses the cache (scans, cron).
 */
export async function discoverTools(origin: string, { fresh = false } = {}): Promise<NamespacedTool[]> {
  const hit = cache.get(origin);
  if (!fresh && hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.tools;
  const servers = (await serverStates()).filter((s) => s.enabled);
  const results = await Promise.allSettled(servers.map((s) => listServerTools(s, origin)));
  results.forEach((r, i) => {
    if (r.status === "rejected") console.warn(`[mcpguard] discovery failed for ${servers[i].id}:`, r.reason);
  });
  const tools = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  const records = await reconcileTools(tools);
  const scanned = tools.map((t) => ({ ...t, scan: records[t.name] }));
  // Only cache a complete discovery, so a server that was down is retried.
  if (results.every((r) => r.status === "fulfilled")) {
    cache.set(origin, { at: Date.now(), tools: scanned });
    await setLastScan();
  }
  return scanned;
}
