import { describe, expect, it } from "vitest";
import { percentile } from "@/lib/gateway/stats";

describe("percentile", () => {
  it("uses nearest rank", () => {
    expect(percentile([], 95)).toBe(0);
    expect(percentile([5], 95)).toBe(5);
    expect(percentile(Array.from({ length: 100 }, (_, i) => i + 1), 95)).toBe(95);
  });
});
