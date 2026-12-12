import { test } from "node:test";
import assert from "node:assert/strict";
import { isolatedApiEnvironment } from "../api-environment.mjs";

const base = {
  metricsPort: 9465,
  databaseUrl: "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  jwtSecret: "a".repeat(64),
};

test("the isolated load API always requires account confirmation", () => {
  for (const parentValue of [undefined, "false", "true", "garbage"]) {
    const parentEnv = { PATH: "/usr/bin" };
    if (parentValue !== undefined) {
      parentEnv.ACCOUNT_CONFIRMATION_REQUIRED = parentValue;
    }

    const env = isolatedApiEnvironment({ ...base, parentEnv });

    assert.equal(env.ACCOUNT_CONFIRMATION_REQUIRED, "true");
  }
});

test("the isolated load API keeps its pinned local mail and database settings", () => {
  const env = isolatedApiEnvironment({
    ...base,
    parentEnv: {
      PATH: "/usr/bin",
      EMAIL_PROVIDER: "resend",
      DATABASE_URL: "postgresql://elsewhere.example/db",
    },
  });

  assert.equal(env.PATH, "/usr/bin");
  assert.equal(env.EMAIL_PROVIDER, "mailtrap");
  assert.equal(env.MAILTRAP_PORT, "1025");
  assert.equal(env.DATABASE_URL, base.databaseUrl);
  assert.equal(env.JWT_SECRET, base.jwtSecret);
  assert.equal(env.METRICS_PORT, "9465");
  assert.equal(env.PORT, "3001");
});
