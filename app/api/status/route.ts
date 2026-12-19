// System status for the shell: storage backend, Gemini, enabled servers.
import { geminiEnabled } from "@/lib/gemini";
import { getRedis } from "@/lib/redis";
import { serverStates } from "@/lib/gateway/registry";

export async function GET() {
  const servers = await serverStates();
  return Response.json({
    storage: getRedis() ? "redis" : "memory",
    gemini: geminiEnabled(),
    servers: { enabled: servers.filter((s) => s.enabled).length, total: servers.length },
  });
}
