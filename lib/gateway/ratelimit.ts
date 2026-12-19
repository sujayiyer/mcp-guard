import { Ratelimit } from "@upstash/ratelimit";
import { getRedis } from "../redis";
import type { RateLimitConfig } from "./policy";

/** Sliding-window rate limit per client × tool. */
export type RateLimitResult = { success: boolean; remaining: number; resetMs: number };

/** In-memory sliding log, used when Upstash is not configured. */
export class MemoryRateLimiter {
  private hits = new Map<string, number[]>();

  limit(key: string, { limit, window_seconds }: RateLimitConfig, now = Date.now()): RateLimitResult {
    const windowMs = window_seconds * 1000;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > now - windowMs);
    const success = recent.length < limit;
    if (success) recent.push(now);
    this.hits.set(key, recent);
    const resetMs = recent.length ? recent[0] + windowMs : now + windowMs;
    return { success, remaining: Math.max(0, limit - recent.length), resetMs };
  }
}

const g = globalThis as { __mcpguardRl?: MemoryRateLimiter; __mcpguardUpstashRl?: Map<string, Ratelimit> };

function upstashLimiter(cfg: RateLimitConfig): Ratelimit | null {
  const redis = getRedis();
  if (!redis) return null;
  const limiters = (g.__mcpguardUpstashRl ??= new Map());
  const id = `${cfg.limit}:${cfg.window_seconds}`;
  if (!limiters.has(id)) {
    limiters.set(id, new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(cfg.limit, `${cfg.window_seconds} s`), prefix: `mcpguard:rl:${id}` }));
  }
  return limiters.get(id)!;
}

export const rateLimitKey = (client: string, tool: string) => `${client}|${tool}`;

export async function checkRateLimit(client: string, tool: string, cfg: RateLimitConfig): Promise<RateLimitResult> {
  const key = rateLimitKey(client, tool);
  const upstash = upstashLimiter(cfg);
  if (upstash) {
    const r = await upstash.limit(key);
    return { success: r.success, remaining: r.remaining, resetMs: r.reset };
  }
  if (!(g.__mcpguardRl instanceof MemoryRateLimiter)) g.__mcpguardRl = new MemoryRateLimiter();
  return g.__mcpguardRl.limit(key, cfg);
}
