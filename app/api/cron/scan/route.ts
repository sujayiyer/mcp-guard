import { env } from "@/lib/env";
// Scheduled re-scan of every server (Vercel cron). Vercel sends Authorization: Bearer $CRON_SECRET.
import { safeEqual } from "@/lib/gateway/internal";
import { discoverTools } from "@/lib/gateway/registry";

export async function GET(req: Request) {
  const secret = env("CRON_SECRET");
  const sent = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const allowed = secret ? safeEqual(sent, secret) : process.env.NODE_ENV !== "production";
  if (!allowed) return Response.json({ error: "unauthorized" }, { status: 401 });
  const origin = process.env.MCPGUARD_INTERNAL_ORIGIN ?? new URL(req.url).origin;
  const tools = await discoverTools(origin, { fresh: true });
  const quarantined = tools.filter((t) => t.scan?.status === "quarantined").map((t) => t.name);
  return Response.json({ scanned: tools.length, quarantined });
}
