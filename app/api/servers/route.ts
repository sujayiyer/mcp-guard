// Registered downstream servers and their (namespaced) tools.
import { BUILTIN_SERVERS, discoverTools } from "@/lib/gateway/registry";

export async function GET(req: Request) {
  const origin = process.env.MCPGUARD_INTERNAL_ORIGIN ?? new URL(req.url).origin;
  const tools = await discoverTools(origin);
  const servers = BUILTIN_SERVERS.map(({ id, name, enabled }) => ({
    id,
    name,
    enabled,
    tools: tools.filter((t) => t.serverId === id).map(({ name, description, annotations }) => ({ name, description, annotations })),
  }));
  return Response.json({ servers });
}
