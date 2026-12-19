import { env } from "@/lib/env";
import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Shared secret between the gateway and the in-repo demo servers, so agents
 * cannot call `/api/demo/*` directly and skip policies and approvals.
 * Sent ONLY to servers marked `internal` in the registry.
 */
export const INTERNAL_HEADER = "x-mcpguard-internal";
const DEV_SECRET = "mcpguard-dev-internal-secret";

/** The secret, or null in production when MCPGUARD_INTERNAL_SECRET is unset. */
export function internalSecret(): string | null {
  const secret = env("MCPGUARD_INTERNAL_SECRET");
  if (secret) return secret;
  return process.env.NODE_ENV === "production" ? null : DEV_SECRET;
}

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Constant-time comparison of two strings of any length. */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

export function isInternalRequest(req: Request): boolean {
  const secret = internalSecret();
  const sent = req.headers.get(INTERNAL_HEADER);
  return !!secret && !!sent && safeEqual(sent, secret);
}

/** Wrap a demo server handler so only the gateway can reach it. */
export function withInternalAuth(handler: (req: Request) => Promise<Response>) {
  return async (req: Request) =>
    isInternalRequest(req)
      ? handler(req)
      : Response.json({ error: "Demo servers are only reachable through the MCPGuard gateway at /api/mcp." }, { status: 403 });
}
