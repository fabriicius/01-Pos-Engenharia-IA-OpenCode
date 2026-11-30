import { test } from "node:test";
import assert from "node:assert/strict";
import { extractToken, messageMatches } from "../k6/mailbox.mjs";
test("only exact owned recipient/type/path yields a token", () => {
  const recipient = "k6.one@example.invalid";
  const m = {
    To: [{ Address: recipient }],
    Subject: "Confirm your account",
    Text: "Visit http://localhost:5173/auth/confirm-account?token=abc_-123",
  };
  assert.equal(messageMatches(m, recipient, "Confirm your account"), true);
  assert.equal(extractToken(m, recipient, "confirmation"), "abc_-123");
  assert.throws(() => extractToken(m, "other@example.invalid", "confirmation"));
  assert.throws(() =>
    extractToken(
      { ...m, Text: "http://localhost:5173/auth/reset-password?token=private" },
      recipient,
      "confirmation",
    ),
  );
  assert.throws(() =>
    extractToken(
      { ...m, Subject: "A new session was created" },
      recipient,
      "confirmation",
    ),
  );
});
