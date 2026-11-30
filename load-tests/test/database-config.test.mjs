import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveDatabaseUrl } from "../../scripts/database-config.cjs";

test("database commands retain the documented local fallback without configuration", () => {
  assert.equal(
    resolveDatabaseUrl({ env: {}, envFile: null }),
    "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  );
});

test("root development configuration works independently of the caller directory and exports win", () => {
  const directory = mkdtempSync(join(tmpdir(), "database-config-"));
  const envFile = join(directory, ".env");
  try {
    writeFileSync(
      envFile,
      'DATABASE_URL="postgres://file:secret@localhost:5544/file_db"\n',
    );
    assert.equal(
      resolveDatabaseUrl({ env: {}, envFile }),
      "postgres://file:secret@localhost:5544/file_db",
    );
    assert.equal(
      resolveDatabaseUrl({
        env: {
          DATABASE_URL: "postgresql://export:secret@localhost:5545/export_db",
        },
        envFile,
      }),
      "postgresql://export:secret@localhost:5545/export_db",
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("explicit invalid database URLs fail without fallback or credential disclosure", () => {
  for (const value of [
    "",
    "not-a-url-secret",
    "https://user:secret@localhost/db",
    "postgresql:///db",
  ]) {
    assert.throws(
      () => resolveDatabaseUrl({ env: { DATABASE_URL: value }, envFile: null }),
      (error) =>
        error.message ===
        "DATABASE_URL must be a valid PostgreSQL connection URL",
    );
  }
});
