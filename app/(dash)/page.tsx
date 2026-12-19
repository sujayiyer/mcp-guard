"use client";
import Link from "next/link";
import { CallsChart } from "@/components/CallsChart";
import { EventStream } from "@/components/EventStream";
import { KpiBar } from "@/components/KpiBar";
import type { Overview } from "@/lib/client/types";
import { usePoll } from "@/lib/client/usePoll";

export default function OverviewPage() {
  const { data, error, refresh } = usePoll<Overview>("/api/overview", 3000);
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Mission control</h1>
          <p className="mt-1 text-sm text-muted-foreground">Every tool call your agents make, decided in real time.</p>
        </div>
        <LiveDot ok={!error && !!data} />
      </div>
      {error && <p role="alert" className="panel border-deny/40 p-3 text-sm text-deny">Feed error: {error}</p>}
      {data && (
        <>
          <KpiBar stats={data.stats} pending={data.pending.length} />
          <section className="panel p-4">
            <div className="flex items-center justify-between">
              <p className="label">calls / minute · last 15 min</p>
              <div className="data flex items-center gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-allow" />allowed</span>
                <span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-pending" />pending</span>
                <span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-deny" />denied</span>
              </div>
            </div>
            <CallsChart series={data.stats.series} />
          </section>
          {data.pending.length > 0 && (
            <Link href="/approvals" className="panel flex items-center justify-between border-pending/40 px-4 py-3 hover:bg-surface-raised">
              <span className="text-sm"><span className="data text-pending">{data.pending.length}</span> call(s) waiting for approval</span>
              <span className="data text-xs text-pending">open inbox →</span>
            </Link>
          )}
          <section className="panel">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <p className="label">event stream</p>
              <p className="data text-xs text-muted-foreground">{data.events.length} recent</p>
            </div>
            <EventStream events={data.events} onDemo={refresh} />
          </section>
        </>
      )}
    </div>
  );
}

function LiveDot({ ok }: { ok: boolean }) {
  return (
    <span className="data flex items-center gap-2 text-xs text-muted-foreground" aria-live="polite">
      <span aria-hidden className={`size-2 rounded-full ${ok ? "animate-pulse bg-allow" : "bg-muted-foreground"}`} />
      {ok ? "live" : "connecting"}
    </span>
  );
}
