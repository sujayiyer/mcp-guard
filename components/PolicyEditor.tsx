"use client";
import Editor, { type BeforeMount } from "@monaco-editor/react";
import { useEffect, useState } from "react";
import { useAdmin } from "./AdminProvider";

/** Monaco YAML editor + dry-run panel ("this call would be: DENY by rule 1"). */
const defineTheme: BeforeMount = (monaco) => {
  monaco.editor.defineTheme("mcpguard", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "7d8590" },
      { token: "type", foreground: "7ee0f0" },
      { token: "string", foreground: "c8e88f" },
    ],
    colors: { "editor.background": "#0f1114", "editor.lineHighlightBackground": "#171a1f", "editorLineNumber.foreground": "#4a5059" },
  });
};

type DryRun = { action?: string; rule?: string; summary?: string; error?: string };

export function PolicyEditor() {
  const { isAdmin, adminFetch, setPromptOpen } = useAdmin();
  const [yaml, setYaml] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/policies").then((r) => r.json()).then((b) => {
      if (!live) return;
      setYaml(b.yaml);
      setSaved(b.yaml);
    });
    return () => {
      live = false;
    };
  }, []);

  async function save() {
    if (!isAdmin) return setPromptOpen(true);
    const res = await adminFetch("/api/policies", { method: "PUT", body: JSON.stringify({ yaml }) });
    const body = await res.json();
    if (res.ok) setSaved(yaml);
    setStatus(res.ok ? { ok: true, text: `Saved · ${body.rules} rules live` } : { ok: false, text: body.error });
  }

  const dirty = yaml !== null && yaml !== saved;
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <section className="panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-4 py-2">
          <p className="label">policy.yaml {dirty && <span className="text-pending">· unsaved</span>}</p>
          <button onClick={save} disabled={!dirty} className="rounded-md bg-signal px-3 py-1 text-sm font-medium text-signal-foreground hover:opacity-90 disabled:opacity-40">
            Save
          </button>
        </div>
        <div className="h-[560px]">
          {yaml !== null && (
            <Editor
              language="yaml"
              theme="mcpguard"
              beforeMount={defineTheme}
              value={yaml}
              onChange={(v) => setYaml(v ?? "")}
              options={{ fontSize: 13, fontFamily: "var(--font-geist-mono), monospace", minimap: { enabled: false }, scrollBeyondLastLine: false, tabSize: 2, readOnly: !isAdmin }}
            />
          )}
        </div>
        {status && <p role="status" className={`data border-t border-border px-4 py-2 text-xs ${status.ok ? "text-allow" : "text-deny"}`}>{status.text}</p>}
        {!isAdmin && <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">Read-only. Unlock admin to edit.</p>}
      </section>
      <DryRunPanel yaml={yaml} />
    </div>
  );
}

function DryRunPanel({ yaml }: { yaml: string | null }) {
  const [client, setClient] = useState("dev-client");
  const [tool, setTool] = useState("ops.send_email");
  const [args, setArgs] = useState('{ "to": "bob@gmail.com" }');
  const [result, setResult] = useState<DryRun | null>(null);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    let parsed: unknown;
    try {
      parsed = JSON.parse(args || "{}");
    } catch {
      return setResult({ error: "args must be JSON" });
    }
    const res = await fetch("/api/policies", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client, tool, args: parsed, yaml }) });
    setResult(await res.json());
  }

  const tone = result?.action === "deny" ? "text-deny border-deny/40" : result?.action === "require_approval" ? "text-pending border-pending/40" : "text-allow border-allow/40";
  const input = "data w-full rounded-md border border-border-strong bg-background px-3 py-1.5";
  return (
    <section className="panel p-4">
      <p className="label">dry run</p>
      <p className="mt-1 text-xs text-muted-foreground">Tests the editor&apos;s current text, saved or not. Changes nothing.</p>
      <form onSubmit={run} className="mt-4 flex flex-col gap-3">
        <label className="flex flex-col gap-1"><span className="label">client</span><input value={client} onChange={(e) => setClient(e.target.value)} className={input} /></label>
        <label className="flex flex-col gap-1"><span className="label">tool</span><input value={tool} onChange={(e) => setTool(e.target.value)} className={input} /></label>
        <label className="flex flex-col gap-1"><span className="label">args (json)</span><textarea value={args} onChange={(e) => setArgs(e.target.value)} rows={4} className={input} /></label>
        <button className="self-start rounded-md border border-signal/50 px-3 py-1.5 text-sm text-signal hover:bg-signal/10">Run dry run</button>
      </form>
      {result && (
        <div role="status" className={`data mt-4 rounded-md border p-3 text-sm ${result.error ? "border-deny/40 text-deny" : tone}`}>
          {result.error ?? result.summary}
        </div>
      )}
    </section>
  );
}
