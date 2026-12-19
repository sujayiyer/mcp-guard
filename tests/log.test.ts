import { describe, expect, it } from "vitest";
import { capArgs, logCallEvent, newEvent, recentEvents } from "@/lib/gateway/log";

const fields = { client: "c", tool: "weather.get_forecast", args: { location: "Berlin" }, decision: "allow" as const, policy_rule: null, latency_ms: 12, bytes: 100, est_tokens: 25, status: "ok" as const, flags: [] };

describe("call log", () => {
  it("returns events newest first", async () => {
    await logCallEvent(newEvent({ ...fields, tool: "a.first" }));
    await logCallEvent(newEvent({ ...fields, tool: "a.second" }));
    const [latest, previous] = await recentEvents(2);
    expect(latest.tool).toBe("a.second");
    expect(previous.tool).toBe("a.first");
    expect(latest.id).toMatch(/^evt_/);
  });

  it("caps oversized args", () => {
    expect(capArgs({ big: "x".repeat(10_000) })).toMatchObject({ _truncated: true });
    expect(capArgs({ small: 1 })).toEqual({ small: 1 });
  });
});
