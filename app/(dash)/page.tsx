// Mission control overview. Stub: real KPIs + live event stream come in Milestone 3.
const statuses = [
  { label: "allow", className: "text-allow border-allow/40" },
  { label: "pending", className: "text-pending border-pending/40" },
  { label: "deny", className: "text-deny border-deny/40" },
];

export default function OverviewPage() {
  return (
    <main className="relative z-10 mx-auto w-full max-w-6xl p-6">
      <p className="label">MCPGuard</p>
      <h1 className="mt-1 text-xl font-semibold">
        Mission control <span className="text-signal">·</span>{" "}
        <span className="data text-muted-foreground">setup ok</span>
      </h1>
      <section className="panel mt-6 p-4">
        <p className="label">Theme tokens</p>
        <div className="mt-3 flex gap-2">
          {statuses.map((s) => (
            <span key={s.label} className={`data rounded-sm border px-2 py-0.5 ${s.className}`}>
              {s.label}
            </span>
          ))}
        </div>
      </section>
    </main>
  );
}
