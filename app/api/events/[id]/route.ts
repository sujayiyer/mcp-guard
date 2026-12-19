// One call event, for the call trace page.
import { findEvent } from "@/lib/gateway/log";

export async function GET(_req: Request, ctx: RouteContext<"/api/events/[id]">) {
  const { id } = await ctx.params;
  const event = await findEvent(id);
  return event ? Response.json({ event }) : Response.json({ error: "not found" }, { status: 404 });
}
