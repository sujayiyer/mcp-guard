// Policies: GET current YAML, PUT save (admin), POST dry-run a call.
import { z } from "zod";
import { requireAdmin } from "@/lib/gateway/admin";
import { evaluate, getPolicy, getPolicyYaml, parsePolicy, PolicyError, savePolicyYaml } from "@/lib/gateway/policy";

export async function GET() {
  return Response.json({ yaml: await getPolicyYaml() });
}

export async function PUT(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = z.object({ yaml: z.string().max(100_000) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Body must be { yaml: string }" }, { status: 400 });
  try {
    const policy = await savePolicyYaml(body.data.yaml);
    return Response.json({ ok: true, rules: policy.rules.length });
  } catch (err) {
    if (err instanceof PolicyError) return Response.json({ error: err.message }, { status: 422 });
    throw err;
  }
}

const dryRunSchema = z.object({
  client: z.string().min(1).max(128),
  tool: z.string().min(1).max(256),
  args: z.record(z.string(), z.unknown()).default({}),
  /** Optional: test unsaved YAML instead of the saved policy. */
  yaml: z.string().max(100_000).optional(),
});

/** Dry run: "this call would be: DENY by rule 1 (id)". Changes nothing. */
export async function POST(req: Request) {
  const body = dryRunSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Body must be { client, tool, args?, yaml? }" }, { status: 400 });
  const { yaml, ...facts } = body.data;
  try {
    const policy = yaml ? parsePolicy(yaml) : await getPolicy();
    const v = evaluate(policy, facts);
    const label = v.action.toUpperCase().replace("_", " ");
    return Response.json({ ...v, summary: `This call would be: ${label} by ${v.rule}` });
  } catch (err) {
    if (err instanceof PolicyError) return Response.json({ error: err.message }, { status: 422 });
    throw err;
  }
}
