import { describe, expect, it } from "vitest";
import { MemoryRateLimiter } from "@/lib/gateway/ratelimit";

describe("MemoryRateLimiter", () => {
  it("allows up to the limit within a sliding window", () => {
    const rl = new MemoryRateLimiter();
    const cfg = { limit: 3, window_seconds: 10 };
    const at = (s: number) => rl.limit("c|t", cfg, 1_000_000 + s * 1000).success;
    expect([at(0), at(1), at(2), at(3)]).toEqual([true, true, true, false]);
    expect(at(9.9)).toBe(false); // oldest hit still inside the window
    expect(at(10.1)).toBe(true); // first hit slid out
  });
  it("keeps client × tool buckets separate", () => {
    const rl = new MemoryRateLimiter();
    const cfg = { limit: 1, window_seconds: 60 };
    expect(rl.limit("a|ops.x", cfg, 0).success).toBe(true);
    expect(rl.limit("a|ops.x", cfg, 1).success).toBe(false);
    expect(rl.limit("b|ops.x", cfg, 2).success).toBe(true);
    expect(rl.limit("a|ops.y", cfg, 3).success).toBe(true);
  });
});
