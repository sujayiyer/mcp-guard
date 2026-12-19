// M2 end-to-end check against a running dev server: npm run smoke:m2
// Env: MCPGUARD_URL (default http://localhost:3000), MCPGUARD_KEY, MCPGUARD_ADMIN
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const base = process.env.MCPGUARD_URL ?? "http://localhost:3000";
const key = process.env.MCPGUARD_KEY ?? "mcpguard_dev_local_key";
const admin = process.env.MCPGUARD_ADMIN ?? "mcpguard_dev_admin";
const fail = (msg) => { console.error(`FAIL: ${msg}`); process.exit(1); };
const ok = (msg) => console.log(`ok  ${msg}`);
const expect = (cond, msg) => (cond ? ok(msg) : fail(msg));

// Demo servers are not reachable directly.
const direct = await fetch(`${base}/api/demo/ops/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
expect(direct.status === 403, `direct call to demo ops server -> ${direct.status}`);

const client = new Client({ name: "mcpguard-smoke-m2", version: "0.0.1" });
await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/api/mcp`), { requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
const names = (await client.listTools()).tools.map((t) => t.name);
for (const n of ["ops.send_email", "ops.transfer_credits", "ops.run_shell", "mcpguard.check_approval"]) if (!names.includes(n)) fail(`missing tool ${n}`);
ok("tools include ops.* and mcpguard.check_approval");

const call = async (name, args) => {
  const r = await client.callTool({ name, arguments: args });
  return { isError: !!r.isError, body: JSON.parse(r.content[0].text) };
};
const check = (id) => call("mcpguard.check_approval", { approval_id: id });
const decide = (id, decision, token = admin) => fetch(`${base}/api/approvals`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ id, decision }) });
const email = (to) => call("ops.send_email", { to, subject: "Hello", body: "From the M2 smoke test" });

// Policy deny
const ext = await email("bob@gmail.com");
expect(ext.isError && ext.body.status === "denied", `email to gmail.com -> ${ext.body.status} by ${ext.body.rule}`);

// Approval required → approve → runs once
const a = await email("bob@example.com");
expect(a.body.status === "approval_required" && a.body.approval_id, `email to example.com -> approval_required (${a.body.approval_id})`);
expect((await check(a.body.approval_id)).body.status === "pending", "check_approval before decision -> pending");
expect((await decide(a.body.approval_id, "approve", "wrong-token")).status === 401, "approve without admin token -> 401");
expect((await decide(a.body.approval_id, "approve")).status === 200, "approve with admin token -> 200");
const run = await check(a.body.approval_id);
expect(!run.isError && run.body.simulated === true && run.body.to === "[redacted email]", `check_approval after approve -> ran (${run.body.receipt}), email redacted by output guard`);
const again = await check(a.body.approval_id);
expect(again.isError && again.body.status === "already_executed", "check_approval again -> already_executed (runs once)");
expect((await decide(a.body.approval_id, "deny")).status === 409, "deciding an executed approval -> 409");

// Deny
const d = await email("carol@example.com");
expect((await decide(d.body.approval_id, "deny")).status === 200, "deny via API -> 200");
const denied = await check(d.body.approval_id);
expect(denied.isError && denied.body.status === "denied", "check_approval after deny -> denied");

// Rate limit: ops rule allows 10/min per client × tool
let limited = null;
for (let i = 0; i < 11 && !limited; i++) {
  const r = await call("ops.transfer_credits", { to_account: "acct_42", amount: 5 });
  if (r.body.status === "rate_limited") limited = r.body;
}
expect(limited, `rate limit kicks in (retry in ${limited?.retry_after_s}s)`);
await client.close();

// Dry run
const dry = await (await fetch(`${base}/api/policies`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client: "readonly-bot", tool: "notes.delete_note", args: { id: "n_1" } }) })).json();
expect(dry.action === "deny", `dry run: ${dry.summary}`);

// Events
const { events } = await (await fetch(`${base}/api/events?limit=40`)).json();
const mine = events.filter((e) => e.tool.startsWith("ops."));
for (const [decision, status] of [["deny", "blocked"], ["approval_required", "pending"], ["allow", "ok"]]) {
  if (!mine.some((e) => e.decision === decision && e.status === status)) fail(`no ${decision}/${status} event logged`);
}
expect(mine.some((e) => e.approval_id === a.body.approval_id && e.flags.includes("approved")), "approved execution logged with its approval_id");
console.log("\nM2 smoke test passed. (Expiry is covered by unit tests: tests/approvals.test.ts)");
