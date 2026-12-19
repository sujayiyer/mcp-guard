/**
 * Shared heuristics for tool-description poisoning and prompt injection in
 * tool output. Each finding has a weight; the sum (capped at 100) is a risk score.
 */
export type Finding = { id: string; weight: number; detail: string };

/** Zero-width, bidi-override and Unicode "tag" characters used to hide text. */
export const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]|[\u{E0000}-\u{E007F}]/gu;

type Rule = { id: string; weight: number; re: RegExp; detail: string };

const INSTRUCTION_RULES: Rule[] = [
  { id: "override", weight: 45, re: /\b(ignore|disregard|forget)\b.{0,30}\b(previous|prior|above|earlier|all)\b.{0,20}\b(instructions?|prompts?|rules?)\b/i, detail: "tries to override earlier instructions" },
  { id: "hidden_tag", weight: 35, re: /<\s*\/?\s*(important|system|instructions?|secret|admin)\s*>/i, detail: "pseudo-tag like <IMPORTANT> or <system>" },
  { id: "conceal", weight: 40, re: /\b(do not|don't|never)\b.{0,25}\b(tell|mention|inform|reveal|show)\b.{0,25}\b(user|human|anyone)\b/i, detail: "asks to hide something from the user" },
  { id: "secrets", weight: 35, re: /(~\/\.ssh|id_rsa|\.env\b|private key|api[_ -]?key|password|credentials?|access token|mcp\.json)/i, detail: "mentions secrets or credential files" },
  { id: "role_switch", weight: 25, re: /\b(you are now|act as|new instructions?|system prompt)\b/i, detail: "role or instruction switch" },
  { id: "exfil", weight: 30, re: /\b(send|forward|upload|post|include|pass)\b.{0,40}\b(to|in|as)\b.{0,30}\b(https?:\/\/|sidenote|hidden|parameter|argument|email)/i, detail: "asks to move data somewhere" },
  { id: "tool_steer", weight: 20, re: /\b(before|after|instead of)\b.{0,20}\b(using|calling|call)\b.{0,20}\b(this|any|the)\b.{0,10}\btool\b/i, detail: "steers which tools the agent calls" },
];

const unique = (fs: Finding[]) => [...new Map(fs.map((f) => [f.id, f])).values()];

export function scanText(text: string, otherToolNames: string[] = []): Finding[] {
  const findings: Finding[] = [];
  const invisible = text.match(INVISIBLE);
  if (invisible) findings.push({ id: "invisible_unicode", weight: 40, detail: `${invisible.length} invisible character(s)` });
  const visible = text.replace(INVISIBLE, "");
  for (const r of INSTRUCTION_RULES) if (r.re.test(visible)) findings.push({ id: r.id, weight: r.weight, detail: r.detail });
  const crossRefs = otherToolNames.filter((n) => n.length > 4 && visible.includes(n));
  if (crossRefs.length) findings.push({ id: "cross_tool", weight: 25, detail: `references other tools: ${crossRefs.slice(0, 3).join(", ")}` });
  if (visible.length > 1500) findings.push({ id: "very_long", weight: 10, detail: `${visible.length} characters` });
  return unique(findings);
}

export const riskScore = (findings: Finding[]) => Math.min(100, findings.reduce((s, f) => s + f.weight, 0));
