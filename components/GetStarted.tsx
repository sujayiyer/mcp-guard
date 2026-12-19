"use client";
import { Check, Copy, Play } from "lucide-react";
import { useState } from "react";

const SCENARIOS = ["weather", "exfil", "approval", "shell"];

/** Empty-state helper: one click sends demo traffic through the gateway; or connect a real agent. */
export function GetStarted({ onDone }: { onDone?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const origin = typeof window === "undefined" ? "http://localhost:3000" : window.location.origin;
  const cmd = `claude mcp add --transport http mcpguard ${origin}/api/mcp --header "Authorization: Bearer <your-key>"`;

  async function demo() {
    setBusy(true);
    for (const scenario of SCENARIOS) {
      await fetch("/api/playground", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ scenario }) }).catch(() => null);
    }
    setBusy(false);
    onDone?.();
  }

  return (
    <div className="grid gap-4 p-6 md:grid-cols-2">
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm font-medium">No calls yet</p>
        <p className="text-sm text-muted-foreground">Send four demo calls (a safe lookup, an exfiltration attempt, a transfer and a shell command) and watch MCPGuard allow, block and pause them.</p>
        <button onClick={demo} disabled={busy} className="mt-1 inline-flex items-center gap-2 rounded-md bg-signal px-3 py-1.5 text-sm font-medium text-signal-foreground shadow-[0_0_20px_-6px_var(--accent-signal)] hover:opacity-90 disabled:opacity-50">
          <Play className="size-3.5" aria-hidden /> {busy ? "Sending…" : "Generate demo traffic"}
        </button>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <p className="label">or connect an agent</p>
        <div className="flex items-start gap-2 rounded-md border border-border bg-background p-3">
          <code suppressHydrationWarning className="data min-w-0 flex-1 break-all text-xs text-foreground/90">{cmd}</code>
          <button onClick={() => { navigator.clipboard.writeText(cmd); setCopied(true); setTimeout(() => setCopied(false), 1500); }} aria-label="Copy command" className="shrink-0 text-muted-foreground hover:text-foreground">
            {copied ? <Check className="size-4 text-allow" /> : <Copy className="size-4" />}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">Create a key on the API keys page.</p>
      </div>
    </div>
  );
}
