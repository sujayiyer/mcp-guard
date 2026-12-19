// Servers: GET registered servers + tools with scan results. POST admin actions.
import { z } from "zod";
import { getEvilVersion, setEvilVersion } from "@/lib/demo/evil";
import { requireAdmin } from "@/lib/gateway/admin";
import { clearDiscoveryCache, discoverTools, serverStates, setServerEnabled } from "@/lib/gateway/registry";
import { approveTool, getLastScan, listToolRecords } from "@/lib/gateway/scanner";

const originOf = (req: Request) => process.env.MCPGUARD_INTERNAL_ORIGIN ?? new URL(req.url).origin;

export async function GET(req: Request) {
  await discoverTools(originOf(req)); // keeps scan records current
  const [states, records, lastScan, evilVersion] = await Promise.all([serverStates(), listToolRecords(), getLastScan(), getEvilVersion()]);
  const servers = states.map(({ id, name, enabled, enabledByDefault }) => {
    const tools = Object.values(records).filter((r) => r.serverId === id).sort((a, b) => a.name.localeCompare(b.name));
    return { id, name, enabled, enabledByDefault, risk: Math.max(0, ...tools.map((t) => t.risk)), tools };
  });
  return Response.json({ servers, lastScan, evilVersion });
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("scan") }),
  z.object({ action: z.literal("enable"), id: z.string(), enabled: z.boolean() }),
  z.object({ action: z.literal("approve_tool"), name: z.string() }),
  z.object({ action: z.literal("rugpull"), version: z.number().int().min(1).max(2) }),
]);

export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = actionSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid action" }, { status: 400 });
  const a = body.data;
  if (a.action === "enable" && !(await setServerEnabled(a.id, a.enabled))) return Response.json({ error: "unknown server" }, { status: 404 });
  if (a.action === "approve_tool" && !(await approveTool(a.name))) return Response.json({ error: "unknown tool" }, { status: 404 });
  if (a.action === "rugpull") await setEvilVersion(a.version); // Evil Twin changes its get_status description
  clearDiscoveryCache();
  const tools = await discoverTools(originOf(req), { fresh: true });
  return Response.json({ ok: true, tools: tools.length });
}
