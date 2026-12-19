"use client";
import { useCallback, useEffect, useState } from "react";

/**
 * Poll a JSON endpoint. Pauses while the tab is hidden to save the Upstash
 * free-tier command quota.
 */
export function usePoll<T>(url: string | null, intervalMs = 3000, token?: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!url) return;
    try {
      const res = await fetch(url, { cache: "no-store", headers: token ? { authorization: `Bearer ${token}` } : undefined });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      setData(body as T);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [url, token]);

  useEffect(() => {
    if (!url) return;
    const first = setTimeout(refresh, 0);
    const id = setInterval(() => !document.hidden && refresh(), intervalMs);
    const onVisible = () => !document.hidden && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [url, intervalMs, refresh]);

  return { data, error, refresh };
}
