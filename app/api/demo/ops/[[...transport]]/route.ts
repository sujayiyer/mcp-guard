// Demo downstream server 2: Ops (simulated risky tools).
import { createMcpHandler } from "mcp-handler";
import { withInternalAuth } from "@/lib/gateway/internal";
import { registerOpsTools } from "@/lib/demo/ops";

const mcp = createMcpHandler(registerOpsTools, {
  serverInfo: { name: "mcpguard-demo-ops", version: "0.1.0" },
});

const handler = withInternalAuth(mcp);

export { handler as GET, handler as POST, handler as DELETE };
