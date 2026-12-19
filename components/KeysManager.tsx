"use client";
import { useEffect, useState } from "react";
import { time } from "@/lib/client/format";
import type { ApiKeySummary } from "@/lib/gateway/auth";
import { useAdmin } from "./AdminProvider";

/** List, create (key shown once) and revoke client API keys. Admin only. */
export function KeysManager() {
  const { isAdmin, adminFetch, setPromptOpen } = useAdmin();
  const [keys, setKeys] = useState<ApiKeySummary[]>([]);
  const [created, setCreated] = useState<string | null>(null);
  const [form, setForm] = useState({ clientId: "", name: "" });
  const [error, setError] = useState<string | null>(null);

  const [version, setVersion] = useState(0);
  const load = () => setVersion((v) => v + 1);

  useEffect(() => {
    if (!isAdmin) return;
    let live = true;
    adminFetch("/api/keys")
      .then((res) => (res.ok ? res.json() : { keys: [] }))
      .then((body) => live && setKeys(body.keys));
    return () => {
      live = false;
    };
  }, [isAdmin, adminFetch, version]);

  if (!isAdmin) {
    return (
      <div className="panel p-6 text-sm text-muted-foreground">
        API keys are admin-only.{" "}
        <button onClick={() => setPromptOpen(true)} className="text-signal underline-offset-4 hover:underline">Unlock admin</button>
      </div>
    );
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const res = await adminFetch("/api/keys", { method: "POST", body: JSON.stringify(form) });
    const body = await res.json();
    if (!res.ok) return setError(body.error);
    setError(null);
    setCreated(body.key);
    setForm({ clientId: "", name: "" });
    load();
  }

  async function revoke(id: string) {
    await adminFetch(`/api/keys?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    load();
  }

  const input = "data rounded-md border border-border-strong bg-background px-3 py-1.5";
  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={create} className="panel flex flex-wrap items-end gap-3 p-4">
        <label className="flex flex-col gap-1">
          <span className="label">client id</span>
          <input required value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })} placeholder="support-bot" className={input} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="label">name</span>
          <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Support agent" className={input} />
        </label>
        <button className="rounded-md bg-signal px-3 py-1.5 text-sm font-medium text-signal-foreground hover:opacity-90">Create key</button>
        {error && <p role="alert" className="w-full text-sm text-deny">{error}</p>}
      </form>
      {created && (
        <div role="status" className="panel border-signal/50 p-4">
          <p className="label text-signal">new key — copy it now, it is not shown again</p>
          <div className="mt-2 flex items-center gap-2">
            <code className="data flex-1 break-all rounded-md border border-border bg-background px-3 py-2">{created}</code>
            <button onClick={() => navigator.clipboard.writeText(created)} className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-surface-raised">Copy</button>
          </div>
        </div>
      )}
      <section className="panel">
        <div className="label grid grid-cols-[1fr_1fr_120px_90px_80px] gap-3 border-b border-border px-4 py-2">
          <span>client</span><span>name</span><span>key</span><span>created</span><span />
        </div>
        {keys.map((k) => (
          <div key={k.id} className="grid grid-cols-[1fr_1fr_120px_90px_80px] items-center gap-3 border-b border-border/60 px-4 py-2 text-sm last:border-0">
            <span className="data truncate">{k.clientId}</span>
            <span className="truncate">{k.name}</span>
            <span className="data text-muted-foreground">{k.prefix}…</span>
            <span className="data text-muted-foreground">{time(k.createdAt)}</span>
            <button onClick={() => revoke(k.id)} className="data justify-self-end text-xs text-deny hover:underline">revoke</button>
          </div>
        ))}
      </section>
    </div>
  );
}
