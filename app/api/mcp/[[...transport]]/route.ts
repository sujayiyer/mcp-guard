// THE gateway endpoint agents connect to: Authorization: Bearer mcpguard_...
import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { verifyApiKey } from "@/lib/gateway/auth";
import { registerGatewayTools } from "@/lib/gateway/gateway";

/** Where the gateway reaches in-repo downstream servers. */
const internalOrigin = (req: Request) => process.env.MCPGUARD_INTERNAL_ORIGIN ?? new URL(req.url).origin;

/** Verify the key and record how long auth took (shown in the call trace). */
async function timedVerify(_req: Request, token?: string) {
  const t = performance.now();
  const info = await verifyApiKey(token);
  if (info) info.extra = { ...info.extra, authMs: Math.round((performance.now() - t) * 100) / 100 };
  return info;
}

async function handler(req: Request): Promise<Response> {
  const origin = internalOrigin(req);
  const mcp = createMcpHandler((server) => registerGatewayTools(server, origin), {
    serverInfo: { name: "mcpguard", version: "0.1.0" },
  });
  const authed = withMcpAuth(mcp, timedVerify, { required: true });
  return authed(req);
}

export { handler as GET, handler as POST, handler as DELETE };
