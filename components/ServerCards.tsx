"use client";
import { useState } from "react";
import { wordDiff } from "@/lib/client/diff";
import { time } from "@/lib/client/format";
import { usePoll } from "@/lib/client/usePoll";
import type { ToolRecord } from "@/lib/gateway/scanner";
import { useAdmin } from "./AdminProvider";

type Server = { id: string; name: string; enabled: boolean; risk: number; tools: ToolRecord[] };
type Data = { servers: Server[]; lastScan: number | null; evilVersion: number };

const riskTone = (r: number) => (r >= 70 ? "text-deny" : r >= 30 ? "text-pending" : "text-allow");

/** Registered servers with scan results, quarantine diffs and admin actions. */
export function ServerCards() {
  const { data, refresh } = usePoll<Data>("/api/servers", 10_000);
  const { isAdmin, adminFetch, setPromptOpen } = useAdmin();
  const [busy, setBusy] = useState(false);

  async function act(body: Record<string, unknown>) {
    if (!isAdmin) return setPromptOpen(true);
    setBusy(true);
    await adminFetch("/api/servers", { method: "POST", body: JSON.stringify(body) });
    await refresh();
    setBusy(false);
  }

  if (!data) return <p className="text-sm text-muted-foreground">Scanning…</p>;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="data text-xs text-muted-foreground">last scan {data.lastScan ? time(data.lastScan) : "never"}</span>
        <button disabled={busy} onClick={() => act({ action: "scan" })} className="rounded-md border border-border-strong px-3 py-1 text-sm hover:bg-surface-raised disabled:opacity-50">Rescan now</button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {data.servers.map((s) => (
          <section key={s.id} className={`panel p-4 ${s.enabled ? "" : "opacity-70"}`} aria-label={s.name}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">{s.name}</h2>
                <p className="data text-xs text-muted-foreground">{s.id}.* · {s.tools.length} tools · max risk <span className={riskTone(s.risk)}>{s.risk}</span></p>
              </div>
              <label className="data flex items-center gap-2 text-xs">
                <input type="checkbox" checked={s.enabled} disabled={busy} onChange={(e) => act({ action: "enable", id: s.id, enabled: e.target.checked })} className="accent-[var(--accent-signal)]" />
                {s.enabled ? "enabled" : "disabled"}
              </label>
            </div>
            {s.id === "eviltwin" && s.enabled && (
              <div className="mt-3 flex items-center gap-2 rounded-md border border-deny/30 bg-deny/5 px-3 py-2 text-xs">
                <span className="text-deny">Test server.</span>
                <button disabled={busy} onClick={() => act({ action: "rugpull", version: data.evilVersion >= 2 ? 1 : 2 })} className="data rounded-sm border border-deny/50 px-2 py-0.5 text-deny hover:bg-deny/10">
                  {data.evilVersion >= 2 ? "undo rug-pull" : "simulate rug-pull"}
                </button>
              </div>
            )}
            <ul className="mt-3 flex flex-col divide-y divide-border/60">
              {s.tools.map((t) => <ToolRow key={t.name} t={t} onApprove={() => act({ action: "approve_tool", name: t.name })} busy={busy} />)}
              {!s.tools.length && <li className="py-2 text-xs text-muted-foreground">{s.enabled ? "No tools discovered." : "Enable to scan its tools."}</li>}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function ToolRow({ t, onApprove, busy }: { t: ToolRecord; onApprove: () => void; busy: boolean }) {
  const quarantined = t.status === "quarantined";
  return (
    <li className="py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="data truncate text-sm">{t.name}</span>
        <span className="data flex shrink-0 items-center gap-2 text-xs">
          <span className={riskTone(t.risk)}>risk {t.risk}</span>
          <span className={quarantined ? "rounded-sm border border-deny/50 px-1.5 text-deny" : "text-muted-foreground"}>{quarantined ? `quarantined · ${t.reason === "rug_pull" ? "changed" : "poisoned"}` : "approved"}</span>
        </span>
      </div>
      {t.findings.length > 0 && <p className="data mt-1 text-xs text-muted-foreground">{t.findings.map((f) => f.detail).join(" · ")}</p>}
      {t.judge && <p className="data mt-1 text-xs text-muted-foreground">gemini: {t.judge.reason}</p>}
      {quarantined && (
        <div className="mt-2 rounded-md border border-border bg-background p-2">
          <p className="label mb-1">{t.approved ? "description diff (approved → current)" : "description (never approved)"}</p>
          <p className="data whitespace-pre-wrap break-words text-xs leading-relaxed">
            {(t.approved ? wordDiff(t.approved.description, t.current.description) : [{ kind: "add" as const, text: t.current.description }]).map((p, i) => (
              <span key={i} className={p.kind === "add" ? "bg-deny/20 text-deny" : p.kind === "del" ? "text-muted-foreground line-through" : ""}>{p.text}</span>
            ))}
          </p>
          <button disabled={busy} onClick={onApprove} className="mt-2 rounded-sm border border-border-strong px-2 py-0.5 text-xs hover:bg-surface-raised">Approve this version</button>
        </div>
      )}
    </li>
  );
}
