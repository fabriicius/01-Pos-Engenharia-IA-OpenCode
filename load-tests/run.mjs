/* eslint turbo/no-undeclared-env-vars: "off" -- Standalone uncached local operator workflow. */
import process from "node:process";
import console from "node:console";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile, readFile, rm, open } from "node:fs/promises";
import { resolve, join, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { Pool } from "pg";
import {
  buildConfig,
  getLocalDatabaseUrl,
  K6_IMAGE,
  ROUTES,
} from "./config.mjs";
import {
  command,
  freePort,
  jsonRequest,
  stopChild,
  waitUntil,
} from "./runtime.mjs";
import { discoverOwnership, cleanOwned } from "./cleanup.mjs";
import { summarize, dashboardLink } from "./report.mjs";
import { prometheus, verifyTelemetry } from "./telemetry.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = join(root, "output/load-tests");
let pool;
let databaseUrl;
async function save(path, value) {
  await writeFile(path, JSON.stringify(value, null, 2) + "\n", { mode: 0o600 });
}
async function required(program, args, stdio = "inherit") {
  const result = await command(program, args, { cwd: root, stdio }).done;
  if (result.code) throw new Error(`Required local command failed: ${program}`);
}

async function cleanupOnly(directory) {
  const absolute = resolve(directory ?? "");
  if (!absolute.startsWith(output + sep))
    throw new Error(
      "Cleanup manifest must be inside this repository load output",
    );
  const config = JSON.parse(
    await readFile(join(absolute, "config.json"), "utf8"),
  );
  console.log(JSON.stringify(await cleanOwned(pool, config, absolute)));
}
async function main() {
  if (process.argv[2] === "cleanup") {
    await cleanupOnly(process.argv[3]).catch(() => {
      throw new Error(
        "Owned load cleanup failed; check local services and the ownership manifest",
      );
    });
    return;
  }
  const config = {
    ...buildConfig(process.argv.slice(2)),
    createdAt: new Date().toISOString(),
    password: `Load-${randomBytes(16).toString("hex")}!`,
  };
  const directory = join(
    output,
    `${Date.now()}-${config.profile}-${config.runId}`,
  );
  const lock = join(output, ".lock");
  await mkdir(output, { recursive: true });
  await mkdir(lock).catch(() => {
    throw new Error(
      "Another run or stale load lock exists; inspect output/load-tests/.lock before retrying",
    );
  });
  await writeFile(
    join(lock, "owner.json"),
    JSON.stringify({ pid: process.pid, runId: config.runId }),
  );
  await mkdir(directory, { mode: 0o700 });
  await save(join(directory, "config.json"), config);
  const target = join(root, "monitoring/runtime", `${config.runId}.json`);
  const containerName = `fabricius-k6-${config.runId}`;
  const report = {
    profile: config.profile,
    versions: { k6: "2.4.0", mailpit: "1.34.0" },
    stages: config.stages,
    retain: config.retain,
    startedAt: config.createdAt,
    status: "preflight",
    benchmarkExit: null,
  };
  let apiProcess,
    apiLog,
    k6Log,
    k6Process,
    timer,
    cancelled = false,
    targetPublished = false,
    benchmarkStarted = false;
  const cancel = () => {
    cancelled = true;
    if (k6Process)
      void command("docker", ["stop", "-t", "10", containerName], {
        stdio: "ignore",
      }).done.catch(() => {});
  };
  process.on("SIGINT", cancel);
  process.on("SIGTERM", cancel);
  try {
    console.log(
      `Preparing ${config.profile}: isolated local API, real SMTP capture, bounded stages.`,
    );
    await freePort(3001);
    await freePort(config.metricsPort);
    await pool.query("SELECT 1").catch(() => {
      throw new Error(
        "Unable to connect to the configured local PostgreSQL database",
      );
    });
    await required("docker", ["info", "--format", "{{.ServerVersion}}"]);
    await required("npm", ["run", "build", "-w", "api"]);
    await required("docker", [
      "compose",
      "--profile",
      "load-test",
      "up",
      "-d",
      "mailpit",
      "alloy",
    ]);
    await waitUntil(
      async () =>
        (await jsonRequest(`${config.mailboxUrl}/api/v1/info`)).Version ===
        "v1.34.0",
    );
    if (cancelled) throw new Error("Run cancelled during preflight");
    apiLog = await open(join(directory, "api-private.log"), "a", 0o600);
    const api = command(process.execPath, ["dist/main.js"], {
      cwd: join(root, "apps/api"),
      stdio: ["ignore", apiLog.fd, apiLog.fd],
      env: {
        ...process.env,
        PORT: "3001",
        HOST: "127.0.0.1",
        METRICS_PORT: String(config.metricsPort),
        METRICS_HOST: "0.0.0.0",
        NODE_ENV: "load-test",
        OTEL_SERVICE_INSTANCE_ID: "k6-api",
        OBSERVABILITY_ENABLED: "true",
        OTEL_EXPORTER_OTLP_ENDPOINT: "http://127.0.0.1:4318",
        DATABASE_URL: databaseUrl,
        EMAIL_PROVIDER: "mailtrap",
        MAILTRAP_HOST: "127.0.0.1",
        MAILTRAP_PORT: "1025",
        MAILTRAP_USER: "local-load",
        MAILTRAP_PASSWORD: "local-load",
        MAILTRAP_FROM: "no-reply@example.invalid",
        JWT_SECRET: randomBytes(32).toString("hex"),
        APP_URL: "http://127.0.0.1:5173",
      },
    });
    apiProcess = api.child;
    await waitUntil(
      async () =>
        apiProcess.exitCode === null &&
        (await jsonRequest(config.apiUrl)).message === "Hello World",
    );
    await waitUntil(
      async () =>
        (
          await globalThis.fetch(
            `http://127.0.0.1:${config.metricsPort}/metrics`,
          )
        ).ok,
    );
    await save(target, [
      {
        targets: [`host.docker.internal:${config.metricsPort}`],
        labels: {
          job: "fabricius-api",
          service: "fabricius-api",
          environment: "load-test",
          instance: "k6-api",
        },
      },
    ]);
    targetPublished = true;
    await waitUntil(
      async () =>
        (
          await prometheus(
            'up{service="fabricius-api",environment="load-test",instance="k6-api"}',
          )
        ).some(
          (s) =>
            s.value[1] === "1" &&
            Number(s.value[0]) * 1000 >= Date.parse(config.createdAt),
        ),
      60,
    );
    const dockerArgs = [
      "run",
      "--rm",
      "--name",
      containerName,
      "--network",
      "host",
      "--user",
      `${process.getuid()}:${process.getgid()}`,
      "-v",
      `${join(root, "load-tests/k6")}:/scripts:ro`,
      "-v",
      `${directory}:/results`,
      "-e",
      "RUN_CONFIG=/results/config.json",
      K6_IMAGE,
    ];
    await required(
      "docker",
      [
        ...dockerArgs,
        "inspect",
        "--include-system-env-vars",
        "/scripts/api.k6.js",
      ],
      "ignore",
    );
    if (cancelled) throw new Error("Run cancelled before benchmark");
    console.log(
      `Running ${config.profile}; target labels load-test / k6-api. Reports exclude mailbox traffic.`,
    );
    report.status = "running";
    report.testStart = Date.now();
    benchmarkStarted = true;
    timer = globalThis.setInterval(
      () =>
        console.log(
          `${config.profile}: ${Math.round((Date.now() - report.testStart) / 1000)}s elapsed`,
        ),
      30000,
    );
    k6Log = await open(join(directory, "k6-private.log"), "a", 0o600);
    const k6 = command(
      "docker",
      [
        ...dockerArgs,
        "run",
        "--quiet",
        "--include-system-env-vars",
        "/scripts/api.k6.js",
      ],
      { cwd: root, stdio: ["ignore", k6Log.fd, k6Log.fd] },
    );
    k6Process = k6.child;
    const maxSeconds =
      (config.profile === "smoke"
        ? 180
        : config.stages.reduce((n, s) => n + s.seconds, 0)) + 90;
    const watchdog = globalThis.setTimeout(cancel, maxSeconds * 1000);
    const result = await k6.done;
    globalThis.clearTimeout(watchdog);
    report.benchmarkExit = result.code;
    report.testEnd = Date.now();
    report.cancelled = cancelled;
    globalThis.clearInterval(timer);
    timer = undefined;
    const data = JSON.parse(
      await readFile(join(directory, "summary.json"), "utf8"),
    );
    report.results = summarize(
      data,
      config.profile,
      (report.testEnd - report.testStart) / 1000,
    );
    report.dashboard = dashboardLink(report.testStart, report.testEnd + 2000);
    report.status = cancelled
      ? "interrupted"
      : result.code
        ? "benchmark-breach"
        : "completed";
    console.log(
      `Benchmark finished: ${report.results.apiRequests} API requests, ${report.results.completedJourneys} journeys, exit ${result.code}. Draining telemetry.`,
    );
    await delay(20000);
    report.dashboard = dashboardLink(report.testStart - 30000, Date.now());
    report.telemetry = await verifyTelemetry(
      report.testStart,
      report.testEnd + 2000,
    );
    if (
      report.telemetry.coveredRoutes.length !== ROUTES.length ||
      !report.telemetry.logObserved ||
      !report.telemetry.traceObserved
    ) {
      report.status = "telemetry-incomplete";
      process.exitCode = 1;
    }
    if (result.code) process.exitCode = result.code;
  } catch (error) {
    report.status = cancelled ? "interrupted" : "runner-failure";
    report.error = error.message;
    process.exitCode = 1;
  } finally {
    globalThis.clearInterval(timer);
    if (k6Process && k6Process.exitCode === null)
      await command("docker", ["stop", "-t", "10", containerName], {
        stdio: "ignore",
      }).done.catch(() => {});
    if (targetPublished) {
      await rm(target, { force: true });
      await delay(6000);
    }
    await stopChild(apiProcess);
    await apiLog?.close();
    await k6Log?.close();
    try {
      const ownership = await discoverOwnership(pool, config, directory);
      report.fixturesCreated = ownership.users.length;
      report.messagesCaptured = ownership.messages.length;
      report.cleanup = await cleanOwned(pool, config, directory, config.retain);
    } catch (error) {
      report.cleanup = {
        error:
          "Owned load cleanup failed; check local services and the ownership manifest",
        retry: `node load-tests/run.mjs cleanup ${directory}`,
      };
      process.exitCode = 1;
    }
    if (benchmarkStarted && !report.testEnd) report.testEnd = Date.now();
    report.finishedAt = new Date().toISOString();
    await save(join(directory, "report.json"), report);
    await writeFile(
      join(directory, "report.txt"),
      `Profile: ${report.profile}\nStatus: ${report.status}\nBenchmark exit: ${report.benchmarkExit}\nAPI requests: ${report.results?.apiRequests ?? "partial"}\nAPI RPS: ${report.results?.apiRps ?? "partial"}\nCompleted journeys: ${report.results?.completedJourneys ?? "partial"}\nDashboard: ${report.dashboard ?? "unavailable"}\nCleanup: ${JSON.stringify(report.cleanup)}\n\n${JSON.stringify(report.results?.endpoints ?? [], null, 2)}\n`,
      { mode: 0o600 },
    );
    await rm(lock, { recursive: true, force: true });
    process.off("SIGINT", cancel);
    process.off("SIGTERM", cancel);
    console.log(
      `Result: ${report.status}. Report: ${join(directory, "report.json")}`,
    );
    if (report.dashboard) console.log(`Dashboard: ${report.dashboard}`);
  }
}
try {
  databaseUrl = getLocalDatabaseUrl();
  pool = new Pool({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 2000,
  });
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await pool?.end();
}
