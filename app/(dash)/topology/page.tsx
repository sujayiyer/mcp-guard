"use client";
import { TopologyGraph } from "@/components/TopologyGraph";
import type { Overview, ServerInfo } from "@/lib/client/types";
import { usePoll } from "@/lib/client/usePoll";

export default function TopologyPage() {
  const servers = usePoll<{ servers: ServerInfo[] }>("/api/servers", 60_000);
  const overview = usePoll<Overview>("/api/overview", 2000);
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <div className="flex items-end justify-between">
        <div>
          <p className="label">topology</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Clients → MCPGuard → servers → tools</h1>
        </div>
        <Legend />
      </div>
      <section className="panel overflow-hidden">
        {servers.data && overview.data ? (
          <TopologyGraph servers={servers.data.servers.filter((s) => s.enabled)} events={overview.data.events} />
        ) : (
          <p className="p-10 text-center text-sm text-muted-foreground">{servers.error ?? overview.error ?? "Loading…"}</p>
        )}
      </section>
    </div>
  );
}

function Legend() {
  const items = [
    ["allowed", "bg-allow"],
    ["pending", "bg-pending"],
    ["denied", "bg-deny"],
  ];
  return (
    <ul className="data flex gap-4 text-xs text-muted-foreground" aria-label="Pulse colours">
      {items.map(([label, cls]) => (
        <li key={label} className="flex items-center gap-1.5"><span aria-hidden className={`h-0.5 w-4 ${cls}`} />{label}</li>
      ))}
    </ul>
  );
}
