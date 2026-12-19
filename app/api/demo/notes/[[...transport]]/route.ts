// Demo downstream server 1: Notes.
import { createMcpHandler } from "mcp-handler";
import { registerNotesTools } from "@/lib/demo/notes";

const handler = createMcpHandler(registerNotesTools, {
  serverInfo: { name: "mcpguard-demo-notes", version: "0.1.0" },
});

export { handler as GET, handler as POST, handler as DELETE };
