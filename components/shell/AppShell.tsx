"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect } from "react";
import { AdminPrompt } from "../AdminPrompt";
import { AdminProvider, useAdmin } from "../AdminProvider";
import { CommandPalette } from "../CommandPalette";
import { usePoll } from "@/lib/client/usePoll";
import { NAV } from "./nav";

function AdminButton() {
  const { isAdmin, setPromptOpen, lock } = useAdmin();
  return isAdmin ? (
    <button onClick={lock} className="data rounded-sm border border-signal/50 px-2 py-0.5 text-xs text-signal hover:bg-signal/10">admin · lock</button>
  ) : (
    <button onClick={() => setPromptOpen(true)} className="data rounded-sm border border-border-strong px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground">read-only · unlock</button>
  );
}

/** "g" then a digit jumps between pages. */
function useGoKeys() {
  const router = useRouter();
  useEffect(() => {
    let armed = false;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, [contenteditable], .monaco-editor") || e.metaKey || e.ctrlKey) return;
      if (armed) {
        const hit = NAV.find((n) => n.key === e.key);
        if (hit) router.push(hit.href);
        armed = false;
      } else if (e.key === "g") armed = true;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
}

const linkClass =
  "group relative flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-surface-raised hover:text-foreground aria-[current=page]:bg-signal/10 aria-[current=page]:text-foreground";

/** Nav links; reads the URL, so it renders inside Suspense. */
function NavLinks({ path }: { path: string | null }) {
  const active = (href: string) => path !== null && (href === "/" ? path === "/" : path.startsWith(href));
  return NAV.map((n) => (
    <Link key={n.href} href={n.href} title={n.hint} aria-current={active(n.href) ? "page" : undefined} className={linkClass}>
      <span aria-hidden className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-signal opacity-0 group-aria-[current=page]:opacity-100" />
      <n.icon aria-hidden className="size-4 shrink-0 group-aria-[current=page]:text-signal" strokeWidth={1.75} />
      <span className="flex-1">{n.label}</span>
      <kbd className="kbd hidden opacity-0 transition-opacity group-hover:opacity-100 md:inline">g {n.key}</kbd>
    </Link>
  ));
}

function ActiveNavLinks() {
  return <NavLinks path={usePathname()} />;
}

/** Current page name for the header breadcrumb. */
function PageTitle() {
  const path = usePathname();
  const hit = NAV.find((n) => (n.href === "/" ? path === "/" : path.startsWith(n.href)));
  const sub = path.startsWith("/calls/") ? "Call trace" : null;
  return <span className="text-sm text-foreground">{sub ?? hit?.label ?? ""}</span>;
}

type Status = { storage: "redis" | "memory"; gemini: boolean; servers: { enabled: number; total: number } };

function StatusPanel() {
  const { data, error } = usePoll<Status>("/api/status", 30_000);
  const row = (label: string, value: string, ok: boolean) => (
    <div className="flex items-center justify-between gap-2">
      <span>{label}</span>
      <span className="data flex items-center gap-1.5 text-foreground/80">
        <span aria-hidden className={`size-1.5 rounded-full ${ok ? "bg-allow" : "bg-muted-foreground/60"}`} />
        {value}
      </span>
    </div>
  );
  return (
    <div className="hidden flex-col gap-1.5 rounded-md border border-border bg-background/40 p-3 text-[11px] text-muted-foreground md:flex" aria-label="System status">
      <p className="label mb-0.5">system</p>
      {row("gateway", error ? "offline" : data ? "online" : "…", !error && !!data)}
      {data && row("storage", data.storage === "redis" ? "upstash" : "in-memory", data.storage === "redis")}
      {data && row("gemini", data.gemini ? "on" : "off", data.gemini)}
      {data && row("servers", `${data.servers.enabled}/${data.servers.total}`, true)}
    </div>
  );
}

function Shell({ children, devHint }: { children: React.ReactNode; devHint: boolean }) {
  useGoKeys();
  return (
    <div className="relative z-10 flex min-h-screen flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-4 border-b border-border bg-surface/80 p-4 backdrop-blur md:sticky md:top-0 md:h-screen md:w-60 md:border-r md:border-b-0">
        <Link href="/" className="flex items-center gap-2.5 px-1 pt-1">
          <span aria-hidden className="grid size-7 place-items-center rounded-md border border-signal/40 bg-signal/10 shadow-[0_0_18px_-4px_var(--accent-signal)]">
            <span className="size-2 rounded-full bg-signal shadow-[0_0_10px_var(--accent-signal)]" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="font-mono text-sm font-semibold tracking-tight">MCPGuard</span>
            <span className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">mcp security gateway</span>
          </span>
        </Link>
        <nav aria-label="Main" className="flex flex-wrap gap-1 md:flex-col">
          <Suspense fallback={<NavLinks path={null} />}>
            <ActiveNavLinks />
          </Suspense>
        </nav>
        <div className="mt-auto flex flex-col gap-3">
          <StatusPanel />
          <p className="hidden items-center gap-1.5 px-1 text-xs text-muted-foreground md:flex">
            <kbd className="kbd">⌘K</kbd> command palette
          </p>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-border bg-background/70 px-6 py-3 backdrop-blur-md">
          <span className="flex items-center gap-2">
            <span className="label">mcpguard</span>
            <span aria-hidden className="text-muted-foreground/50">/</span>
            <Suspense fallback={null}>
              <PageTitle />
            </Suspense>
          </span>
          <AdminButton />
        </header>
        <main className="min-w-0 flex-1 px-6 py-8">{children}</main>
      </div>
      <CommandPalette />
      <AdminPrompt devHint={devHint} />
    </div>
  );
}

export function AppShell({ children, devHint }: { children: React.ReactNode; devHint: boolean }) {
  return (
    <AdminProvider>
      <Shell devHint={devHint}>{children}</Shell>
    </AdminProvider>
  );
}
