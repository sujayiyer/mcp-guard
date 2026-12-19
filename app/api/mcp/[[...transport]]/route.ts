// THE gateway endpoint agents connect to: Authorization: Bearer mcpguard_...
import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { verifyApiKey } from "@/lib/gateway/auth";
import { registerGatewayTools } from "@/lib/gateway/gateway";

/** Where the gateway reaches in-repo downstream servers. */
const internalOrigin = (req: Request) => process.env.MCPGUARD_INTERNAL_ORIGIN ?? new URL(req.url).origin;

async function handler(req: Request): Promise<Response> {
  const origin = internalOrigin(req);
  const mcp = createMcpHandler((server) => registerGatewayTools(server, origin), {
    serverInfo: { name: "mcpguard", version: "0.1.0" },
  });
  const authed = withMcpAuth(mcp, (_req, token) => verifyApiKey(token), { required: true });
  return authed(req);
}

export { handler as GET, handler as POST, handler as DELETE };
