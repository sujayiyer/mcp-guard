// Client API keys (admin only): list, create (key shown once), revoke.
import { z } from "zod";
import { requireAdmin } from "@/lib/gateway/admin";
import { createApiKey, listApiKeys, revokeApiKey } from "@/lib/gateway/auth";

export async function GET(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  return Response.json({ keys: await listApiKeys() });
}

const createSchema = z.object({
  clientId: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,47}$/, "lowercase letters, digits, - and _"),
  name: z.string().min(1).max(80),
  scopes: z.array(z.string().max(64)).max(20).default(["*"]),
});

export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = createSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.issues[0]?.message ?? "invalid body" }, { status: 400 });
  const { key, record } = await createApiKey(body.data.clientId, body.data.name, body.data.scopes);
  return Response.json({ key, record }, { status: 201 });
}

export async function DELETE(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return Response.json({ error: "id required" }, { status: 400 });
  return (await revokeApiKey(id)) ? Response.json({ ok: true }) : Response.json({ error: "not found" }, { status: 404 });
}
