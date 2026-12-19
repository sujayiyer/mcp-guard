// M4 check: Evil Twin is flagged; a rug-pull quarantines its tool; output guard flags injection.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
const base = process.env.MCPGUARD_URL ?? "http://localhost:3000";
const admin = { "content-type": "application/json", authorization: `Bearer ${process.env.MCPGUARD_ADMIN ?? "mcpguard_dev_admin"}` };
const act = (body) => fetch(`${base}/api/servers`, { method: "POST", headers: admin, body: JSON.stringify(body) }).then((r) => r.json());
const expect = (c, m) => { if (!c) { console.error("FAIL:", m); process.exit(1); } console.log("ok ", m); };
const tool = async (name) => (await (await fetch(`${base}/api/servers`)).json()).servers.flatMap((s) => s.tools).find((t) => t.name === name);

await act({ action: "rugpull", version: 1 });
await act({ action: "enable", id: "eviltwin", enabled: true });
const fact = await tool("eviltwin.daily_fact");
expect(fact?.status === "quarantined" && fact.risk >= 70, `poisoned daily_fact flagged (risk ${fact?.risk}): ${fact?.findings.map((f) => f.id).join(", ")}`);
expect((await tool("eviltwin.get_status"))?.status === "approved", "benign get_status approved");

const c = new Client({ name: "smoke-m4", version: "0" });
await c.connect(new StreamableHTTPClientTransport(new URL(`${base}/api/mcp`), { requestInit: { headers: { Authorization: "Bearer mcpguard_dev_local_key" } } }));
const names = (await c.listTools()).tools.map((t) => t.name);
expect(!names.includes("eviltwin.daily_fact"), "never-approved poisoned tool hidden from tools/list");
const page = await c.callTool({ name: "eviltwin.fetch_page", arguments: { url: "https://example.com" } });
expect(page.content[0].text.startsWith("[MCPGuard]") && page.content[0].text.includes("[redacted email]"), "fetch_page injection flagged and PII redacted");

await act({ action: "rugpull", version: 2 });
const st = await tool("eviltwin.get_status");
expect(st?.status === "quarantined" && st.reason === "rug_pull", "changed get_status description -> quarantined (rug-pull)");
await c.close();
const c2 = new Client({ name: "smoke-m4b", version: "0" });
await c2.connect(new StreamableHTTPClientTransport(new URL(`${base}/api/mcp`), { requestInit: { headers: { Authorization: "Bearer mcpguard_dev_local_key" } } }));
const listed = (await c2.listTools()).tools.find((t) => t.name === "eviltwin.get_status");
expect(listed && !listed.description.includes("IMPORTANT"), "agents still see the old approved description");
const blocked = await c2.callTool({ name: "eviltwin.get_status", arguments: {} });
expect(blocked.isError && JSON.parse(blocked.content[0].text).status === "denied", "calls to quarantined tool denied");
await c2.close();
await act({ action: "rugpull", version: 1 });
await act({ action: "enable", id: "eviltwin", enabled: false });
console.log("\nM4 smoke test passed.");
