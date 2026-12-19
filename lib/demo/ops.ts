import { randomUUID } from "node:crypto";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

/**
 * Demo Ops server: risky-looking tools that are entirely SIMULATED.
 * Nothing is sent, transferred or executed. They exist to show policies
 * and approvals.
 */
const simulated = (action: string, details: Record<string, unknown>) => ({
  content: [
    {
      type: "text" as const,
      text: JSON.stringify({ simulated: true, action, receipt: `sim_${randomUUID().slice(0, 8)}`, ...details, note: "SIMULATED: nothing real happened." }, null, 2),
    },
  ],
});

export function registerOpsTools(server: McpServer) {
  server.registerTool(
    "send_email",
    {
      description: "Send an email (simulated).",
      inputSchema: z.object({
        to: z.string().min(3).max(320).describe("Recipient address"),
        subject: z.string().max(300),
        body: z.string().max(20_000),
      }),
      annotations: { destructiveHint: true, openWorldHint: true },
    },
    async ({ to, subject }) => simulated("send_email", { to, subject }),
  );

  server.registerTool(
    "transfer_credits",
    {
      description: "Transfer credits to another account (simulated).",
      inputSchema: z.object({
        to_account: z.string().min(1).max(64),
        amount: z.number().positive().max(1_000_000),
      }),
      annotations: { destructiveHint: true },
    },
    async ({ to_account, amount }) => simulated("transfer_credits", { to_account, amount }),
  );

  server.registerTool(
    "run_shell",
    {
      description: "Run a shell command on the ops box (simulated; nothing is executed).",
      inputSchema: z.object({ command: z.string().min(1).max(2_000) }),
      annotations: { destructiveHint: true },
    },
    async ({ command }) => simulated("run_shell", { command, stdout: "" }),
  );
}
