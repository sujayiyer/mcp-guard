import type { CallEvent } from "@/lib/gateway/log";

export type Bucket = "allow" | "pending" | "deny" | "error";

/** Colour bucket of a call: green allowed, amber pending, red denied. */
export function bucketOf(e: Pick<CallEvent, "decision" | "status">): Bucket {
  if (e.decision === "deny" || e.status === "blocked" || e.status === "rate_limited") return "deny";
  if (e.status === "pending") return "pending";
  if (e.status === "error") return "error";
  return "allow";
}

export const bucketText: Record<Bucket, string> = {
  allow: "text-allow border-allow/40 bg-allow/10",
  pending: "text-pending border-pending/40 bg-pending/10",
  deny: "text-deny border-deny/40 bg-deny/10",
  error: "text-deny border-deny/30 bg-transparent",
};

export const bucketColor: Record<Bucket, string> = {
  allow: "var(--status-allow)",
  pending: "var(--status-pending)",
  deny: "var(--status-deny)",
  error: "var(--status-deny)",
};

export const time = (iso: string | number) => new Date(iso).toLocaleTimeString("en-GB", { hour12: false });
export const fmtInt = (n: number) => new Intl.NumberFormat("en").format(Math.round(n));

export function eventLabel(e: Pick<CallEvent, "decision" | "status">): string {
  if (e.status === "rate_limited") return "rate limited";
  if (e.status === "pending") return "pending";
  if (e.decision === "deny") return "denied";
  if (e.status === "error") return "error";
  return "allowed";
}
