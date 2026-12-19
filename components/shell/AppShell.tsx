"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect } from "react";
import { AdminPrompt } from "../AdminPrompt";
import { AdminProvider, useAdmin } from "../AdminProvider";
import { CommandPalette } from "../CommandPalette";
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
  "rounded-sm px-2 py-1.5 text-sm text-muted-foreground hover:bg-surface-raised hover:text-foreground aria-[current=page]:bg-surface-raised aria-[current=page]:text-signal";

/** Nav links; reads the URL, so it renders inside Suspense. */
function NavLinks({ path }: { path: string | null }) {
  const active = (href: string) => path !== null && (href === "/" ? path === "/" : path.startsWith(href));
  return NAV.map((n) => (
    <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined} className={linkClass}>
      {n.label}
    </Link>
  ));
}

function ActiveNavLinks() {
  return <NavLinks path={usePathname()} />;
}

function Shell({ children, devHint }: { children: React.ReactNode; devHint: boolean }) {
  useGoKeys();
  return (
    <div className="relative z-10 flex min-h-screen flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-4 border-b border-border bg-surface/80 p-4 backdrop-blur md:w-52 md:border-r md:border-b-0">
        <Link href="/" className="flex items-center gap-2">
          <span aria-hidden className="size-2 rounded-full bg-signal shadow-[0_0_12px_var(--accent-signal)]" />
          <span className="font-mono text-sm font-semibold tracking-tight">MCPGuard</span>
        </Link>
        <nav aria-label="Main" className="flex flex-wrap gap-1 md:flex-col">
          <Suspense fallback={<NavLinks path={null} />}>
            <ActiveNavLinks />
          </Suspense>
        </nav>
        <div className="mt-auto hidden text-xs text-muted-foreground md:block">
          <kbd className="rounded-sm border border-border px-1">⌘K</kbd> command palette
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-border px-6 py-3">
          <span className="label">mission control</span>
          <AdminButton />
        </header>
        <main className="min-w-0 flex-1 p-6">{children}</main>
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
