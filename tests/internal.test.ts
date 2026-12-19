import { describe, expect, it } from "vitest";
import { INTERNAL_HEADER, internalSecret, withInternalAuth } from "@/lib/gateway/internal";
import { toNamespaced } from "@/lib/gateway/registry";

const ok = withInternalAuth(async () => new Response("ok"));
const req = (headers: Record<string, string> = {}) => new Request("http://x/api/demo/ops/mcp", { method: "POST", headers });

describe("internal secret", () => {
  it("blocks direct calls to demo servers", async () => {
    expect((await ok(req())).status).toBe(403);
    expect((await ok(req({ [INTERNAL_HEADER]: "guess" }))).status).toBe(403);
  });
  it("lets the gateway through", async () => {
    expect((await ok(req({ [INTERNAL_HEADER]: internalSecret()! }))).status).toBe(200);
  });
  it("reserves the gateway namespace", () => {
    expect(() => toNamespaced("mcpguard", "x")).toThrow(/reserved/);
  });
});
