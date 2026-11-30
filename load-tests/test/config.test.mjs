import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildConfig,
  ownedEmail,
  validateOwnedRows,
  getLocalDatabaseUrl,
} from "../config.mjs";

test("load database selection accepts loopback overrides and refuses remote targets", () => {
  assert.equal(
    getLocalDatabaseUrl({
      env: {
        DATABASE_URL: "postgres://tester:secret@localhost:5544/benchmark",
      },
      envFile: null,
    }),
    "postgres://tester:secret@localhost:5544/benchmark",
  );
  for (const value of [
    "postgres://user:secret@db.example.com/db",
    "postgres://user:secret@localhost/db?host=db.example.com",
  ]) {
    assert.throws(
      () =>
        getLocalDatabaseUrl({ env: { DATABASE_URL: value }, envFile: null }),
      /^Error: Load tests require a loopback PostgreSQL DATABASE_URL$/,
    );
  }
});

test("profiles retain approved duration and concurrency limits", () => {
  const config = buildConfig(["stress"]);
  assert.equal(
    config.stages.reduce((n, stage) => n + stage.seconds, 0),
    600,
  );
  assert.equal(Math.max(...config.stages.map((stage) => stage.target)), 30);
  assert.equal(config.apiUrl, "http://127.0.0.1:3001");
  assert.throws(() => buildConfig(["infinite"]));
  assert.throws(() => buildConfig(["load", "--scale=10"]));
  assert.throws(() => buildConfig(["load", "--url=https://example.com"]));
});

test("cleanup validates exact run identities rather than accepting a broad suffix", () => {
  const runId = "a".repeat(32);
  const email = ownedEmail(runId, 2, 3);
  assert.deepEqual(
    validateOwnedRows(
      [{ id: "one", email, first_name: "K6", last_name: "Load Test" }],
      runId,
    ),
    [{ id: "one", email }],
  );
  assert.throws(() =>
    validateOwnedRows(
      [
        {
          id: "one",
          email: "ordinary@example.invalid",
          first_name: "K6",
          last_name: "Load Test",
        },
      ],
      runId,
    ),
  );
  assert.throws(() =>
    validateOwnedRows(
      [{ id: "one", email, first_name: "Existing", last_name: "User" }],
      runId,
    ),
  );
  assert.throws(() => ownedEmail("%", 1, 1));
});
