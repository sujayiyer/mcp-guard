# MCPGuard

**A security gateway for MCP (Model Context Protocol) AI agents.** One front door for many MCP servers, with policy enforcement, human-in-the-loop approvals, rate limiting, tool-poisoning and rug-pull detection, output guarding, and full audit logging, plus a live dashboard.

**Live:** https://mcp-guard-sujayiyers-projects.vercel.app (Vercel team sign-in required)

---

## Why

Agents that call tools can leak data, run risky actions, or be hijacked through poisoned tool descriptions and injected tool output. MCPGuard sits between the agent and the tools and decides every call.

## Features

| | |
|---|---|
| **Policy engine** | YAML rules, first match wins, default deny, glob matching on tool, client and arguments |
| **Human approval** | Risky calls pause, a human approves or denies in the inbox, and the call runs exactly once |
| **Rate limits** | Sliding window per client and tool |
| **Tool scanner** | Hashes each tool's name, description and schema; heuristics give a risk score; optional Gemini judge |
| **Rug-pull guard** | A tool whose definition changes after approval is quarantined until re-approved |
| **Output guard** | Redacts emails, phone numbers and IBANs; flags prompt-injection text |
| **Audit log** | Every call stored with its decision and a step-by-step trace |
| **Dashboard** | Live KPIs, topology, approval inbox, call traces, policy editor, server scans, API keys |

## How a call flows

```
agent → MCPGuard: auth → scan → policy → rate limit → approval? → proxy → output guard → log
```

A call that needs approval returns `approval_required` immediately. The agent then calls `mcpguard.check_approval`, which runs the call only after a human approves it.

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
```

No API keys needed. Without Upstash variables the app uses an in-memory store, which resets on restart.

## Connect an agent

The gateway speaks Streamable HTTP at `/api/mcp`. Every request needs `Authorization: Bearer <key>`. In local dev, `mcpguard_dev_local_key` is seeded automatically.

```bash
claude mcp add --transport http mcpguard http://localhost:3000/api/mcp \
  --header "Authorization: Bearer mcpguard_dev_local_key"
```

Tools are namespaced by server: `notes.*`, `ops.*` (simulated), `weather.get_forecast`, and the gateway's own `mcpguard.check_approval`.

## Policy example

```yaml
rules:
  - id: email-outside-example
    match: { tool: "ops.send_email", args: { to: "!*@example.com" } }
    then: deny
  - id: ops-need-approval
    match: { tool: "ops.*" }
    then: require_approval
  - id: allow-everything-else
    match: { tool: "*" }
    then: allow
```

Edit and dry-run policies on the **Policies** page. Invalid YAML is never saved.

## Dashboard

| Page | What it shows |
|---|---|
| Overview | Live KPIs, calls per minute by decision, event stream |
| Topology | Clients → gateway → servers → tools; calls pulse green, amber or red |
| Approvals | Inbox with `J`/`K` to move, `A` to approve, `D` to deny |
| Policies | YAML editor with a dry-run panel |
| Servers | Risk scores, quarantined tools and description diffs |
| Playground | Scripted and Gemini-driven agents running through the gateway |

Visitors get a read-only view. Unlock with the admin token to act. Press `⌘K` for the command palette.

## Security evals

```bash
npm run evals      # writes evals/results.json
```

| Suite | Cases | Result |
|---|---|---|
| Attacks (poisoned tools, injected output, PII, policy violations) | 30 | 30 blocked |
| Benign traffic | 21 | 21 allowed |

These run offline with the heuristics and the default policy. The cases were written alongside the rules, so they show the rules work as designed, not how they hold up against unseen attacks.

## Configuration

Copy `.env.example` to `.env.local` and fill in your own values.

| Variable | Needed for |
|---|---|
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Persistent storage (production) |
| `ADMIN_TOKEN` | Admin actions (approve, policies, keys) |
| `MCPGUARD_INTERNAL_SECRET` | Gateway to demo-server auth |
| `CRON_SECRET` | Daily scan at `/api/cron/scan` |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Optional: Gemini judge and playground agent |

Placeholder values from `.env.example` count as unset.

## Deploy

1. Create a free Upstash Redis database.
2. Import the repo into Vercel (Hobby plan is enough).
3. Set the variables above with your own values.
4. Deploy. Pushes to `main` redeploy automatically.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Local dev server |
| `npm run build` | Production build |
| `npm test` | Unit tests |
| `npm run evals` | Security eval suite |
| `npm run smoke` | End-to-end check (needs the dev server) |
| `npm run smoke:m2` | Approval, deny, rate-limit and dry-run check |
| `npm run smoke:m4` | Evil Twin, rug-pull and output-guard check |
| `node scripts/demo-agent.mjs` | Agent that waits on your approval |

## Stack

Next.js (App Router) · TypeScript · Tailwind CSS · MCP SDK · Upstash Redis · Vercel · Zod · Vitest · React Flow · Recharts · Monaco
