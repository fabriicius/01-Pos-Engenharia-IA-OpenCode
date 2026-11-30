import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import process from "node:process";
import { command, freePort, stopChild } from "../runtime.mjs";
test("occupied ports are refused without terminating their owner", async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await assert.rejects(freePort(server.address().port));
    assert.equal(server.listening, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
test("only the owned child is stopped and its exit is observed", async () => {
  const child = command(process.execPath, ["-e", "setInterval(()=>{},1000)"], {
    stdio: "ignore",
  });
  await stopChild(child.child);
  const result = await child.done;
  assert.equal(result.signal, "SIGTERM");
});
