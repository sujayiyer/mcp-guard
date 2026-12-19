import { describe, expect, it } from "vitest";
import { MemoryStore } from "@/lib/store";

describe("MemoryStore", () => {
  it("trims streams to maxLen and isolates copies", async () => {
    const s = new MemoryStore();
    for (let i = 0; i < 5; i++) await s.xadd("st", { i }, 3);
    expect(await s.xrevrange("st", 10)).toEqual([{ i: 4 }, { i: 3 }, { i: 2 }]);
    const obj = { a: 1 };
    await s.hset("h", "f", obj);
    obj.a = 2;
    expect(await s.hget("h", "f")).toEqual({ a: 1 });
  });
});
