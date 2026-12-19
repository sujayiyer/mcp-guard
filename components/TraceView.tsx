import type { CallEvent, TraceStep } from "@/lib/gateway/log";

const outcomeTone: Record<TraceStep["outcome"], string> = {
  pass: "text-allow border-allow/50",
  block: "text-deny border-deny/50",
  pending: "text-pending border-pending/50",
  skip: "text-muted-foreground border-border-strong",
  error: "text-deny border-deny/50",
};

const ORDER: TraceStep["step"][] = ["auth", "policy", "rate_limit", "approval", "proxy", "output_guard"];

/** Step timeline: auth → policy → rate limit → approval → proxy → output guard. */
export function TraceView({ event }: { event: CallEvent }) {
  const steps = event.trace ?? [];
  const max = Math.max(1, ...steps.map((s) => s.ms));
  const byName = new Map(steps.map((s) => [s.step, s]));
  return (
    <ol className="relative flex flex-col gap-3" aria-label="Call trace">
      {ORDER.map((name) => {
        const s = byName.get(name);
        return (
          <li key={name} className="grid grid-cols-[110px_76px_1fr] items-center gap-3">
            <span className="label">{name.replace("_", " ")}</span>
            <span className={`data rounded-sm border px-1.5 py-px text-center text-[11px] ${s ? outcomeTone[s.outcome] : "border-border text-muted-foreground/60"}`}>
              {s?.outcome ?? "not reached"}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-background">
                  {s && <div className="h-full rounded-full bg-signal/70" style={{ width: `${Math.max(2, (s.ms / max) * 100)}%` }} />}
                </div>
                <span className="data w-16 shrink-0 text-right text-xs text-muted-foreground">{s ? `${s.ms} ms` : ""}</span>
              </div>
              {s?.detail && <p className="data mt-0.5 truncate text-xs text-muted-foreground">{s.detail}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
