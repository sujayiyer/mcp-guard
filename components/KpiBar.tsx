import { fmtInt } from "@/lib/client/format";
import type { Stats } from "@/lib/gateway/stats";

type Tile = { label: string; value: string; unit?: string; tone?: "pending" | "deny" };

export function KpiBar({ stats, pending }: { stats: Stats; pending: number }) {
  const tiles: Tile[] = [
    { label: "calls / min", value: fmtInt(stats.callsPerMin) },
    { label: "block rate", value: (stats.blockRate * 100).toFixed(1), unit: "%", tone: stats.blockRate > 0 ? "deny" : undefined },
    { label: "pending approvals", value: fmtInt(pending), tone: pending ? "pending" : undefined },
    { label: "p95 latency", value: fmtInt(stats.p95LatencyMs), unit: "ms" },
    { label: "tokens injected", value: fmtInt(stats.tokensInjected), unit: "est." },
  ];
  return (
    <section aria-label="Key metrics" className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3 lg:grid-cols-5">
      {tiles.map((t) => (
        <div key={t.label} className="bg-surface p-4">
          <p className="label">{t.label}</p>
          <p className={`data mt-2 text-2xl ${t.tone === "pending" ? "text-pending" : t.tone === "deny" ? "text-deny" : "text-foreground"}`}>
            {t.value}
            {t.unit && <span className="ml-1 text-xs text-muted-foreground">{t.unit}</span>}
          </p>
        </div>
      ))}
    </section>
  );
}
