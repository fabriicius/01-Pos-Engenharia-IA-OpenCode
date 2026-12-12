import { describe, expect, it } from "vitest";
import { parseConfirmationRequired } from "./registration-policy";

describe("parseConfirmationRequired", () => {
  it("defaults to no confirmation when the setting is absent", () => {
    expect(parseConfirmationRequired(undefined)).toBe(false);
  });

  it("accepts the literal values true and false", () => {
    expect(parseConfirmationRequired("true")).toBe(true);
    expect(parseConfirmationRequired("false")).toBe(false);
  });

  it("rejects any other explicit value without echoing it", () => {
    for (const value of ["", "TRUE", "1", "yes", " false", "secret-ish"]) {
      expect(() => parseConfirmationRequired(value)).toThrow(
        'ACCOUNT_CONFIRMATION_REQUIRED must be "true" or "false".',
      );
    }

    try {
      parseConfirmationRequired("secret-ish");
    } catch (error) {
      expect(String(error)).not.toContain("secret-ish");
    }
  });
});
