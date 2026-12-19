"use client";
import "@xyflow/react/dist/style.css";
import { Background, Position, ReactFlow, type Edge, type Node } from "@xyflow/react";
import { useEffect, useMemo, useState } from "react";
import { bucketColor, bucketOf, type Bucket } from "@/lib/client/format";
import type { ServerInfo } from "@/lib/client/types";
import type { CallEvent } from "@/lib/gateway/log";

/** clients → MCPGuard → servers → tools. Each new call pulses along its path. */
const COL = { client: 0, gateway: 260, server: 520, tool: 800 };
const ROW = 56;
const PULSE_MS = 1600;

const nodeStyle = (accent?: string): React.CSSProperties => ({
  background: "var(--surface)",
  color: "var(--foreground)",
  border: `1px solid ${accent ?? "var(--border-strong)"}`,
  borderRadius: 4,
  fontFamily: "var(--font-mono)",
  fontSize: 12,
  padding: "6px 10px",
  width: "auto",
});

function layout(clients: string[], servers: ServerInfo[]) {
  const tools = servers.flatMap((s) => s.tools.map((t) => ({ server: s.id, name: t.name })));
  const mid = (n: number) => ((tools.length - 1) * ROW - (n - 1) * ROW) / 2;
  const nodes: Node[] = [
    ...clients.map((c, i) => ({ id: `c:${c}`, position: { x: COL.client, y: mid(clients.length) + i * ROW }, data: { label: c }, style: nodeStyle(), sourcePosition: Position.Right, targetPosition: Position.Left })),
    { id: "gw", position: { x: COL.gateway, y: mid(1) - 6 }, data: { label: "MCPGuard" }, style: { ...nodeStyle("var(--accent-signal)"), color: "var(--accent-signal)", fontWeight: 600, boxShadow: "0 0 24px -6px var(--accent-signal)" }, sourcePosition: Position.Right, targetPosition: Position.Left },
    ...servers.map((s, i) => {
      const first = tools.findIndex((t) => t.server === s.id);
      const y = first >= 0 ? (first + (s.tools.length - 1) / 2) * ROW : mid(servers.length) + i * ROW;
      return { id: `s:${s.id}`, position: { x: COL.server, y }, data: { label: s.name }, style: nodeStyle(), sourcePosition: Position.Right, targetPosition: Position.Left };
    }),
    ...tools.map((t, i) => ({ id: `t:${t.name}`, position: { x: COL.tool, y: i * ROW }, data: { label: t.name }, style: { ...nodeStyle(), color: "var(--muted-foreground)" }, targetPosition: Position.Left, sourcePosition: Position.Right })),
  ];
  const edges: Edge[] = [
    ...clients.map((c) => ({ id: `e:c:${c}`, source: `c:${c}`, target: "gw" })),
    ...servers.map((s) => ({ id: `e:s:${s.id}`, source: "gw", target: `s:${s.id}` })),
    ...tools.map((t) => ({ id: `e:t:${t.name}`, source: `s:${t.server}`, target: `t:${t.name}` })),
  ];
  return { nodes, edges };
}

/** Edges a call travels: denied/pending calls stop at the gateway. */
function pathOf(e: CallEvent): string[] {
  const ids = [`e:c:${e.client}`];
  const b = bucketOf(e);
  if (b === "allow" || b === "error") {
    const server = e.tool.split(".")[0];
    ids.push(`e:s:${server}`, `e:t:${e.tool}`);
  }
  return ids;
}

export function TopologyGraph({ servers, events }: { servers: ServerInfo[]; events: CallEvent[] }) {
  const clients = useMemo(() => [...new Set(events.map((e) => e.client))].slice(0, 8), [events]);
  const base = useMemo(() => layout(clients.length ? clients : ["(no clients yet)"], servers), [clients, servers]);
  const [prevEvents, setPrevEvents] = useState(events);
  const [pulses, setPulses] = useState<Record<string, Bucket>>({});

  // New events since the last poll light up their path (history is not replayed).
  if (events !== prevEvents) {
    const seen = new Set(prevEvents.map((e) => e.id));
    const fresh = events.filter((e) => !seen.has(e.id));
    setPrevEvents(events);
    if (fresh.length) {
      const next = { ...pulses };
      for (const e of [...fresh].reverse()) for (const id of pathOf(e)) next[id] = bucketOf(e);
      setPulses(next);
    }
  }

  useEffect(() => {
    if (!Object.keys(pulses).length) return;
    const t = setTimeout(() => setPulses({}), PULSE_MS);
    return () => clearTimeout(t);
  }, [pulses]);

  const edges = base.edges.map((e) => {
    const bucket = pulses[e.id];
    return {
      ...e,
      animated: !!bucket,
      style: { stroke: bucket ? bucketColor[bucket] : "var(--border-strong)", strokeWidth: bucket ? 2.5 : 1, transition: "stroke 300ms" },
    };
  });

  return (
    <div className="h-[560px]" aria-label="Topology graph of clients, gateway, servers and tools">
      <ReactFlow nodes={base.nodes} edges={edges} fitView forceColorMode="dark" nodesDraggable={false} nodesConnectable={false} proOptions={{ hideAttribution: true }} style={{ background: "transparent" }}>
        <Background color="var(--grid-line)" gap={24} />
      </ReactFlow>
    </div>
  );
}
