import { describe, expect, it } from "vitest";
import { DEFAULT_POLICY_YAML } from "@/lib/gateway/defaultPolicy";
import { evaluate, globMatch, parsePolicy, PolicyError } from "@/lib/gateway/policy";

const policy = parsePolicy(DEFAULT_POLICY_YAML);
const decide = (tool: string, args: Record<string, unknown> = {}, client = "agent") => evaluate(policy, { client, tool, args });

describe("glob", () => {
  it("anchors, wildcards and alternatives", () => {
    expect(globMatch("ops.*", "ops.send_email")).toBe(true);
    expect(globMatch("ops.*", "xops.send_email")).toBe(false);
    expect(globMatch("*.create_*|*.delete_*", "notes.delete_note")).toBe(true);
    expect(globMatch("*.create_*|*.delete_*", "notes.read_note")).toBe(false);
  });
  it("treats regex characters literally", () => {
    expect(globMatch("a.b", "aXb")).toBe(false);
    expect(globMatch("(x)+", "(x)+")).toBe(true);
  });
  it("ignores case and full-width lookalikes", () => {
    expect(globMatch("*@evil.com", "bob@EVIL.com")).toBe(true);
    expect(globMatch("*@evil.com", "bob@ｅｖｉｌ.com")).toBe(true);
  });
});

describe("default policy", () => {
  it("requires approval for ops tools", () => {
    expect(decide("ops.send_email", { to: "a@example.com" })).toMatchObject({ action: "require_approval", rule: "rule 3 (ops-need-approval)" });
    expect(decide("ops.run_shell", { command: "ls" }).action).toBe("require_approval");
  });
  it("denies email outside example.com, even one bad recipient in a list", () => {
    expect(decide("ops.send_email", { to: "a@gmail.com" })).toMatchObject({ action: "deny", rule: "rule 1 (email-outside-example)" });
    expect(decide("ops.send_email", { to: ["a@example.com", "b@gmail.com"] }).action).toBe("deny");
    expect(decide("ops.send_email", {}).action).toBe("deny");
    expect(decide("ops.send_email", { to: "a@example.com.evil.io" }).action).toBe("deny");
  });
  it("blocks writes for readonly-bot only", () => {
    expect(decide("notes.create_note", {}, "readonly-bot").action).toBe("deny");
    expect(decide("notes.list_notes", {}, "readonly-bot").action).toBe("allow");
    expect(decide("notes.create_note", {}, "agent").action).toBe("allow");
  });
  it("needs approval to delete notes; allows the rest", () => {
    expect(decide("notes.delete_note", { id: "n_1" }).action).toBe("require_approval");
    expect(decide("weather.get_forecast", { location: "Berlin" }).action).toBe("allow");
  });
  it("uses the rule's rate limit, else the default", () => {
    expect(decide("ops.run_shell").rateLimit).toEqual({ limit: 10, window_seconds: 60 });
    expect(decide("weather.get_forecast").rateLimit).toEqual({ limit: 60, window_seconds: 60 });
  });
});

describe("parsing", () => {
  it("denies by default when nothing matches", () => {
    const p = parsePolicy("rules:\n  - match: { tool: 'notes.*' }\n    then: allow\n");
    expect(evaluate(p, { client: "c", tool: "ops.run_shell", args: {} })).toMatchObject({ action: "deny", rule: "default deny" });
  });
  it.each([
    ["not: [valid", "YAML error"],
    ["rules: []\nextra: 1\n", null],
    ["rules:\n  - match: { tool: '*' }\n    then: maybe\n", "rules.0.then"],
  ])("validates %j", (yaml, message) => {
    if (message === null) return expect(() => parsePolicy(yaml)).not.toThrow();
    expect(() => parsePolicy(yaml)).toThrow(PolicyError);
    expect(() => parsePolicy(yaml)).toThrow(message);
  });
});
