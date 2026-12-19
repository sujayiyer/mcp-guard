// Demo downstream server 1: Notes.
import { createMcpHandler } from "mcp-handler";
import { withInternalAuth } from "@/lib/gateway/internal";
import { registerNotesTools } from "@/lib/demo/notes";

const mcp = createMcpHandler(registerNotesTools, {
  serverInfo: { name: "mcpguard-demo-notes", version: "0.1.0" },
});

const handler = withInternalAuth(mcp);

export { handler as GET, handler as POST, handler as DELETE };
