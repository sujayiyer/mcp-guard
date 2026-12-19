import { describe, expect, it } from "vitest";
import { approvalTtlMs, claimApproval, createApproval, decideApproval, getApproval, listApprovals } from "@/lib/gateway/approvals";

const T0 = 1_800_000_000_000;
const make = (client = "agent", now = T0) => createApproval({ client, tool: "ops.send_email", args: { to: "a@example.com" }, rule: "rule 3" }, now);

describe("approvals", () => {
  it("runs an approved call exactly once", async () => {
    const a = await make();
    expect((await claimApproval(a.id, "agent", T0 + 1)).ok).toBe(false); // still pending
    expect((await decideApproval(a.id, "approve", "admin", T0 + 2)).ok).toBe(true);
    const first = await claimApproval(a.id, "agent", T0 + 3);
    expect(first).toMatchObject({ ok: true, approval: { status: "executed" } });
    expect(await claimApproval(a.id, "agent", T0 + 4)).toMatchObject({ ok: false, reason: "already_executed" });
  });

  it("reports denial and cannot be re-decided", async () => {
    const a = await make();
    await decideApproval(a.id, "deny", "admin", T0 + 1);
    expect(await claimApproval(a.id, "agent", T0 + 2)).toMatchObject({ ok: false, reason: "denied" });
    expect(await decideApproval(a.id, "approve", "admin", T0 + 3)).toEqual({ ok: false, error: "not_pending" });
  });

  it("expires pending approvals after the TTL", async () => {
    const a = await make();
    const later = T0 + approvalTtlMs();
    expect((await getApproval(a.id, later))?.status).toBe("expired");
    expect(await decideApproval(a.id, "approve", "admin", later)).toEqual({ ok: false, error: "expired" });
    expect(await claimApproval(a.id, "agent", later)).toMatchObject({ ok: false, reason: "expired" });
  });

  it("gives an approved call a fresh TTL to be collected, then expires", async () => {
    const a = await make();
    const decidedAt = T0 + approvalTtlMs() - 1_000; // approved just before expiry
    await decideApproval(a.id, "approve", "admin", decidedAt);
    expect((await getApproval(a.id, T0 + approvalTtlMs() + 1_000))?.status).toBe("approved");
    expect(await claimApproval(a.id, "agent", decidedAt + approvalTtlMs())).toMatchObject({ ok: false, reason: "expired" });
  });

  it("hides one client's approval from another", async () => {
    const a = await make("agent");
    await decideApproval(a.id, "approve", "admin", T0 + 1);
    expect(await claimApproval(a.id, "other-client", T0 + 2)).toMatchObject({ ok: false, reason: "not_found" });
    expect((await claimApproval(a.id, "agent", T0 + 3)).ok).toBe(true);
  });

  it("uses unguessable ids and lists by status", async () => {
    const a = await make("lister", T0);
    expect(a.id).toMatch(/^apr_[A-Za-z0-9_-]{16}$/);
    const pending = await listApprovals("pending", T0 + 1);
    expect(pending.map((p) => p.id)).toContain(a.id);
  });
});
