import { KeysManager } from "@/components/KeysManager";

export default function KeysPage() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <div>
        <p className="label">api keys</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Client API keys</h1>
        <p className="mt-1 text-sm text-muted-foreground">Agents send <code className="data text-signal">Authorization: Bearer mcpguard_…</code>. Only a SHA-256 hash is stored.</p>
      </div>
      <KeysManager />
    </div>
  );
}
