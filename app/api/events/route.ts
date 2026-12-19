// Call log feed. M1: newest-first JSON; live streaming comes with the dashboard (M3).
import { recentEvents } from "@/lib/gateway/log";

export async function GET(req: Request) {
  const limit = Number(new URL(req.url).searchParams.get("limit") ?? 50) || 50;
  return Response.json({ events: await recentEvents(limit) });
}
