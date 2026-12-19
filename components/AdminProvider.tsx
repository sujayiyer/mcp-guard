"use client";
import { createContext, useCallback, useContext, useState, useSyncExternalStore } from "react";

/** Admin token for dashboard actions, kept in sessionStorage (this tab only). */
type AdminCtx = {
  token: string | null;
  isAdmin: boolean;
  unlock: (token: string) => Promise<boolean>;
  lock: () => void;
  adminFetch: (url: string, init?: RequestInit) => Promise<Response>;
  promptOpen: boolean;
  setPromptOpen: (open: boolean) => void;
};

const Ctx = createContext<AdminCtx | null>(null);
const KEY = "mcpguard.admin";
const EVENT = "mcpguard-admin";

// sessionStorage as an external store, so server and client renders agree.
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};
const readToken = () => sessionStorage.getItem(KEY);
const writeToken = (t: string | null) => {
  if (t) sessionStorage.setItem(KEY, t);
  else sessionStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVENT));
};

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const token = useSyncExternalStore(subscribe, readToken, () => null);
  const [promptOpen, setPromptOpen] = useState(false);

  const adminFetch = useCallback(
    (url: string, init: RequestInit = {}) =>
      fetch(url, { ...init, headers: { "content-type": "application/json", ...init.headers, authorization: `Bearer ${token ?? ""}` } }),
    [token],
  );

  const unlock = useCallback(async (candidate: string) => {
    const res = await fetch("/api/keys", { headers: { authorization: `Bearer ${candidate}` } });
    if (!res.ok) return false;
    writeToken(candidate);
    return true;
  }, []);

  const lock = useCallback(() => writeToken(null), []);

  return (
    <Ctx.Provider value={{ token, isAdmin: !!token, unlock, lock, adminFetch, promptOpen, setPromptOpen }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAdmin() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAdmin must be used inside AdminProvider");
  return ctx;
}
