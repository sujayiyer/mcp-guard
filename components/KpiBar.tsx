import { Clock, Coins, Gauge, Hourglass, ShieldAlert, type LucideIcon } from "lucide-react";
import { fmtInt } from "@/lib/client/format";
import type { Stats } from "@/lib/gateway/stats";

type Tone = "signal" | "pending" | "deny" | "muted";
type Tile = { label: string; value: string; unit?: string; tone: Tone; icon: LucideIcon; hint: string };

const toneText: Record<Tone, string> = { signal: "text-signal", pending: "text-pending", deny: "text-deny", muted: "text-foreground" };
const toneGlow: Record<Tone, string> = {
  signal: "from-signal/15",
  pending: "from-pending/15",
  deny: "from-deny/15",
  muted: "from-transparent",
};

export function KpiBar({ stats, pending }: { stats: Stats; pending: number }) {
  const tiles: Tile[] = [
    { label: "calls / min", value: fmtInt(stats.callsPerMin), tone: stats.callsPerMin ? "signal" : "muted", icon: Gauge, hint: "last minute" },
    { label: "block rate", value: (stats.blockRate * 100).toFixed(1), unit: "%", tone: stats.blockRate > 0 ? "deny" : "muted", icon: ShieldAlert, hint: "denied or rate limited" },
    { label: "pending", value: fmtInt(pending), tone: pending ? "pending" : "muted", icon: Hourglass, hint: "awaiting a human" },
    { label: "p95 latency", value: fmtInt(stats.p95LatencyMs), unit: "ms", tone: "muted", icon: Clock, hint: "proxied calls" },
    { label: "tokens", value: fmtInt(stats.tokensInjected), unit: "est.", tone: "muted", icon: Coins, hint: "into agent context" },
  ];
  return (
    <section aria-label="Key metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {tiles.map((t) => (
        <div key={t.label} className={`panel relative overflow-hidden bg-gradient-to-b ${toneGlow[t.tone]} to-transparent p-4`}>
          <div className="flex items-center justify-between">
            <p className="label">{t.label}</p>
            <t.icon aria-hidden className={`size-3.5 ${t.tone === "muted" ? "text-muted-foreground" : toneText[t.tone]}`} strokeWidth={1.75} />
          </div>
          <p className={`data mt-3 text-3xl font-medium tracking-tight ${toneText[t.tone]}`}>
            {t.value}
            {t.unit && <span className="ml-1 text-xs font-normal text-muted-foreground">{t.unit}</span>}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">{t.hint}</p>
        </div>
      ))}
    </section>
  );
}
