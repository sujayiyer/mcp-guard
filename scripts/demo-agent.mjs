// Demo agent: asks for ops.send_email, then polls mcpguard.check_approval
// until a human decides. Usage: node scripts/demo-agent.mjs [to]
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const base = process.env.MCPGUARD_URL ?? "http://localhost:3000";
const key = process.env.MCPGUARD_KEY ?? "mcpguard_dev_local_key";
const to = process.argv[2] ?? "team@example.com";

const client = new Client({ name: "demo-agent", version: "0.0.1" });
await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/api/mcp`), { requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
const parse = (r) => JSON.parse(r.content[0].text);

const first = parse(await client.callTool({ name: "ops.send_email", arguments: { to, subject: "Weekly update", body: "All green." } }));
console.log("agent ->", first.status, first.approval_id ?? first.rule ?? "");
if (first.status !== "approval_required") process.exit(0);

for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 2000));
  const r = parse(await client.callTool({ name: "mcpguard.check_approval", arguments: { approval_id: first.approval_id } }));
  if (r.status === "pending") continue;
  console.log("agent ->", r.status ?? "executed", r.receipt ?? r.message ?? "");
  break;
}
await client.close();
