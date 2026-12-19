"use client";
import { useState } from "react";
import { useAdmin } from "./AdminProvider";

/** Modal to enter the admin token. */
export function AdminPrompt({ devHint }: { devHint: boolean }) {
  const { promptOpen, setPromptOpen, unlock } = useAdmin();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (!promptOpen) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (await unlock(value.trim())) {
      setPromptOpen(false);
      setValue("");
      setError(null);
    } else setError("Token rejected.");
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={() => setPromptOpen(false)}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-title"
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === "Escape" && setPromptOpen(false)}
        className="panel w-full max-w-sm p-4 shadow-2xl"
      >
        <p id="admin-title" className="label">Unlock admin</p>
        <p className="mt-2 text-sm text-muted-foreground">Approving calls, editing policies and managing keys need the admin token.</p>
        <label className="mt-4 block">
          <span className="sr-only">Admin token</span>
          <input
            autoFocus
            type="password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="ADMIN_TOKEN"
            className="data w-full rounded-md border border-border-strong bg-background px-3 py-2"
          />
        </label>
        {devHint && (
          <p className="mt-2 text-xs text-muted-foreground">
            Local dev: <code className="text-signal">mcpguard_dev_admin</code>
          </p>
        )}
        {error && <p role="alert" className="mt-2 text-sm text-deny">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={() => setPromptOpen(false)} className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-surface-raised">Cancel</button>
          <button type="submit" className="rounded-md bg-signal px-3 py-1.5 text-sm font-medium text-signal-foreground hover:opacity-90">Unlock</button>
        </div>
      </form>
    </div>
  );
}
