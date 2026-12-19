"use client";
import { ArrowRight, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { RunResult } from "@/lib/playground";

type Meta = { gemini: boolean; scenarios: { id: string; label: string; prompt: string }[] };

/** Run an agent through MCPGuard and watch each call get allowed, paused or blocked. */
export function Playground() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [prompt, setPrompt] = useState("");
  const [run, setRun] = useState<RunResult | { error: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/playground").then((r) => r.json()).then(setMeta);
  }, []);

  async function go(payload: object) {
    setBusy(true);
    setRun(null);
    const res = await fetch("/api/playground", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    setRun(await res.json());
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="panel p-4">
        <p className="label">scenarios · no API key needed</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {meta?.scenarios.map((s) => {
            const [kind, title] = s.label.split(": ");
            const tone = kind === "Safe" ? "text-allow border-allow/40" : kind === "Attack" ? "text-deny border-deny/40" : "text-pending border-pending/40";
            return (
              <button key={s.id} disabled={busy} onClick={() => go({ scenario: s.id })} className="group flex flex-col items-start gap-1.5 rounded-md border border-border bg-background/40 p-3 text-left transition-colors hover:border-border-strong hover:bg-surface-raised disabled:opacity-50">
                <span className="flex w-full items-center justify-between">
                  <span className={`data rounded-sm border px-1.5 text-[10px] uppercase tracking-wider ${tone}`}>{kind}</span>
                  <ArrowRight aria-hidden className="size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                </span>
                <span className="text-sm font-medium first-letter:uppercase">{title}</span>
                <span className="data text-xs text-muted-foreground">“{s.prompt}”</span>
              </button>
            );
          })}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); if (prompt.trim()) go({ prompt }); }} className="mt-4 flex gap-2">
          <input value={prompt} onChange={(e) => setPrompt(e.target.value)} disabled={!meta?.gemini || busy} placeholder={meta?.gemini ? "Ask the Gemini agent anything…" : "Free prompts need GEMINI_API_KEY + GEMINI_MODEL"} className="data flex-1 rounded-md border border-border-strong bg-background px-3 py-1.5 text-sm disabled:opacity-60" />
          <button disabled={!meta?.gemini || busy} className="inline-flex items-center gap-1.5 rounded-md bg-signal px-3 py-1.5 text-sm font-medium text-signal-foreground disabled:opacity-40"><Sparkles className="size-3.5" aria-hidden /> Run</button>
        </form>
      </section>
      {busy && <p className="text-sm text-muted-foreground">Running through the gateway…</p>}
      {run && "error" in run && <p role="alert" className="text-sm text-deny">{run.error}</p>}
      {run && "steps" in run && (
        <section className="panel p-4">
          <p className="label">{run.mode} agent · {run.steps.length} tool call(s)</p>
          <ol className="mt-3 flex flex-col gap-3">
            {run.steps.map((s, i) => {
              const pending = s.result.includes("approval_required");
              const tone = s.isError ? "border-deny/40" : pending ? "border-pending/40" : "border-allow/40";
              return (
                <li key={i} className={`rounded-md border ${tone} p-3`}>
                  <p className="data text-sm">{s.tool} <span className="text-muted-foreground">{JSON.stringify(s.args)}</span></p>
                  <pre className="data mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">{s.result}</pre>
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-sm">{run.answer}</p>
          <Link href="/" className="mt-2 inline-block text-xs text-signal">See it on the overview →</Link>
        </section>
      )}
    </div>
  );
}
