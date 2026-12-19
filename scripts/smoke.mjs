// M1 end-to-end check against a running server:
//   npm run dev   (in another terminal)
//   npm run smoke
// Env: MCPGUARD_URL (default http://localhost:3000), MCPGUARD_KEY (default: local dev key)
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const base = process.env.MCPGUARD_URL ?? "http://localhost:3000";
const key = process.env.MCPGUARD_KEY ?? "mcpguard_dev_local_key";
const fail = (msg) => { console.error(`FAIL: ${msg}`); process.exit(1); };

// 1. No key → 401
const unauth = await fetch(`${base}/api/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
if (unauth.status !== 401) fail(`expected 401 without a key, got ${unauth.status}`);
console.log("ok  no key -> 401");

// 2. Connect with key, list tools
const client = new Client({ name: "mcpguard-smoke", version: "0.0.1" });
await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/api/mcp`), { requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
const { tools } = await client.listTools();
const names = tools.map((t) => t.name).sort();
console.log("ok  tools:", names.join(", "));
for (const n of ["weather.get_forecast", "notes.list_notes", "notes.delete_note"]) if (!names.includes(n)) fail(`missing tool ${n}`);

// 3. Call weather.get_forecast
const res = await client.callTool({ name: "weather.get_forecast", arguments: { location: "Berlin", days: 2 } });
if (res.isError) fail(`get_forecast errored: ${res.content?.[0]?.text}`);
const data = JSON.parse(res.content[0].text);
console.log(`ok  forecast for ${data.place.name}:`, data.days.map((d) => `${d.date} ${d.min_c}..${d.max_c}°C`).join(" | "));
await client.close();

// 4. The call was logged
const { events } = await (await fetch(`${base}/api/events?limit=5`)).json();
const ev = events.find((e) => e.tool === "weather.get_forecast");
if (!ev) fail("no weather.get_forecast event in the call log");
console.log("ok  logged:", JSON.stringify({ id: ev.id, client: ev.client, decision: ev.decision, status: ev.status, latency_ms: ev.latency_ms, bytes: ev.bytes, est_tokens: ev.est_tokens }));
console.log("\nM1 smoke test passed.");
