import { getRedis } from "./redis";

/**
 * Minimal key-value + stream storage used by the gateway.
 * Upstash Redis when configured, otherwise an in-memory store so the app
 * runs locally with no API keys (data is lost on restart).
 */
export interface Store {
  readonly kind: "redis" | "memory";
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlSeconds?: number): Promise<void>;
  /** Set only if the key does not exist. True if this call set it (atomic). */
  setNX(key: string, value: unknown, ttlSeconds: number): Promise<boolean>;
  hget<T>(key: string, field: string): Promise<T | null>;
  hset(key: string, field: string, value: unknown): Promise<void>;
  hgetall<T>(key: string): Promise<Record<string, T>>;
  hdel(key: string, field: string): Promise<boolean>;
  /** Append to a capped stream (Redis Streams, trimmed to ~maxLen). */
  xadd(key: string, value: unknown, maxLen: number): Promise<void>;
  /** Newest-first entries of a stream. */
  xrevrange<T>(key: string, count: number): Promise<T[]>;
}

const clone = <T>(v: T): T => structuredClone(v);

export class MemoryStore implements Store {
  readonly kind = "memory" as const;
  private kv = new Map<string, { value: unknown; expiresAt: number | null }>();
  private hashes = new Map<string, Map<string, unknown>>();
  private streams = new Map<string, unknown[]>();

  private live(key: string) {
    const e = this.kv.get(key);
    if (e && e.expiresAt !== null && e.expiresAt <= Date.now()) this.kv.delete(key);
    return this.kv.get(key);
  }
  async get<T>(key: string) {
    const e = this.live(key);
    return e ? clone(e.value as T) : null;
  }
  async set(key: string, value: unknown, ttlSeconds?: number) {
    this.kv.set(key, { value: clone(value), expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : null });
  }
  async setNX(key: string, value: unknown, ttlSeconds: number) {
    if (this.live(key)) return false;
    await this.set(key, value, ttlSeconds);
    return true;
  }
  private hash(key: string) {
    if (!this.hashes.has(key)) this.hashes.set(key, new Map());
    return this.hashes.get(key)!;
  }
  async hget<T>(key: string, field: string) {
    const h = this.hash(key);
    return h.has(field) ? clone(h.get(field) as T) : null;
  }
  async hset(key: string, field: string, value: unknown) {
    this.hash(key).set(field, clone(value));
  }
  async hgetall<T>(key: string) {
    return Object.fromEntries(
      [...this.hash(key)].map(([f, v]) => [f, clone(v as T)]),
    );
  }
  async hdel(key: string, field: string) {
    return this.hash(key).delete(field);
  }
  async xadd(key: string, value: unknown, maxLen: number) {
    const s = this.streams.get(key) ?? [];
    s.push(clone(value));
    if (s.length > maxLen) s.splice(0, s.length - maxLen);
    this.streams.set(key, s);
  }
  async xrevrange<T>(key: string, count: number) {
    const s = (this.streams.get(key) ?? []) as T[];
    return s.slice(-count).reverse().map(clone);
  }
}

type RedisClient = NonNullable<ReturnType<typeof getRedis>>;
const parse = <T>(v: unknown): T =>
  (typeof v === "string" ? JSON.parse(v) : v) as T;

export class RedisStore implements Store {
  readonly kind = "redis" as const;
  constructor(private r: RedisClient) {}

  async get<T>(key: string) {
    return (await this.r.get<T>(key)) ?? null;
  }
  async set(key: string, value: unknown, ttlSeconds?: number) {
    await (ttlSeconds ? this.r.set(key, value, { ex: ttlSeconds }) : this.r.set(key, value));
  }
  async setNX(key: string, value: unknown, ttlSeconds: number) {
    return (await this.r.set(key, value, { nx: true, ex: ttlSeconds })) === "OK";
  }
  async hget<T>(key: string, field: string) {
    return (await this.r.hget<T>(key, field)) ?? null;
  }
  async hset(key: string, field: string, value: unknown) {
    await this.r.hset(key, { [field]: value });
  }
  async hgetall<T>(key: string) {
    return ((await this.r.hgetall<Record<string, T>>(key)) ?? {}) as Record<string, T>;
  }
  async hdel(key: string, field: string) {
    return (await this.r.hdel(key, field)) > 0;
  }
  async xadd(key: string, value: unknown, maxLen: number) {
    await this.r.xadd(key, "*", { data: JSON.stringify(value) }, {
      trim: { type: "MAXLEN", threshold: maxLen, comparison: "~" },
    });
  }
  async xrevrange<T>(key: string, count: number) {
    const res = (await this.r.xrevrange(key, "+", "-", count)) as Record<
      string,
      { data: unknown }
    >;
    return Object.values(res ?? {}).map((e) => parse<T>(e.data));
  }
}

// One store per process, kept on globalThis so every route bundle shares it.
const g = globalThis as { __mcpguardStore?: Store };

export function getStore(): Store {
  // `instanceof` also drops a store built from an older class after a dev hot reload.
  const current = g.__mcpguardStore;
  if (current instanceof MemoryStore || current instanceof RedisStore) return current;
  const redis = getRedis();
  if (!redis) {
    console.warn("[mcpguard] Upstash env not set: using in-memory store.");
  }
  g.__mcpguardStore = redis ? new RedisStore(redis) : new MemoryStore();
  return g.__mcpguardStore;
}
