import { describe, expect, it } from "vitest";
import { parseNamespaced, toNamespaced } from "@/lib/gateway/registry";

describe("namespacing", () => {
  it("round-trips server and tool", () => {
    expect(parseNamespaced(toNamespaced("weather", "get_forecast"))).toEqual({ serverId: "weather", tool: "get_forecast" });
  });
  it("splits on the first dot only", () => {
    expect(parseNamespaced("notes.a.b")).toEqual({ serverId: "notes", tool: "a.b" });
  });
  it.each(["", "notes", ".x", "notes.", "Notes.x", "1bad.x", "no te.x"])("rejects %j", (name) => {
    expect(parseNamespaced(name)).toBeNull();
  });
  it("refuses invalid server ids", () => {
    expect(() => toNamespaced("Bad Id", "x")).toThrow();
  });
});
