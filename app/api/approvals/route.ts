// Approvals: list (GET) / approve or deny (POST, admin only).
import { z } from "zod";
import { isAdminRequest, requireAdmin } from "@/lib/gateway/admin";
import { decideApproval, listApprovals, type ApprovalStatus } from "@/lib/gateway/approvals";
import { redactValue } from "@/lib/gateway/outputGuard";
import { listToolRecords } from "@/lib/gateway/scanner";

const STATUSES = ["pending", "approved", "denied", "expired", "executed"] as const;

export async function GET(req: Request) {
  const status = new URL(req.url).searchParams.get("status");
  if (status && !STATUSES.includes(status as ApprovalStatus)) {
    return Response.json({ error: `status must be one of ${STATUSES.join(", ")}` }, { status: 400 });
  }
  const [approvals, tools] = await Promise.all([listApprovals((status as ApprovalStatus) || undefined), listToolRecords()]);
  // Visitors (public demo) see PII-redacted args; admins see what will run.
  const admin = isAdminRequest(req);
  return Response.json({
    approvals: approvals.map((a) => ({ ...a, args: admin ? a.args : redactValue(a.args), risk: tools[a.tool]?.risk ?? null })),
  });
}

const decisionSchema = z.object({ id: z.string().min(1).max(64), decision: z.enum(["approve", "deny"]) });
const httpStatus = { not_found: 404, not_pending: 409, expired: 410 } as const;

export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = decisionSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Body must be { id, decision: 'approve' | 'deny' }" }, { status: 400 });
  const result = await decideApproval(body.data.id, body.data.decision, "admin");
  return result.ok
    ? Response.json({ approval: result.approval })
    : Response.json({ error: result.error }, { status: httpStatus[result.error] });
}
