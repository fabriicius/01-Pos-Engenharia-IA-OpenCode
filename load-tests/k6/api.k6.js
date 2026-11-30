import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";
import exec from "k6/execution";
import { extractToken, messageMatches } from "./mailbox.mjs";

const config = JSON.parse(open(__ENV.RUN_CONFIG));
const routes = [
  "/",
  "/api/v1/auth/sign-up",
  "/api/v1/auth/confirm-account",
  "/api/v1/auth/sign-in",
  "/api/v1/auth/me",
  "/api/v1/auth/forgot-password",
  "/api/v1/auth/reset-password",
];
const requests = new Counter("api_requests");
const unexpected = new Rate("api_unexpected");
const contracts = new Rate("api_contract");
const duration = new Trend("api_positive_duration", true);
const positiveSamples = new Counter("api_positive_samples");
const completed = new Counter("journeys_completed");
const failed = new Counter("journeys_failed");
const helperFailed = new Counter("mailbox_failures");
const mailboxWait = new Trend("mailbox_wait", true);
const thresholds = {
  api_unexpected: [
    { threshold: config.profile === "smoke" ? "rate==0" : "rate<0.01" },
    { threshold: "rate<0.2", abortOnFail: true, delayAbortEval: "2m" },
  ],
  api_contract: [config.profile === "smoke" ? "rate==1" : "rate>=0.99"],
  journeys_completed: ["count>0"],
  journeys_failed: [config.profile === "smoke" ? "count==0" : "count<1000000"],
};
for (const route of routes) {
  thresholds[`api_positive_samples{endpoint:${route}}`] = [
    config.profile === "smoke" ? "count>=1" : "count>=20",
  ];
  thresholds[`api_requests{endpoint:${route},outcome:success}`] = ["count>=1"];
  thresholds[`api_requests{endpoint:${route},outcome:expected_rejection}`] = [
    "count>=0",
  ];
  thresholds[`api_requests{endpoint:${route},outcome:unexpected_failure}`] = [
    "count>=0",
  ];
  thresholds[`api_positive_duration{endpoint:${route}}`] =
    config.profile === "smoke" ? ["max>=0"] : ["p(95)<2000", "p(99)<5000"];
}
if (config.profile !== "smoke")
  thresholds.api_positive_duration = [
    { threshold: "p(95)<10000", abortOnFail: true, delayAbortEval: "2m" },
  ];
