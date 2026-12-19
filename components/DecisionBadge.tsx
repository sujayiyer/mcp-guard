import { bucketOf, bucketText, eventLabel } from "@/lib/client/format";
import type { CallEvent } from "@/lib/gateway/log";

export function DecisionBadge({ event }: { event: Pick<CallEvent, "decision" | "status"> }) {
  return (
    <span className={`data inline-block rounded-sm border px-1.5 py-px text-[11px] ${bucketText[bucketOf(event)]}`}>
      {eventLabel(event)}
    </span>
  );
}
