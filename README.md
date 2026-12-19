# MCPGuard

An MCP security gateway: one secure front door for many MCP servers. It adds authentication, policies, rate limits, human approval for risky tools, tool-poisoning detection and full logging, with a live "mission control" dashboard.

See [SPEC.md](SPEC.md) for the full build spec.

## Setup

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev
```

## Scripts

- `npm run dev` — local dev server
- `npm run build` — production build
- `npm run lint` / `npm run typecheck` / `npm test`
