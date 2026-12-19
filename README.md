# MCPGuard

An MCP security gateway: one secure front door for many MCP servers. It adds authentication, policies, rate limits, human approval for risky tools, tool-poisoning detection and full logging, with a live "mission control" dashboard.

See [SPEC.md](SPEC.md) for the full build spec.

## Setup

```bash
npm install
npm run dev
```

No API keys are needed to run locally. Without Upstash env vars the app uses an
in-memory store (data resets on restart). To persist to Upstash Redis, copy
`.env.example` to `.env.local` and fill in the values.

## Connect an MCP client

The gateway is at `http://localhost:3000/api/mcp` (Streamable HTTP). Every
request needs `Authorization: Bearer <key>`. In local dev (not production) the
key `mcpguard_dev_local_key` is seeded automatically.

Claude Code:

```bash
claude mcp add --transport http mcpguard http://localhost:3000/api/mcp --header "Authorization: Bearer mcpguard_dev_local_key"
```

Tools are namespaced by server: `notes.*`, `ops.*` (simulated: nothing real
happens), `weather.get_forecast`, plus the gateway's own
`mcpguard.check_approval`. The demo servers only answer the gateway.

## Dashboard

`http://localhost:3000`: overview (live KPIs + event stream), topology (each
call pulses green / amber / red), approval inbox (`J`/`K` move, `A` approve,
`D` deny), call trace per event, API keys, and a `⌘K` command palette.
Visitors see a read-only dashboard; "unlock" with the admin token to act.
`node scripts/demo-agent.mjs` asks for an email and waits for your approval.

## Security

- **Scanner:** every tool's name + description + schema is hashed. Heuristics
  (hidden tags, invisible Unicode, secret files, "don't tell the user",
  cross-tool references) give a risk score; ≥ 70 is quarantined on first sight.
  With `GEMINI_API_KEY` + `GEMINI_MODEL`, borderline cases go to a Gemini judge.
- **Rug-pull:** if an approved tool's hash changes, it is quarantined: calls are
  denied and agents keep seeing the old approved description until a human
  approves the new one (Servers page shows the diff).
- **Output guard:** emails, phone numbers and IBAN-like strings are redacted;
  injection-like output gets a warning banner and invisible characters stripped.
- **Evil Twin** (`eviltwin.*`, off by default) exercises all of this:
  `npm run smoke:m4`.
- Re-scan daily via Vercel cron (`/api/cron/scan`, Hobby allows one run per day).

## Policies and approvals

Every call goes: auth → policy → rate limit → approval → proxy → log.
The policy is YAML, first matching rule wins, no match = deny
(default in [lib/gateway/defaultPolicy.ts](lib/gateway/defaultPolicy.ts)).

A call that needs approval returns `{ status: "approval_required", approval_id }`
straight away. A human approves or denies it, then the agent calls
`mcpguard.check_approval` to run it, once. Approvals expire after 10 minutes.

Admin endpoints take `Authorization: Bearer <ADMIN_TOKEN>`
(locally: `mcpguard_dev_admin`):

```bash
curl -X POST localhost:3000/api/approvals -H "authorization: Bearer mcpguard_dev_admin" -H "content-type: application/json" -d '{"id":"apr_...","decision":"approve"}'
```

- `GET /api/approvals?status=pending`, `POST /api/approvals` (admin)
- `GET /api/policies`, `PUT /api/policies` (admin), `POST /api/policies` dry run
- `GET /api/events` recent calls

With the dev server running, `npm run smoke` checks the whole M1 flow
(401 without a key, list tools, call `weather.get_forecast`, event logged), and
`npm run smoke:m2` checks deny, approve-once, deny, rate limit and dry run.

## Scripts

- `npm run dev` — local dev server
- `npm run build` — production build
- `npm run lint` / `npm run typecheck` / `npm test`
- `npm run smoke` — end-to-end check against a running dev server

## Playground

`/playground` runs an agent whose every tool call goes through the gateway as
client `playground`. Preset scenarios (safe weather lookup, email exfiltration,
credit transfer, shell command) work with no API key. With `GEMINI_API_KEY` and
`GEMINI_MODEL` set (Gemini free tier), you can type any prompt and Gemini plans
the calls itself (max 5 steps).

## Security evals

`npm run evals` runs 30 attack cases (poisoned descriptions, injected outputs,
PII, policy violations) and 21 benign ones offline, and writes
`evals/results.json`. They also run in CI with the unit tests.

Latest run (offline heuristics + default policy, no Gemini):

| | total | result |
|---|---|---|
| attacks blocked / flagged | 30 | 30 (100%) |
| benign allowed | 21 | 21 (0% false positives) |

Caveat: the cases were written alongside the heuristics, so this shows the
rules work as designed, not how they hold up against unseen attacks.

## Deploy (your own keys)

The repo ships with placeholders only. To deploy on Vercel Hobby (free):
create a free Upstash Redis database, import the repo in Vercel, and set the
variables from `.env.example` with your own values (`UPSTASH_*`, `ADMIN_TOKEN`,
`MCPGUARD_INTERNAL_SECRET`, `CRON_SECRET`; Gemini is optional). Placeholder
values left as-is are treated as unset.
