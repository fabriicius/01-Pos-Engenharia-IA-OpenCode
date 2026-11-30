import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
export async function freePort(port) {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", () =>
      reject(new Error(`Required local port ${port} is occupied`)),
    );
    server.listen(port, "127.0.0.1", resolve);
  });
  await new Promise((resolve) => server.close(resolve));
}
export function command(program, args, options = {}) {
  const child = spawn(program, args, { stdio: "inherit", ...options });
  const done = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => resolve({ code: code ?? 1, signal }));
  });
  return { child, done };
}
export async function waitUntil(check, seconds = 45) {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    try {
      const value = await check();
      if (value) return value;
    } catch {
      /* readiness retry */
    }
    await delay(500);
  }
  throw new Error("Local readiness deadline exceeded");
}
export async function jsonRequest(url, options = {}) {
  const response = await globalThis.fetch(url, {
    headers: { Accept: "application/json", ...options.headers },
    ...options,
    signal: globalThis.AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw new Error(`Local HTTP boundary returned ${response.status}`);
  return response.status === 204 ? null : response.json();
}
export async function stopChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  child.kill("SIGTERM");
  const stopped = await Promise.race([
    new Promise((resolve) => child.once("exit", () => resolve(true))),
    delay(8000, undefined, { ref: false }).then(() => false),
  ]);
  if (!stopped) child.kill("SIGKILL");
}
