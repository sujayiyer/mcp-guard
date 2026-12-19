"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Stats } from "@/lib/gateway/stats";

const SERIES = [
  { key: "allow", label: "allowed", color: "var(--status-allow)" },
  { key: "pending", label: "pending", color: "var(--status-pending)" },
  { key: "deny", label: "denied", color: "var(--status-deny)" },
] as const;

const hhmm = (t: number) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** Calls per minute over the last 15 minutes, stacked by decision. */
export function CallsChart({ series }: { series: Stats["series"] }) {
  return (
    <div className="h-44" role="img" aria-label="Calls per minute over the last 15 minutes, by decision">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -24 }} barCategoryGap="22%">
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="t" tickFormatter={hhmm} tick={{ fill: "var(--muted-foreground)", fontSize: 11, fontFamily: "var(--font-mono)" }} tickLine={false} axisLine={false} interval={2} />
          <YAxis allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11, fontFamily: "var(--font-mono)" }} tickLine={false} axisLine={false} />
          <Tooltip
            cursor={{ fill: "color-mix(in oklch, var(--accent-signal) 6%, transparent)" }}
            labelFormatter={(t) => hhmm(Number(t))}
            contentStyle={{ background: "var(--surface-raised)", border: "1px solid var(--border-strong)", borderRadius: 4, fontFamily: "var(--font-mono)", fontSize: 12 }}
            labelStyle={{ color: "var(--muted-foreground)" }}
          />
          {SERIES.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} stackId="1" fill={s.color} fillOpacity={0.85} radius={s.key === "deny" ? [3, 3, 0, 0] : 0} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
