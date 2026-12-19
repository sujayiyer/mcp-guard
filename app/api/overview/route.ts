// Everything the overview needs in one poll: KPIs, recent events, pending approvals.
import { listApprovals } from "@/lib/gateway/approvals";
import { recentEvents } from "@/lib/gateway/log";
import { computeStats } from "@/lib/gateway/stats";

const SAMPLE = 200;

export async function GET() {
  const [events, pending] = await Promise.all([recentEvents(SAMPLE), listApprovals("pending")]);
  return Response.json({ stats: computeStats(events), events: events.slice(0, 50), pending });
}