export const options = {
  scenarios: {
    journey:
      config.profile === "smoke"
        ? {
            executor: "per-vu-iterations",
            vus: 1,
            iterations: 1,
            maxDuration: "3m",
            gracefulStop: "30s",
          }
        : {
            executor: "ramping-vus",
            startVUs: 0,
            stages: config.stages.map((stage) => ({
              duration: `${stage.seconds}s`,
              target: stage.target,
            })),
            gracefulRampDown: "30s",
            gracefulStop: "30s",
          },
  },
  thresholds,
  summaryTrendStats: ["avg", "min", "med", "max", "p(95)", "p(99)", "count"],
  systemTags: ["status", "method", "name", "scenario", "expected_response"],
  tags: { profile: config.profile },
};
function api(
  method,
  path,
  payload,
  status,
  token,
  negative = false,
  shape = () => true,
) {
  const response = http.request(
    method,
    `${config.apiUrl}${path}`,
    payload === undefined ? null : JSON.stringify(payload),
    {
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      timeout: "15s",
      redirects: 0,
      responseCallback: http.expectedStatuses(status),
      tags: {
        name: `${method} ${path}`,
        target: "api",
        endpoint: path,
        case: negative ? "negative" : "positive",
      },
    },
  );
  let body;
  try {
    body = response.json();
  } catch {
    body = null;
  }
  const valid = response.status === status && shape(body);
  const outcome = valid
    ? negative
      ? "expected_rejection"
      : "success"
    : "unexpected_failure";
  requests.add(1, { endpoint: path, outcome });
  unexpected.add(!valid);
  contracts.add(valid);
  check(
    valid,
    { [`${method} ${path} exact contract`]: (value) => value },
    { target: "api", endpoint: path },
  );
  if (valid && !negative) {
    duration.add(response.timings.duration, { endpoint: path });
    positiveSamples.add(1, { endpoint: path });
  }
  if (!valid)
    throw new Error(
      `API contract failed: ${method} ${path}, expected ${status}, received ${response.status}`,
    );
  return body;
}
function bearer(value) {
  return (
    value &&
    typeof value.accessToken === "string" &&
    value.tokenType === "Bearer" &&
    value.expiresIn > 0
  );
}
function session(value) {
  return (
    value && typeof value.id === "string" && typeof value.email === "string"
  );
}
function capturedToken(email, type) {
  const start = Date.now();
  const subject =
    type === "confirmation" ? "Confirm your account" : "Reset your password";
  while (Date.now() - start < 10000) {
    const search = http.get(
      `${config.mailboxUrl}/api/v1/search?query=${encodeURIComponent(`to:${email} subject:"${subject}"`)}`,
      {
        timeout: "3s",
        tags: { name: "Mailbox search", target: "mailbox" },
        responseCallback: http.expectedStatuses(200),
      },
    );
    if (search.status === 200) {
      let messages = [];
      try {
        messages = search.json().messages ?? [];
      } catch {
        /* bounded retry */
      }
      for (const message of messages) {
        if (!messageMatches(message, email, subject)) continue;
        const full = http.get(
          `${config.mailboxUrl}/api/v1/message/${message.ID}`,
          {
            timeout: "3s",
            tags: { name: "Mailbox message", target: "mailbox" },
            responseCallback: http.expectedStatuses(200),
          },
        );
        if (full.status === 200) {
          try {
            const token = extractToken(full.json(), email, type);
            mailboxWait.add(Date.now() - start);
            return token;
          } catch {
            /* not the expected message */
          }
        }
      }
    }
    sleep(0.2);
  }
  helperFailed.add(1);
  throw new Error("Mailbox deadline exceeded for an owned journey");
}
export default function () {
  // Initialize zero counters without generating fictitious requests.
  failed.add(0);
  helperFailed.add(0);
  const email = `k6.${config.runId}.${exec.vu.idInTest}.${exec.scenario.iterationInTest}@example.invalid`;
  const password = config.password;
  const newPassword = `${password}-reset`;
  const signup = {
    firstName: "K6",
    lastName: "Load Test",
    email,
    password,
    confirmPassword: password,
  };
  const probes =
    config.profile === "smoke" || exec.scenario.iterationInTest % 5 === 0;
  try {
    api(
      "GET",
      "/",
      undefined,
      200,
      undefined,
      false,
      (value) => value?.message === "Hello World",
    );
    api("POST", "/api/v1/auth/sign-up", signup, 201);
    if (probes)
      api(
        "POST",
        "/api/v1/auth/sign-in",
        { email, password },
        403,
        undefined,
        true,
      );
    const confirmation = capturedToken(email, "confirmation");
    const confirmed = api(
      "POST",
      "/api/v1/auth/confirm-account",
      { token: confirmation },
      200,
      undefined,
      false,
      bearer,
    );
    api(
      "GET",
      "/api/v1/auth/me",
      undefined,
      200,
      confirmed.accessToken,
      false,
      session,
    );
    const signed = api(
      "POST",
      "/api/v1/auth/sign-in",
      { email, password },
      200,
      undefined,
      false,
      bearer,
    );
    api(
      "GET",
      "/api/v1/auth/me",
      undefined,
      200,
      signed.accessToken,
      false,
      session,
    );
    api("POST", "/api/v1/auth/forgot-password", { email }, 202);
    const reset = capturedToken(email, "reset");
    api(
      "POST",
      "/api/v1/auth/reset-password",
      { token: reset, password: newPassword, confirmPassword: newPassword },
      200,
    );
    api("GET", "/api/v1/auth/me", undefined, 401, signed.accessToken, true);
    const renewed = api(
      "POST",
      "/api/v1/auth/sign-in",
      { email, password: newPassword },
      200,
      undefined,
      false,
      bearer,
    );
    api(
      "GET",
      "/api/v1/auth/me",
      undefined,
      200,
      renewed.accessToken,
      false,
      session,
    );
    if (probes) {
      api("POST", "/api/v1/auth/sign-up", signup, 409, undefined, true);
      api("POST", "/api/v1/auth/sign-up", {}, 400, undefined, true);
      api(
        "POST",
        "/api/v1/auth/confirm-account",
        { token: confirmation },
        410,
        undefined,
        true,
      );
      api(
        "POST",
        "/api/v1/auth/sign-in",
        { email, password: "wrong-password" },
        401,
        undefined,
        true,
      );
      api("GET", "/api/v1/auth/me", undefined, 401, undefined, true);
      api(
        "POST",
        "/api/v1/auth/forgot-password",
        { email: "malformed" },
        400,
        undefined,
        true,
      );
      api(
        "POST",
        "/api/v1/auth/reset-password",
        { token: reset, password: newPassword, confirmPassword: newPassword },
        410,
        undefined,
        true,
      );
      api("POST", "/api/v1/auth/reset-password", {}, 400, undefined, true);
    }
    completed.add(1);
  } catch (error) {
    failed.add(1);
    // Print bounded phase/status only: never bodies, credentials or recipients.
    if (config.profile === "smoke")
      console.error(
        error.message.startsWith("API contract failed:")
          ? error.message
          : "Owned journey dependency failed",
      );
  }
  if (config.profile !== "smoke") sleep(1);
}
export function handleSummary(data) {
  return {
    "/results/summary.json": JSON.stringify(data),
    stdout: `\nRun finished (${config.profile}); summaries contain API-only submetrics.\n`,
  };
}
