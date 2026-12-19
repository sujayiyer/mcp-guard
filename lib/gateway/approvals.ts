import { randomBytes } from "node:crypto";
import { getStore } from "../store";

/**
 * Pending approval queue. Approvals are asynchronous: the gateway never holds
 * a connection open. An approval belongs to the client that asked for it,
 * expires after the TTL, and can be executed exactly once.
 */
export type ApprovalStatus = "pending" | "approved" | "denied" | "expired" | "executed";

export type Approval = {
  id: string;
  client: string;
  tool: string;
  args: Record<string, unknown>;
  rule: string;
  status: ApprovalStatus;
  created_at: number;
  /** Pending: created + TTL. Approved: decided + TTL (time left to collect). */
  expires_at: number;
  decided_at?: number;
  decided_by?: string;
  executed_at?: number;
};

const KEY = "mcpguard:approvals";
const CLAIM = (id: string) => `mcpguard:approval:claim:${id}`;
const DECIDE = (id: string) => `mcpguard:approval:decide:${id}`;
const KEEP_MS = 24 * 60 * 60 * 1000; // listing prunes items older than this

export const approvalTtlMs = () => (Number(process.env.MCPGUARD_APPROVAL_TTL_SECONDS) || 600) * 1000;

const newId = () => `apr_${randomBytes(12).toString("base64url")}`;
const save = (a: Approval) => getStore().hset(KEY, a.id, a);

/** Pending/approved items past their expiry read as expired. */
function withExpiry(a: Approval, now: number): Approval {
  const open = a.status === "pending" || a.status === "approved";
  return open && now >= a.expires_at ? { ...a, status: "expired" } : a;
}

export async function createApproval(
  input: Pick<Approval, "client" | "tool" | "args" | "rule">,
  now = Date.now(),
): Promise<Approval> {
  const a: Approval = { ...input, id: newId(), status: "pending", created_at: now, expires_at: now + approvalTtlMs() };
  await save(a);
  return a;
}

export async function getApproval(id: string, now = Date.now()): Promise<Approval | null> {
  const a = await getStore().hget<Approval>(KEY, id);
  return a ? withExpiry(a, now) : null;
}

export async function listApprovals(status?: ApprovalStatus, now = Date.now()): Promise<Approval[]> {
  const all = Object.values(await getStore().hgetall<Approval>(KEY));
  const stale = all.filter((a) => now - a.created_at > KEEP_MS);
  await Promise.all(stale.map((a) => getStore().hdel(KEY, a.id)));
  return all
    .filter((a) => now - a.created_at <= KEEP_MS)
    .map((a) => withExpiry(a, now))
    .filter((a) => !status || a.status === status)
    .sort((x, y) => y.created_at - x.created_at);
}

export type DecideError = "not_found" | "not_pending" | "expired";

export async function decideApproval(
  id: string,
  decision: "approve" | "deny",
  by: string,
  now = Date.now(),
): Promise<{ ok: true; approval: Approval } | { ok: false; error: DecideError }> {
  const a = await getApproval(id, now);
  if (!a) return { ok: false, error: "not_found" };
  if (a.status === "expired") return { ok: false, error: "expired" };
  if (a.status !== "pending") return { ok: false, error: "not_pending" };
  // Only the first decision counts, even if two arrive at once.
  if (!(await getStore().setNX(DECIDE(id), decision, KEEP_MS / 1000))) return { ok: false, error: "not_pending" };
  const decided: Approval = {
    ...a,
    status: decision === "approve" ? "approved" : "denied",
    decided_at: now,
    decided_by: by,
    expires_at: decision === "approve" ? now + approvalTtlMs() : a.expires_at,
  };
  await save(decided);
  return { ok: true, approval: decided };
}

export type ClaimRefusal = "not_found" | "pending" | "denied" | "expired" | "already_executed";

/**
 * Claim an approved call for execution. Succeeds at most once per approval.
 * Another client's approval id reads as not_found, so ids can't be probed.
 */
export async function claimApproval(
  id: string,
  client: string,
  now = Date.now(),
): Promise<{ ok: true; approval: Approval } | { ok: false; reason: ClaimRefusal; approval?: Approval }> {
  const a = await getApproval(id, now);
  if (!a || a.client !== client) return { ok: false, reason: "not_found" };
  if (a.status === "executed") return { ok: false, reason: "already_executed", approval: a };
  if (a.status !== "approved") return { ok: false, reason: a.status, approval: a };
  if (!(await getStore().setNX(CLAIM(id), client, KEEP_MS / 1000))) {
    return { ok: false, reason: "already_executed", approval: a };
  }
  const executed: Approval = { ...a, status: "executed", executed_at: now };
  await save(executed);
  return { ok: true, approval: executed };
}
