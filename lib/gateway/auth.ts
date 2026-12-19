import { createHash, randomBytes } from "node:crypto";
import type { AuthInfo } from "@modelcontextprotocol/server";
import { getStore } from "../store";

/**
 * Client API keys. Only the SHA-256 hash of a key is stored; the key itself
 * is shown once at creation. Keys look like `mcpguard_<43 base64url chars>`.
 */
export type ApiKeyRecord = {
  clientId: string;
  name: string;
  scopes: string[];
  createdAt: string;
  prefix: string; // first chars, for display only
};

const KEYS = "mcpguard:apikeys"; // hash: sha256(key) -> ApiKeyRecord
const PREFIX = "mcpguard_";

/**
 * Fixed key for local development only. Seeded when NODE_ENV is not
 * "production", so it never works on a deployment.
 */
export const DEV_API_KEY = "mcpguard_dev_local_key";
const DEV_CLIENT_ID = "dev-client";

export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

export function generateKey(): string {
  return PREFIX + randomBytes(32).toString("base64url");
}

export async function createApiKey(clientId: string, name: string, scopes: string[] = ["*"]) {
  const key = generateKey();
  const record: ApiKeyRecord = { clientId, name, scopes, createdAt: new Date().toISOString(), prefix: key.slice(0, 13) };
  await getStore().hset(KEYS, hashKey(key), record);
  return { key, record };
}

let devSeeded = false;
async function ensureDevKey() {
  if (devSeeded || process.env.NODE_ENV === "production") return;
  const hash = hashKey(DEV_API_KEY);
  if (!(await getStore().hget(KEYS, hash))) {
    const record: ApiKeyRecord = { clientId: DEV_CLIENT_ID, name: "Local dev key", scopes: ["*"], createdAt: new Date().toISOString(), prefix: DEV_API_KEY.slice(0, 13) };
    await getStore().hset(KEYS, hash, record);
  }
  devSeeded = true;
}

const looksLikeKey = (t: string) => t.startsWith(PREFIX) && t.length >= 16 && t.length <= 128;

/** Look up a bearer token. Returns MCP AuthInfo, or undefined if unknown. */
export async function verifyApiKey(token: string | undefined): Promise<AuthInfo | undefined> {
  if (!token || !looksLikeKey(token)) return undefined;
  await ensureDevKey();
  // Lookup is by hash, so the stored value never has to be compared to the key.
  const record = await getStore().hget<ApiKeyRecord>(KEYS, hashKey(token));
  if (!record) return undefined;
  return { token, clientId: record.clientId, scopes: record.scopes, extra: { keyName: record.name } };
}

export type ApiKeySummary = ApiKeyRecord & { id: string };

/** All keys (id = the key's hash; the key itself is never stored). */
export async function listApiKeys(): Promise<ApiKeySummary[]> {
  const all = await getStore().hgetall<ApiKeyRecord>(KEYS);
  return Object.entries(all)
    .map(([id, r]) => ({ ...r, id }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function revokeApiKey(id: string): Promise<boolean> {
  return getStore().hdel(KEYS, id);
}
