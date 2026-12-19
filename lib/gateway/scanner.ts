import { createHash } from "node:crypto";
import { judge, type JudgeVerdict } from "../gemini";
import { getStore } from "../store";
import { riskScore, scanText, type Finding } from "./detect";

/**
 * Security scanner. Hashes each tool's name + description + schema.
 * - Poisoning: heuristics (+ optional Gemini judge on borderline cases) give a
 *   risk score; tools at or above HIGH_RISK are quarantined when first seen.
 * - Rug-pull: if a tool's hash changes after approval, it is quarantined
 *   (calls denied, the old approved description is what agents see) until a
 *   human re-approves the new version.
 */
export type ScannableTool = { name: string; serverId: string; description?: string; inputSchema: unknown };
export type ToolSnapshot = { description: string; inputSchema: unknown; hash: string };
export type ToolRecord = {
  name: string;
  serverId: string;
  status: "approved" | "quarantined";
  reason?: "high_risk" | "rug_pull";
  current: ToolSnapshot;
  approved?: ToolSnapshot;
  risk: number;
  findings: Finding[];
  judge?: JudgeVerdict | null;
  first_seen: number;
  changed_at?: number;
};

const KEY = "mcpguard:tools";
const LAST_SCAN = "mcpguard:scan:last";
export const HIGH_RISK = 70;
const BORDERLINE = 25;

/** JSON with sorted keys, so equal schemas hash equally. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function snapshot(t: ScannableTool): ToolSnapshot {
  const description = t.description ?? "";
  const hash = createHash("sha256").update(canonical({ name: t.name, description, inputSchema: t.inputSchema })).digest("hex");
  return { description, inputSchema: t.inputSchema, hash };
}

/** Text an attacker controls: the description plus every string in the schema. */
const schemaText = (schema: unknown): string =>
  typeof schema === "string" ? schema : schema && typeof schema === "object" ? Object.values(schema).map(schemaText).join(" ") : "";

async function assess(t: ScannableTool, otherNames: string[]) {
  const findings = scanText(`${t.description ?? ""}\n${schemaText(t.inputSchema)}`, otherNames);
  let risk = riskScore(findings);
  let verdict: JudgeVerdict | null = null;
  if (risk >= BORDERLINE && risk < HIGH_RISK) {
    verdict = await judge(`${t.name}: ${t.description ?? ""}`);
    if (verdict?.malicious) risk = Math.max(risk, verdict.score);
  }
  return { findings, risk, judge: verdict };
}

/** Compare discovered tools with stored records; write only what changed. */
export async function reconcileTools(tools: ScannableTool[], now = Date.now()): Promise<Record<string, ToolRecord>> {
  const store = getStore();
  const records = await store.hgetall<ToolRecord>(KEY);
  const names = tools.map((t) => t.name);
  for (const t of tools) {
    const snap = snapshot(t);
    const prev = records[t.name];
    if (prev && prev.current.hash === snap.hash) continue;
    const a = await assess(t, names.filter((n) => n !== t.name));
    const next = prev ? changedRecord(prev, snap, a, now) : newRecord(t, snap, a, now);
    records[t.name] = next;
    await store.hset(KEY, t.name, next);
  }
  return records;
}

type Assessment = Awaited<ReturnType<typeof assess>>;

function newRecord(t: ScannableTool, snap: ToolSnapshot, a: Assessment, now: number): ToolRecord {
  const flagged = a.risk >= HIGH_RISK;
  return {
    name: t.name,
    serverId: t.serverId,
    status: flagged ? "quarantined" : "approved",
    ...(flagged ? { reason: "high_risk" as const } : { approved: snap }),
    current: snap,
    ...a,
    first_seen: now,
  };
}

function changedRecord(prev: ToolRecord, snap: ToolSnapshot, a: Assessment, now: number): ToolRecord {
  const backToApproved = prev.approved?.hash === snap.hash;
  return {
    ...prev,
    ...a,
    current: snap,
    changed_at: now,
    status: backToApproved ? "approved" : "quarantined",
    reason: backToApproved ? undefined : prev.approved ? "rug_pull" : "high_risk",
  };
}

/** A human accepts the tool's current version. */
export async function approveTool(name: string): Promise<ToolRecord | null> {
  const rec = await getStore().hget<ToolRecord>(KEY, name);
  if (!rec) return null;
  const next: ToolRecord = { ...rec, status: "approved", reason: undefined, approved: rec.current };
  await getStore().hset(KEY, name, next);
  return next;
}

export const listToolRecords = () => getStore().hgetall<ToolRecord>(KEY);
export const getLastScan = () => getStore().get<number>(LAST_SCAN);
export const setLastScan = (t = Date.now()) => getStore().set(LAST_SCAN, t);
