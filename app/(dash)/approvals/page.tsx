import { ApprovalInbox } from "@/components/ApprovalInbox";

export default function ApprovalsPage() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <div>
        <p className="label">approvals</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Approval inbox</h1>
      </div>
      <ApprovalInbox />
    </div>
  );
}
