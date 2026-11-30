import { randomUUID } from "node:crypto";
import { URL } from "node:url";
import { resolveDatabaseUrl } from "../scripts/database-config.cjs";

export const K6_IMAGE = "grafana/k6:2.4.0";
export const MAILPIT_IMAGE = "axllent/mailpit:v1.34.0";
export function getLocalDatabaseUrl(options) {
  const value = resolveDatabaseUrl(options);
  const url = new URL(value);
  if (
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname.toLowerCase()) ||
    url.searchParams.has("host") ||
    url.searchParams.has("hostaddr")
  )
    throw new Error("Load tests require a loopback PostgreSQL DATABASE_URL");
  return value;
}
export const ROUTES = [
  "/",
  "/api/v1/auth/sign-up",
  "/api/v1/auth/confirm-account",
  "/api/v1/auth/sign-in",
  "/api/v1/auth/me",
  "/api/v1/auth/forgot-password",
  "/api/v1/auth/reset-password",
];
export const STAGES = {
  smoke: [],
  load: [
    { seconds: 60, target: 2 },
    { seconds: 120, target: 5 },
    { seconds: 120, target: 10 },
    { seconds: 60, target: 0 },
  ],
  stress: [
    { seconds: 60, target: 5 },
    { seconds: 120, target: 10 },
    { seconds: 120, target: 20 },
    { seconds: 240, target: 30 },
    { seconds: 60, target: 0 },
  ],
};
export function buildConfig(args) {
  const [profile = "smoke", ...flags] = args;
  if (!Object.hasOwn(STAGES, profile)) throw new Error("Unknown load profile");
  let scale = 1;
  let retain = false;
  for (const flag of flags) {
    if (flag === "--retain") retain = true;
    else if (flag.startsWith("--scale=")) scale = Number(flag.slice(8));
    else
      throw new Error(
        "Unknown option: use a profile, --scale=0.1..1, or --retain",
      );
  }
  if (!Number.isFinite(scale) || scale < 0.1 || scale > 1)
    throw new Error(
      "Stage scale must be between 0.1 and 1; maximum concurrency remains 30",
    );
  return {
    profile,
    retain,
    scale,
    stages: STAGES[profile].map((stage) => ({
      ...stage,
      seconds: Math.max(1, Math.round(stage.seconds * scale)),
    })),
    apiUrl: "http://127.0.0.1:3001",
    mailboxUrl: "http://127.0.0.1:8025",
    metricsPort: 9465,
    runId: randomUUID().replaceAll("-", ""),
  };
}
export function ownedEmail(runId, vu, iteration) {
  if (
    !/^[a-f0-9]{32}$/.test(runId) ||
    !Number.isInteger(vu) ||
    vu < 1 ||
    !Number.isInteger(iteration) ||
    iteration < 0
  )
    throw new Error("Invalid run identity");
  return `k6.${runId}.${vu}.${iteration}@example.invalid`;
}
export function validateOwnedRows(rows, runId) {
  if (!/^[a-f0-9]{32}$/.test(runId))
    throw new Error("Invalid cleanup ownership");
  const pattern = new RegExp(
    `^k6\\.${runId}\\.[1-9][0-9]*\\.[0-9]+@example\\.invalid$`,
  );
  return rows.map((row) => {
    if (
      !pattern.test(row.email) ||
      row.first_name !== "K6" ||
      row.last_name !== "Load Test" ||
      typeof row.id !== "string"
    )
      throw new Error("Cleanup ownership mismatch; no records deleted");
    return { id: row.id, email: row.email };
  });
}
