import type { CallEvent } from "./log";

/** Dashboard KPIs computed from recent call events. */
export type Stats = {
  callsPerMin: number;
  blockRate: number; // 0..1, denied share of calls in the sample
  p95LatencyMs: number;
  tokensInjected: number; // est. tokens added to agents' context, in the sample
  sampleSize: number;
  series: { t: number; allow: number; pending: number; deny: number }[]; // t = minute start (epoch ms)
};

const MINUTE = 60_000;
const SERIES_MINUTES = 15;

export function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

const bucketOf = (e: CallEvent): "allow" | "pending" | "deny" =>
  e.decision === "deny" || e.status === "rate_limited" ? "deny" : e.decision === "approval_required" && e.status === "pending" ? "pending" : "allow";

function perMinute(events: CallEvent[], now: number) {
  const start = Math.floor(now / MINUTE) * MINUTE - (SERIES_MINUTES - 1) * MINUTE;
  const series = Array.from({ length: SERIES_MINUTES }, (_, i) => ({
    t: start + i * MINUTE,
    allow: 0,
    pending: 0,
    deny: 0,
  }));
  for (const e of events) {
    const i = Math.floor((Date.parse(e.ts) - start) / MINUTE);
    if (i >= 0 && i < SERIES_MINUTES) series[i][bucketOf(e)]++;
  }
  return series;
}

export function computeStats(events: CallEvent[], now = Date.now()): Stats {
  const proxied = events.filter((e) => e.status === "ok" || (e.status === "error" && e.latency_ms > 0));
  return {
    callsPerMin: events.filter((e) => now - Date.parse(e.ts) < MINUTE).length,
    blockRate: events.length ? events.filter((e) => bucketOf(e) === "deny").length / events.length : 0,
    p95LatencyMs: percentile(proxied.map((e) => e.latency_ms), 95),
    tokensInjected: proxied.reduce((sum, e) => sum + e.est_tokens, 0),
    sampleSize: events.length,
    series: perMinute(events, now),
  };
}
