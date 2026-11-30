import { URLSearchParams } from "node:url";
import { writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { validateOwnedRows } from "./config.mjs";
import { jsonRequest } from "./runtime.mjs";
export async function discoverOwnership(pool, config, directory) {
  const result = await pool.query(
    "SELECT id, email, first_name, last_name FROM users WHERE email LIKE $1 AND created_at >= $2",
    [`k6.${config.runId}.%@example.invalid`, config.createdAt],
  );
  const users = validateOwnedRows(result.rows, config.runId);
  const messages = [];
  const recipients = new Set(users.map((user) => user.email));
  for (let start = 0; ; start += 500) {
    const page = await jsonRequest(
      `${config.mailboxUrl}/api/v1/search?${new URLSearchParams({ query: `to:k6.${config.runId}.`, start: String(start), limit: "500" })}`,
    );
    const found = page.messages ?? [];
    for (const m of found)
      if (m.To?.length === 1 && recipients.has(m.To[0].Address?.toLowerCase()))
        messages.push(m.ID);
    if (found.length < 500) break;
  }
  const ownership = { version: 1, runId: config.runId, users, messages };
  await writeFile(
    join(directory, "ownership.json"),
    JSON.stringify(ownership, null, 2),
    { mode: 0o600 },
  );
  return ownership;
}
export async function cleanOwned(pool, config, directory, retained = false) {
  const ownership = JSON.parse(
    await readFile(join(directory, "ownership.json"), "utf8"),
  );
  if (ownership.runId !== config.runId || !/^[a-f0-9]{32}$/.test(config.runId))
    throw new Error("Cleanup run ownership mismatch");
  const validated = validateOwnedRows(
    ownership.users.map((user) => ({
      ...user,
      first_name: "K6",
      last_name: "Load Test",
    })),
    config.runId,
  );
  if (retained)
    return {
      retained: true,
      users: validated.length,
      messages: ownership.messages.length,
    };
  let deleted = 0;
  if (validated.length) {
    const ids = validated.map((user) => user.id);
    const emails = validated.map((user) => user.email);
    const result = await pool.query(
      "DELETE FROM users WHERE id = ANY($1::uuid[]) AND email = ANY($2::text[]) AND first_name = 'K6' AND last_name = 'Load Test' RETURNING id",
      [ids, emails],
    );
    deleted = result.rowCount;
  }
  // Mailpit deletes every message when IDs are empty: never issue an empty request.
  if (ownership.messages.length) {
    const response = await globalThis.fetch(
      `${config.mailboxUrl}/api/v1/messages`,
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ IDs: ownership.messages }),
        signal: globalThis.AbortSignal.timeout(15000),
      },
    );
    if (!response.ok) throw new Error("Owned mailbox cleanup failed");
  }
  return {
    retained: false,
    users: deleted,
    messages: ownership.messages.length,
  };
}
