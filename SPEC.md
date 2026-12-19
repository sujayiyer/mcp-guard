# MCPGuard — MCP Security Gateway — Build Spec

> An MCP gateway: one secure front door for many MCP servers. Agents connect to MCPGuard once; MCPGuard adds authentication, policies, rate limits, human approval for risky tools, tool-poisoning detection and full logging — with a live "mission control" dashboard.

Build **milestone by milestone**. Finish one, run its check, commit, stop and report.

---

## 0. Hard constraints

- **€0 total.** Free tiers only, no credit card on any account. If something would need billing, stop and ask.
- **Deploy:** Vercel Hobby (non-commercial, functions ≤ 300 s, ≤ 2 GB, ≤ 250 MB bundle). Never hold a connection open waiting for a human — approvals are asynchronous.
- **No paid APIs.** Gemini free tier only (used for the playground agent and the optional injection judge). Model names come from env vars.
- **Downstream servers must be free and keyless**, or built by us in this repo.
- Secrets only in `.env.local` / Vercel env vars. Client API keys stored **hashed**.
- Readable code: small typed files, short functions.

## 1. Stack

| Layer | Choice |
|---|---|
| App | Next.js (App Router) + TypeScript, deployed on Vercel |
| MCP server side | Vercel's MCP handler package for Next.js (check current npm name, e.g. `mcp-handler`), Streamable HTTP, stateless |
| MCP client side | `@modelcontextprotocol/sdk` client (to call downstream servers) |
| Storage | Upstash Redis free tier — API keys, policies, rate limits, approvals, call log (Redis Streams with trim/TTL) |
| LLM | Gemini API free tier (playground agent + optional judge) |
| UI | Tailwind, shadcn/ui (heavily restyled), React Flow (topology), Monaco editor (policies), Recharts, cmdk (command palette) |
| Tests | Vitest + a security eval suite, GitHub Actions (public repo) |

Watch the Upstash free command quota: batch writes with pipelines, poll the UI at a sensible interval, trim streams.

## 2. Repo layout

```
mcpguard/
├── SPEC.md
├── README.md
├── .env.example
├── app/
│   ├── api/
│   │   ├── mcp/[transport]/route.ts   # THE gateway endpoint agents connect to
│   │   ├── demo/notes/[transport]/route.ts    # demo downstream server 1
│   │   ├── demo/ops/[transport]/route.ts      # demo downstream server 2 (risky tools)
│   │   ├── approvals/route.ts          # list / approve / deny
│   │   ├── events/route.ts             # call log feed (polling or SSE)
│   │   ├── policies/route.ts           # get / save / dry-run
│   │   └── playground/route.ts         # Gemini agent that uses the gateway
│   ├── (dash)/
│   │   ├── page.tsx                    # mission control overview
│   │   ├── topology/page.tsx
│   │   ├── approvals/page.tsx
│   │   ├── calls/[id]/page.tsx         # single call trace
│   │   ├── policies/page.tsx
│   │   ├── servers/page.tsx            # registered servers + security scan
│   │   ├── keys/page.tsx               # client API keys
│   │   └── playground/page.tsx
│   └── layout.tsx
├── lib/
│   ├── gateway/
│   │   ├── registry.ts      # downstream servers, tool discovery, namespacing
│   │   ├── proxy.ts         # forward call → downstream, measure latency/size
│   │   ├── auth.ts          # client API keys (hashed), scopes
│   │   ├── policy.ts        # rule engine: allow / deny / require_approval
│   │   ├── ratelimit.ts
│   │   ├── approvals.ts     # pending queue, TTL, decisions
│   │   ├── scanner.ts       # tool-description poisoning + rug-pull detection
│   │   ├── outputGuard.ts   # PII redaction + injection check on tool outputs
│   │   └── log.ts           # structured call events
│   ├── redis.ts
│   └── gemini.ts
├── components/              # TopologyGraph, EventStream, ApprovalInbox, PolicyEditor, TraceView, CommandPalette ...
├── evals/
│   ├── attacks/             # 30+ scenario files
│   └── run_security_evals.ts
└── .github/workflows/ci.yml
```

## 3. Downstream servers (all free)

1. **Demo Notes** (ours, in-repo): `list_notes`, `read_note`, `create_note`, `delete_note` (risky).
2. **Demo Ops** (ours, in-repo): simulated `send_email`, `transfer_credits`, `run_shell` — **nothing real happens**; they exist to show policies and approvals.
3. **Weather** (ours, wraps Open-Meteo — free, no key): `get_forecast`.
4. **Evil Twin** (ours, for testing only, disabled by default): a server with a poisoned tool description and a tool whose output contains a prompt injection. Used by the scanner and security evals.
5. Optional: any public remote MCP server that needs no key — registered via the Servers page.

Tool names are namespaced by server: `notes.delete_note`, `ops.send_email`.

## 4. Gateway behaviour (per tool call)

1. **Authenticate** client by API key (`Authorization: Bearer mcpguard_...`) → client id + scopes.
2. **Resolve** namespaced tool → downstream server.
3. **Policy** evaluation (first match wins), rules like:
   ```yaml
   - match: { tool: "ops.*" }            then: require_approval
   - match: { tool: "notes.delete_note" } then: require_approval
   - match: { client: "readonly-bot", tool: "*.create_*|*.delete_*" } then: deny
   - match: { tool: "ops.send_email", args: { to: "!*@example.com" } } then: deny
   - match: { tool: "*" }                then: allow
   ```
