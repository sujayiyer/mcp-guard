"use client";
import { GetStarted } from "./GetStarted";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { fmtInt, time } from "@/lib/client/format";
import type { CallEvent } from "@/lib/gateway/log";
import { DecisionBadge } from "./DecisionBadge";

/** Live call log. New rows slide in at the top. */
export function EventStream({ events, onDemo }: { events: CallEvent[]; onDemo?: () => void }) {
  if (!events.length) {
    return (
      <GetStarted onDone={onDemo} />
    );
  }
  return (
    <div role="table" aria-label="Recent calls" className="text-sm">
      <div role="row" className="label grid grid-cols-[72px_1fr_1.4fr_96px_64px_64px] gap-3 border-b border-border px-4 py-2">
        <span role="columnheader">time</span>
        <span role="columnheader">client</span>
        <span role="columnheader">tool</span>
        <span role="columnheader">decision</span>
        <span role="columnheader" className="text-right">ms</span>
        <span role="columnheader" className="text-right">tokens</span>
      </div>
      <AnimatePresence initial={false}>
        {events.map((e) => (
          <motion.div
            key={e.id}
            role="row"
            layout
            initial={{ opacity: 0, y: -8, backgroundColor: "rgba(120,220,255,0.08)" }}
            animate={{ opacity: 1, y: 0, backgroundColor: "rgba(0,0,0,0)" }}
            transition={{ duration: 0.4 }}
            className="border-b border-border/60 last:border-0"
          >
            <Link
              href={`/calls/${e.id}`}
              className="grid grid-cols-[72px_1fr_1.4fr_96px_64px_64px] items-center gap-3 px-4 py-1.5 hover:bg-surface-raised"
            >
              <span role="cell" className="data text-muted-foreground">{time(e.ts)}</span>
              <span role="cell" className="data truncate">{e.client}</span>
              <span role="cell" className="data truncate text-foreground">{e.tool}</span>
              <span role="cell"><DecisionBadge event={e} /></span>
              <span role="cell" className="data text-right text-muted-foreground">{e.latency_ms || "–"}</span>
              <span role="cell" className="data text-right text-muted-foreground">{e.est_tokens ? fmtInt(e.est_tokens) : "–"}</span>
            </Link>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
