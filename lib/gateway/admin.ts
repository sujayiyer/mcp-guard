import { env } from "@/lib/env";
import { safeEqual } from "./internal";

/**
 * Admin auth for dashboard actions (approve, edit policies, create keys).
 * `Authorization: Bearer <ADMIN_TOKEN>`. Outside production a dev token is
 * accepted when ADMIN_TOKEN is unset; in production, unset = actions disabled.
 */
export const DEV_ADMIN_TOKEN = "mcpguard_dev_admin";

export function adminToken(): string | null {
  return env("ADMIN_TOKEN") || (process.env.NODE_ENV === "production" ? null : DEV_ADMIN_TOKEN);
}

const bearer = (req: Request) => req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();

export function isAdminRequest(req: Request): boolean {
  const expected = adminToken();
  const sent = bearer(req);
  return !!expected && !!sent && safeEqual(sent, expected);
}

/** null if the request is from an admin, otherwise the error response to send. */
export function requireAdmin(req: Request): Response | null {
  const expected = adminToken();
  if (!expected) return Response.json({ error: "Admin actions are disabled: ADMIN_TOKEN is not set." }, { status: 503 });
  const sent = bearer(req);
  if (!sent || !safeEqual(sent, expected)) return Response.json({ error: "Admin token required." }, { status: 401 });
  return null;
}
