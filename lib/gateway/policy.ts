import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { getStore } from "../store";
import { DEFAULT_POLICY_YAML } from "./defaultPolicy";

/** Rule engine: allow / deny / require_approval. First match wins; default deny. */
const rateLimitSchema = z.object({
  limit: z.number().int().min(1).max(10_000),
  window_seconds: z.number().int().min(1).max(86_400),
});

const ruleSchema = z.object({
  id: z.string().min(1).max(64).optional(),
  match: z.object({
    tool: z.string().min(1).default("*"),
    client: z.string().min(1).optional(),
    args: z.record(z.string(), z.string()).optional(),
  }),
  then: z.enum(["allow", "deny", "require_approval"]),
  rate_limit: rateLimitSchema.optional(),
});

const policySchema = z.object({
  default_rate_limit: rateLimitSchema.default({ limit: 60, window_seconds: 60 }),
  rules: z.array(ruleSchema).max(500),
});

export type Policy = z.infer<typeof policySchema>;
export type PolicyRule = z.infer<typeof ruleSchema>;
export type RateLimitConfig = z.infer<typeof rateLimitSchema>;
export type Action = PolicyRule["then"];

export type CallFacts = { client: string; tool: string; args: Record<string, unknown> };

export type Verdict = {
  action: Action;
  /** "rule 3 (id)" or "default deny" */
  rule: string;
  ruleIndex: number | null;
  rateLimit: RateLimitConfig;
};

export class PolicyError extends Error {}

/** Parse and validate policy YAML. Throws PolicyError with a readable message. */
export function parsePolicy(yamlText: string): Policy {
  let raw: unknown;
  try {
    raw = parseYaml(yamlText);
  } catch (err) {
    throw new PolicyError(`YAML error: ${(err as Error).message}`);
  }
  const result = policySchema.safeParse(raw);
  if (!result.success) {
    throw new PolicyError(result.error.issues.map((i) => `${i.path.join(".") || "policy"}: ${i.message}`).join("; "));
  }
  return result.data;
}

// --- matching ---------------------------------------------------------------

/** Normalise lookalikes (full-width letters, compatibility forms) and case. */
const normalise = (s: string) => s.normalize("NFKC").toLowerCase();

const globCache = new Map<string, RegExp>();
function globToRegExp(glob: string): RegExp {
  let re = globCache.get(glob);
  if (!re) {
    const alternatives = glob.split("|").map((alt) =>
      alt.split("*").map((part) => part.replace(/[.+?^${}()[\]\\]/g, "\\$&")).join(".*"),
    );
    re = new RegExp(`^(?:${alternatives.join("|")})$`, "s");
    globCache.set(glob, re);
  }
  return re;
}

export const globMatch = (glob: string, value: string) => globToRegExp(normalise(glob)).test(normalise(value));

const argStrings = (value: unknown): string[] => {
  if (value === undefined || value === null) return [""];
  if (Array.isArray(value)) return value.length ? value.flatMap(argStrings) : [""];
  return [typeof value === "string" ? value : JSON.stringify(value)];
};

/**
 * One arg condition. Positive: any value matches. Negated ("!glob"): any value
 * fails to match. "Any" in both directions is the cautious choice: one bad
 * recipient in a list is enough to trigger a deny rule.
 */
function argMatches(pattern: string, value: unknown): boolean {
  const values = argStrings(value);
  return pattern.startsWith("!")
    ? values.some((v) => !globMatch(pattern.slice(1), v))
    : values.some((v) => globMatch(pattern, v));
}

export function ruleMatches(rule: PolicyRule, facts: CallFacts): boolean {
  const { tool, client, args } = rule.match;
  if (!globMatch(tool, facts.tool)) return false;
  if (client && !globMatch(client, facts.client)) return false;
  return Object.entries(args ?? {}).every(([name, pattern]) => argMatches(pattern, facts.args[name]));
}

const ruleLabel = (rule: PolicyRule, i: number) => `rule ${i + 1}${rule.id ? ` (${rule.id})` : ""}`;

export function evaluate(policy: Policy, facts: CallFacts): Verdict {
  const i = policy.rules.findIndex((r) => ruleMatches(r, facts));
  if (i === -1) return { action: "deny", rule: "default deny", ruleIndex: null, rateLimit: policy.default_rate_limit };
  const rule = policy.rules[i];
  return { action: rule.then, rule: ruleLabel(rule, i), ruleIndex: i, rateLimit: rule.rate_limit ?? policy.default_rate_limit };
}

// --- storage ----------------------------------------------------------------

const POLICY_KEY = "mcpguard:policy";

export async function getPolicyYaml(): Promise<string> {
  return (await getStore().get<string>(POLICY_KEY)) ?? DEFAULT_POLICY_YAML;
}

/** Validates before saving; an invalid policy is never stored. */
export async function savePolicyYaml(yamlText: string): Promise<Policy> {
  const policy = parsePolicy(yamlText);
  await getStore().set(POLICY_KEY, yamlText);
  return policy;
}

export async function getPolicy(): Promise<Policy> {
  return parsePolicy(await getPolicyYaml());
}
