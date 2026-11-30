import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanOwned } from "../cleanup.mjs";

test("an empty manifest never invokes Mailpit delete-all or a database deletion", async () => {
  const directory = await mkdtemp(join(tmpdir(), "load-cleanup-"));
  const runId = "a".repeat(32);
  let deletes = 0;
  const original = globalThis.fetch;
  globalThis.fetch = async () => {
    deletes++;
    throw new Error("unexpected delete");
  };
  try {
    await writeFile(
      join(directory, "ownership.json"),
      JSON.stringify({ runId, users: [], messages: [] }),
    );
    const result = await cleanOwned(
      {
        query: async () => {
          deletes++;
        },
      },
      { runId, mailboxUrl: "http://127.0.0.1:8025" },
      directory,
    );
    assert.equal(deletes, 0);
    assert.equal(result.users, 0);
    assert.equal(result.messages, 0);
  } finally {
    globalThis.fetch = original;
    await rm(directory, { recursive: true, force: true });
  }
});
test("a mismatched cleanup manifest is rejected before touching either external system", async () => {
  const directory = await mkdtemp(join(tmpdir(), "load-cleanup-"));
  try {
    await writeFile(
      join(directory, "ownership.json"),
      JSON.stringify({ runId: "a".repeat(32), users: [], messages: [] }),
    );
    await assert.rejects(
      cleanOwned(
        {
          query: async () => {
            throw new Error("must not execute");
          },
        },
        { runId: "b".repeat(32) },
        directory,
      ),
      /ownership mismatch/,
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
