"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { DecisionBadge } from "@/components/DecisionBadge";
import { JsonView } from "@/components/JsonView";
import { TraceView } from "@/components/TraceView";
import { fmtInt } from "@/lib/client/format";
import type { CallEvent } from "@/lib/gateway/log";

export function CallTrace() {
  const { id } = useParams<{ id: string }>();
  const [event, setEvent] = useState<CallEvent | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/events/${encodeURIComponent(id)}`)
      .then(async (r) => (r.ok ? setEvent((await r.json()).event) : setError("Call not found (the log keeps the latest 1,000 calls).")))
      .catch((e) => setError(String(e)));
  }, [id]);

  if (error) return <p className="panel mx-auto max-w-4xl p-6 text-sm text-muted-foreground">{error}</p>;
  if (!event) return <p className="mx-auto max-w-4xl text-sm text-muted-foreground">Loading…</p>;

  const facts: [string, React.ReactNode][] = [
    ["client", event.client],
    ["time", new Date(event.ts).toLocaleString("en-GB")],
    ["rule", event.policy_rule ?? "—"],
    ["latency", `${event.latency_ms} ms`],
    ["response", `${fmtInt(event.bytes)} B · ~${fmtInt(event.est_tokens)} tokens`],
    ["flags", event.flags.length ? event.flags.join(", ") : "—"],
  ];
  if (event.approval_id) facts.push(["approval", event.approval_id]);
  if (event.error) facts.push(["error", <span key="e" className="text-deny">{event.error}</span>]);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <Link href="/" className="data text-xs text-muted-foreground hover:text-foreground">← overview</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="data text-xl">{event.tool}</h1>
        <DecisionBadge event={event} />
      </div>
      <p className="data text-xs text-muted-foreground">{event.id}</p>
      <section className="panel p-4">
        <p className="label mb-4">trace</p>
        <TraceView event={event} />
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="panel p-4">
          <p className="label mb-3">facts</p>
          <dl className="grid grid-cols-[90px_1fr] gap-y-1.5 text-sm">
            {facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="label pt-0.5">{k}</dt>
                <dd className="data min-w-0 break-all">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="panel p-4">
          <p className="label mb-3">arguments (as logged)</p>
          <JsonView value={event.args} />
        </section>
      </div>
    </div>
  );
}