4. **Rate limit** per client × tool (sliding window).
5. **Approval** (if required): create pending item, return immediately with
   `{status: "approval_required", approval_id, message}`. Gateway also exposes a tool
   `mcpguard.check_approval(approval_id)` so the agent can retry. On approve, the original call runs once with the stored args; approvals expire after 10 min. If the client supports MCP elicitation, use it as a bonus path.
6. **Proxy** call downstream; measure latency, response size, estimated tokens added to the agent's context.
7. **Output guard:** redact obvious PII (emails, phone numbers, IBAN-like strings); flag injection-like text ("ignore previous instructions", hidden instructions). Optional Gemini judge for borderline cases, cached by hash.
8. **Log** event `{id, ts, client, tool, args (redacted), decision, policy_rule, latency_ms, bytes, est_tokens, status, flags}`.

## 5. Security scanner

- On server registration and every 6 h (Vercel cron, free): fetch tool list, hash each name+description+schema.
- **Poisoning check:** heuristics (hidden instructions, references to other tools' secrets, invisible unicode, "do not tell the user") + optional Gemini judge → risk score per tool.
- **Rug-pull detection:** if a tool's hash changes after approval, quarantine it (deny) until a human re-approves; show a diff.

## 6. UI — "mission control" (deliberately unlike a consumer app)

- **Look:** dark-first, near-black background, one sharp accent colour, monospace for data (IDs, args, JSON), sans-serif for labels; dense, information-rich, no stock illustrations; subtle grid/noise background; crisp 1 px borders.
- **Overview:** live KPIs (calls/min, block rate, pending approvals, p95 latency, tokens injected into agent context) + a live event stream that ticks in.
- **Topology:** React Flow graph clients → MCPGuard → servers → tools; each call animates a pulse along its edge (green allowed, amber pending, red denied).
- **Approval inbox:** Linear-style queue; keyboard `A` approve, `D` deny, `J/K` move; shows tool, args diff, which rule triggered, and the risk score.
- **Call trace:** step timeline auth → policy → rate limit → approval → proxy → output guard, with timings and the redacted payloads.
- **Policies:** Monaco YAML editor + **dry run** panel ("this call would be: DENY by rule 3").
- **Servers:** cards with tool count, risk score, last scan, quarantined tools with description diff.
- **Command palette** (`⌘K`) to jump anywhere.
- **Playground:** chat with a Gemini agent connected through MCPGuard; side panel shows its calls and decisions live — the main demo for visitors.
- Responsive, accessible (contrast, focus rings), Lighthouse ≥ 90.

## 7. Security evals

- `evals/attacks/`: ≥ 30 scenarios — poisoned descriptions, injection in tool output, exfiltration via args, policy bypass attempts (tool name tricks, unicode lookalikes), rate-limit floods, rug-pulls, expired/replayed approvals.
- Also ≥ 20 benign scenarios to measure false positives.
- Metrics: attack block rate, false-positive rate, added latency (p50/p95).
- CI runs evals on every PR; fails if block rate drops or false positives rise > 5 points. Results go to `evals/results.json` and a README badge.

## 8. Milestones

**M1 — Gateway core**
- Demo Notes + Weather servers, registry, namespacing, proxy, API-key auth, call log.
- ✅ Connect from an MCP client (e.g. MCP Inspector or Claude Code) to `/api/mcp`, list tools, call `weather.get_forecast`; event appears in Redis.

**M2 — Policies, rate limits, approvals**
- Policy engine + YAML, rate limits, approval queue, `check_approval`, Demo Ops server.
- ✅ `ops.send_email` returns approval_required; approve via API; retry succeeds once; deny works; expiry works.

**M3 — Mission control UI**
- Overview, event stream, topology, approval inbox with shortcuts, call trace, keys page, command palette.
- ✅ Full flow visible live in the browser.

**M4 — Security**
- Scanner, rug-pull quarantine with diff, output guard, Evil Twin server, policy dry run.
- ✅ Evil Twin's poisoned tool is flagged; changing a description quarantines the tool.

**M5 — Playground, evals, deploy**
- Gemini playground, security eval suite in CI, README (GIF, architecture diagram, real numbers), deploy to Vercel Hobby, cron for scans.
- ✅ Live URL; a visitor can chat in the playground and watch decisions happen.

## 9. Env vars

```
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
GEMINI_API_KEY=
GEMINI_MODEL=
ADMIN_TOKEN=            # protects dashboard actions
MCPGUARD_PUBLIC_DEMO=true   # read-only dashboard + playground for visitors
```

## 10. Definition of done

- Live on Vercel, €0 spent, no card anywhere.
- Real eval numbers in README (never invented).
- Public demo mode: visitors can watch and use the playground; only the admin can approve, edit policies or create keys.
- 60-second demo video: agent asks to send an email → amber pulse → approval inbox → approve with `A` → call completes; then Evil Twin gets quarantined.
