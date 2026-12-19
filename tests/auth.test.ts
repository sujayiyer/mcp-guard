import { describe, expect, it } from "vitest";
import { createApiKey, DEV_API_KEY, generateKey, hashKey, verifyApiKey } from "@/lib/gateway/auth";
import { getStore } from "@/lib/store";

describe("api keys", () => {
  it("generates prefixed high-entropy keys", () => {
    const k = generateKey();
    expect(k).toMatch(/^mcpguard_[A-Za-z0-9_-]{43}$/);
    expect(generateKey()).not.toBe(k);
  });

  it("stores only the hash", async () => {
    const { key } = await createApiKey("bot-1", "Test bot", ["tools:call"]);
    const all = await getStore().hgetall("mcpguard:apikeys");
    expect(Object.keys(all)).toContain(hashKey(key));
    expect(JSON.stringify(all)).not.toContain(key);
  });

  it("verifies a created key", async () => {
    const { key } = await createApiKey("bot-2", "Test bot");
    expect(await verifyApiKey(key)).toMatchObject({ clientId: "bot-2", scopes: ["*"] });
  });

  it("rejects unknown, missing and malformed tokens", async () => {
    expect(await verifyApiKey(generateKey())).toBeUndefined();
    expect(await verifyApiKey(undefined)).toBeUndefined();
    expect(await verifyApiKey("not-a-key")).toBeUndefined();
  });

  it("accepts the dev key outside production", async () => {
    expect(await verifyApiKey(DEV_API_KEY)).toMatchObject({ clientId: "dev-client" });
  });
});
