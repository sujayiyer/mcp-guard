"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { time } from "@/lib/client/format";
import { usePoll } from "@/lib/client/usePoll";
import type { Approval, ApprovalStatus } from "@/lib/gateway/approvals";
import { useAdmin } from "./AdminProvider";
import { JsonView } from "./JsonView";

const tone: Record<ApprovalStatus, string> = {
  pending: "text-pending",
  approved: "text-allow",
  executed: "text-allow",
  denied: "text-deny",
  expired: "text-muted-foreground",
};

function Countdown({ until }: { until: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const s = Math.max(0, Math.round((until - now) / 1000));
  return <span className="data">{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span>;
}

/** Linear-style queue. J/K move, A approve, D deny. */
export function ApprovalInbox() {
  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const { isAdmin, adminFetch, setPromptOpen, token } = useAdmin();
  const { data, refresh } = usePoll<{ approvals: (Approval & { risk: number | null })[] }>(`/api/approvals${filter === "pending" ? "?status=pending" : ""}`, 2500, token);
  const items = useMemo(() => data?.approvals ?? [], [data]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Selection follows the item, not its position, so new arrivals don't move it.
  const index = Math.max(0, items.findIndex((a) => a.id === selectedId));
  const current = items[index];
  const move = useCallback((delta: number) => {
    const next = items[Math.min(Math.max(index + delta, 0), items.length - 1)];
    if (next) setSelectedId(next.id);
  }, [items, index]);

  const decide = useCallback(
    async (decision: "approve" | "deny") => {
      if (!current || current.status !== "pending") return;
      if (!isAdmin) return setPromptOpen(true);
      const res = await adminFetch("/api/approvals", { method: "POST", body: JSON.stringify({ id: current.id, decision }) });
      const body = await res.json();
      setMessage(res.ok ? `${decision === "approve" ? "Approved" : "Denied"} ${current.tool}` : `Failed: ${body.error}`);
      refresh();
    },
    [current, isAdmin, adminFetch, setPromptOpen, refresh],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, [role=dialog]") || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "j") move(1);
      else if (k === "k") move(-1);
      else if (k === "a") decide("approve");
      else if (k === "d") decide("deny");
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move, decide]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <section className="panel" aria-label="Approval queue">
        <div className="flex items-center justify-between border-b border-border px-4 py-2">
          <div role="tablist" className="flex gap-1">
            {(["pending", "all"] as const).map((f) => (
              <button key={f} role="tab" aria-selected={filter === f} onClick={() => { setFilter(f); setSelectedId(null); }} className="label rounded-sm px-2 py-1 aria-selected:bg-surface-raised aria-selected:text-signal">
                {f}
              </button>
            ))}
          </div>
          
        </div>
        {!items.length && <p className="px-4 py-10 text-center text-sm text-muted-foreground">Inbox zero. Risky calls will queue here.</p>}
        <p className="flex flex-wrap items-center gap-1.5 border-t border-border px-4 py-2.5 text-[11px] text-muted-foreground"><kbd className="kbd">J</kbd><kbd className="kbd">K</kbd> move <kbd className="kbd ml-2">A</kbd> approve <kbd className="kbd ml-2">D</kbd> deny</p>
        <ul role="listbox" aria-label="Approvals" aria-activedescendant={current ? `apr-${current.id}` : undefined} tabIndex={0}>
          {items.map((a) => (
            <li
              key={a.id}
              id={`apr-${a.id}`}
              role="option"
              aria-selected={a.id === current?.id}
              onClick={() => setSelectedId(a.id)}
              className="flex cursor-pointer items-center justify-between gap-3 border-b border-border/60 px-4 py-2.5 last:border-0 aria-selected:bg-surface-raised aria-selected:shadow-[inset_2px_0_0_var(--accent-signal)]"
            >
              <div className="min-w-0">
                <p className="data truncate text-sm">{a.tool}</p>
                <p className="data truncate text-xs text-muted-foreground">{a.client} · {time(a.created_at)}</p>
              </div>
              <span className={`data shrink-0 text-xs ${tone[a.status]}`}>{a.status}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel p-4" aria-label="Approval detail" aria-live="polite">
        {current ? <Detail a={current} onDecide={decide} isAdmin={isAdmin} /> : <p className="text-sm text-muted-foreground">Nothing selected.</p>}
        {message && <p className="data mt-3 text-xs text-muted-foreground">{message}</p>}
      </section>
    </div>
  );
}

function Risk({ score }: { score: number | null }) {
  if (score === null) return <span className="text-muted-foreground">unscanned</span>;
  const tone = score >= 70 ? "text-deny" : score >= 30 ? "text-pending" : "text-allow";
  return <span className={tone}>{score}/100</span>;
}

function Detail({ a, onDecide, isAdmin }: { a: Approval & { risk: number | null }; onDecide: (d: "approve" | "deny") => void; isAdmin: boolean }) {
  const rows: [string, React.ReactNode][] = [
    ["client", a.client],
    ["rule", a.rule],
    ["tool risk", <Risk key="r" score={a.risk} />],
    ["requested", time(a.created_at)],
    [a.status === "pending" || a.status === "approved" ? "expires in" : "status", a.status === "pending" || a.status === "approved" ? <Countdown key="c" until={a.expires_at} /> : <span key="s" className={tone[a.status]}>{a.status}</span>],
    ["id", a.id],
  ];
  return (
    <div>
      <p className="label">requested call</p>
      <h2 className="data mt-1 text-lg text-foreground">{a.tool}</h2>
      <dl className="mt-4 grid grid-cols-[110px_1fr] gap-y-1.5 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="label pt-0.5">{k}</dt>
            <dd className="data min-w-0 break-all">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="label mt-4">arguments</p>
      <JsonView value={a.args} className="mt-1" />
      {a.status === "pending" && (
        <div className="mt-4 flex gap-2">
          <button onClick={() => onDecide("approve")} className="rounded-md border border-allow/50 bg-allow/10 px-3 py-1.5 text-sm text-allow hover:bg-allow/20">
            Approve <kbd className="data ml-1 text-xs opacity-70">A</kbd>
          </button>
          <button onClick={() => onDecide("deny")} className="rounded-md border border-deny/50 bg-deny/10 px-3 py-1.5 text-sm text-deny hover:bg-deny/20">
            Deny <kbd className="data ml-1 text-xs opacity-70">D</kbd>
          </button>
          {!isAdmin && <span className="self-center text-xs text-muted-foreground">Unlock admin to decide.</span>}
        </div>
      )}
    </div>
  );
}
