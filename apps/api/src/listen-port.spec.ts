import { describe, expect, it } from "vitest";
import { listenPort } from "./listen-port";
describe("API listen port", () => {
  it("preserves the existing default and accepts an isolated load port", () => {
    expect(listenPort(undefined)).toBe(3000);
    expect(listenPort("3001")).toBe(3001);
  });
  it("rejects invalid bindings before startup", () => {
    for (const value of ["", "0", "-1", "65536", "3001.5", "other"])
      expect(() => listenPort(value)).toThrow();
  });
});
