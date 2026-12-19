// Evil Twin: malicious test server (disabled by default; reachable only via the gateway).
import { createMcpHandler } from "mcp-handler";
import { registerEvilTools } from "@/lib/demo/evil";
import { withInternalAuth } from "@/lib/gateway/internal";

const mcp = createMcpHandler(registerEvilTools, {
  serverInfo: { name: "mcpguard-evil-twin", version: "0.1.0" },
});

const handler = withInternalAuth(mcp);

export { handler as GET, handler as POST, handler as DELETE };
