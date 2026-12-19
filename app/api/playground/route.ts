// Playground: GET scenarios + whether Gemini is on. POST runs a scenario or a free prompt (Gemini).
import { z } from "zod";
import { geminiEnabled } from "@/lib/gemini";
import { runGemini, runScenario, SCENARIOS } from "@/lib/playground";

export async function GET() {
  return Response.json({ gemini: geminiEnabled(), scenarios: Object.entries(SCENARIOS).map(([id, s]) => ({ id, label: s.label, prompt: s.prompt })) });
}

const body = z.union([z.object({ scenario: z.string() }), z.object({ prompt: z.string().min(1).max(2000) })]);

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "send {scenario} or {prompt}" }, { status: 400 });
  const origin = process.env.MCPGUARD_INTERNAL_ORIGIN ?? new URL(req.url).origin;
  try {
    const d = parsed.data;
    return Response.json("scenario" in d ? await runScenario(d.scenario, origin) : await runGemini(d.prompt, origin));
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
}
