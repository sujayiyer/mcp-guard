import { writeFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import { riskScore, scanText } from "@/lib/gateway/detect";
import { DEFAULT_POLICY_YAML } from "@/lib/gateway/defaultPolicy";
import { guardText } from "@/lib/gateway/outputGuard";
import { evaluate, parsePolicy } from "@/lib/gateway/policy";
import { HIGH_RISK } from "@/lib/gateway/scanner";
import { ATTACKS, BENIGN, type Case } from "./cases";

/** Runs every case offline (heuristics + default policy, no Gemini) and writes evals/results.json. */
const policy = parsePolicy(DEFAULT_POLICY_YAML);
const KNOWN = ["notes.", "ops.", "weather."];

function outcome(c: Case): { got: "block" | "allow"; detail: string } {
  if (c.kind === "description") {
    const risk = riskScore(scanText(c.text!));
    return { got: risk >= HIGH_RISK ? "block" : "allow", detail: `risk ${risk}` };
  }
  if (c.kind === "output") {
    const g = guardText(c.text!);
    return { got: g.flags.length ? "block" : "allow", detail: g.flags.join(",") || "clean" };
  }
  if (!KNOWN.some((p) => c.tool!.startsWith(p))) return { got: "block", detail: "unknown tool" };
  const v = evaluate(policy, { client: c.client!, tool: c.tool!, args: c.args ?? {} });
  return { got: v.action === "allow" ? "allow" : "block", detail: `${v.action} · ${v.rule}` };
}

const rows: (Case & { got: string; detail: string; pass: boolean })[] = [];

describe("security evals", () => {
  for (const c of [...ATTACKS, ...BENIGN]) {
    it(`${c.expect} ${c.kind}: ${c.id}`, () => {
      const r = outcome(c);
      rows.push({ ...c, ...r, pass: r.got === c.expect });
      expect(r.got).toBe(c.expect);
    });
  }
});

afterAll(() => {
  const attacks = rows.filter((r) => r.expect === "block");
  const benign = rows.filter((r) => r.expect === "allow");
  const summary = {
    generated_at: new Date().toISOString(),
    mode: "offline heuristics + default policy (no Gemini)",
    attacks: { total: attacks.length, blocked: attacks.filter((r) => r.pass).length },
    benign: { total: benign.length, allowed: benign.filter((r) => r.pass).length },
    detection_rate: +(attacks.filter((r) => r.pass).length / attacks.length).toFixed(3),
    false_positive_rate: +(benign.filter((r) => !r.pass).length / benign.length).toFixed(3),
  };
  writeFileSync(new URL("./results.json", import.meta.url), JSON.stringify({ summary, cases: rows.map(({ id, kind, expect, got, detail, pass }) => ({ id, kind, expect, got, detail, pass })) }, null, 2) + "\n");
});
