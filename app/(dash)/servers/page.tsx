import { ServerCards } from "@/components/ServerCards";

export default function ServersPage() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <div>
        <p className="label">servers</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Servers &amp; security scan</h1>
        <p className="mt-1 text-sm text-muted-foreground">Every tool is hashed (name + description + schema). Poisoned or changed tools are quarantined until a human approves them.</p>
      </div>
      <ServerCards />
    </div>
  );
}
