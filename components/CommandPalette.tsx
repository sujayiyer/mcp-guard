"use client";
import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAdmin } from "./AdminProvider";
import { NAV } from "./shell/nav";

/** ⌘K / Ctrl+K: jump anywhere, unlock admin. */
export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { isAdmin, setPromptOpen, lock } = useAdmin();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const run = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  const item = "flex cursor-pointer items-center justify-between rounded-sm px-3 py-2 text-sm aria-selected:bg-surface-raised aria-selected:text-signal";

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      label="Command palette"
      overlayClassName="fixed inset-0 z-50 bg-black/60"
      contentClassName="fixed left-1/2 top-[18vh] z-50 w-[min(560px,92vw)] -translate-x-1/2 panel shadow-2xl"
    >
      <Command.Input autoFocus placeholder="Jump to…" className="data w-full border-b border-border bg-transparent px-4 py-3 outline-none" />
      <Command.List className="max-h-80 overflow-y-auto p-2">
        <Command.Empty className="px-3 py-6 text-center text-sm text-muted-foreground">No matches.</Command.Empty>
        <Command.Group heading="Go to" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.12em] [&_[cmdk-group-heading]]:text-muted-foreground">
          {NAV.map((n) => (
            <Command.Item key={n.href} value={n.label} onSelect={() => run(() => router.push(n.href))} className={item}>
              {n.label}
              <span className="data text-xs text-muted-foreground">g {n.key}</span>
            </Command.Item>
          ))}
        </Command.Group>
        <Command.Group heading="Admin" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.12em] [&_[cmdk-group-heading]]:text-muted-foreground">
          {isAdmin ? (
            <Command.Item value="lock admin" onSelect={() => run(lock)} className={item}>Lock admin</Command.Item>
          ) : (
            <Command.Item value="unlock admin" onSelect={() => run(() => setPromptOpen(true))} className={item}>Unlock admin…</Command.Item>
          )}
        </Command.Group>
      </Command.List>
    </Command.Dialog>
  );
}
