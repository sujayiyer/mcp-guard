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

Tools are namespaced by server: `notes.list_notes`, `notes.read_note`,
`notes.create_note`, `notes.delete_note`, `weather.get_forecast`.
Recent calls: `GET /api/events`.

With the dev server running, `npm run smoke` checks the whole M1 flow
(401 without a key, list tools, call `weather.get_forecast`, event logged).

## Scripts

- `npm run dev` — local dev server
- `npm run build` — production build
- `npm run lint` / `npm run typecheck` / `npm test`
- `npm run smoke` — end-to-end check against a running dev server
