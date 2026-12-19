import { randomUUID } from "node:crypto";
import { getStore } from "../store";
import { redactValue } from "./outputGuard";

/** Structured call events (SPEC section 4, step 8). */
export type Decision = "allow" | "deny" | "approval_required";
export type CallStatus = "ok" | "error" | "blocked" | "pending" | "rate_limited";

export type TraceStepName = "auth" | "policy" | "rate_limit" | "approval" | "proxy" | "output_guard";
export type TraceStep = {
  step: TraceStepName;
  ms: number;
  outcome: "pass" | "block" | "pending" | "skip" | "error";
  detail?: string;
};

export type CallEvent = {
  id: string;
  ts: string;
  client: string;
  tool: string;
  args: unknown; // PII-redacted
  decision: Decision;
  policy_rule: string | null;
  latency_ms: number;
  bytes: number;
  est_tokens: number;
  status: CallStatus;
  flags: string[];
  approval_id?: string;
  error?: string;
  trace?: TraceStep[];
};

export const EVENTS_STREAM = "mcpguard:events";
const MAX_EVENTS = 1_000;
const MAX_ARGS_BYTES = 4_096;

/** Keep logged args small: oversized args are replaced by a marker. */
export function capArgs(args: unknown): unknown {
  const json = JSON.stringify(args ?? {});
  return json.length <= MAX_ARGS_BYTES ? args : { _truncated: true, bytes: json.length };
}

export function newEvent(fields: Omit<CallEvent, "id" | "ts">): CallEvent {
  return { id: `evt_${randomUUID()}`, ts: new Date().toISOString(), ...fields, args: redactValue(capArgs(fields.args)) };
}

export async function logCallEvent(event: CallEvent): Promise<void> {
  try {
    await getStore().xadd(EVENTS_STREAM, event, MAX_EVENTS);
  } catch (err) {
    // Logging must never break a tool call.
    console.error("[mcpguard] failed to log event", err);
  }
}

export async function recentEvents(count = 50): Promise<CallEvent[]> {
  return getStore().xrevrange<CallEvent>(EVENTS_STREAM, Math.min(Math.max(count, 1), MAX_EVENTS));
}

/** One event by id (searches the retained stream). */
export async function findEvent(id: string): Promise<CallEvent | null> {
  return (await recentEvents(MAX_EVENTS)).find((e) => e.id === id) ?? null;
}
