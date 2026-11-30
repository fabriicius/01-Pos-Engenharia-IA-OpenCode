import { URLSearchParams } from "node:url";
import { ROUTES } from "./config.mjs";
export function summarize(data, profile, seconds) {
  const metric = (name, key = "count") =>
    data.metrics?.[name]?.values?.[key] ?? 0;
  const endpoints = ROUTES.map((endpoint) => {
    const samples = metric(`api_positive_samples{endpoint:${endpoint}}`);
    const values =
      data.metrics?.[`api_positive_duration{endpoint:${endpoint}}`]?.values ??
      {};
    return {
      endpoint,
      positive: samples,
      expectedRejections: metric(
        `api_requests{endpoint:${endpoint},outcome:expected_rejection}`,
      ),
      unexpectedFailures: metric(
        `api_requests{endpoint:${endpoint},outcome:unexpected_failure}`,
      ),
      p50Ms: values.med ?? null,
      p95Ms: values["p(95)"] ?? null,
      p99Ms: values["p(99)"] ?? null,
      maxMs: values.max ?? null,
      performanceConclusion:
        profile === "smoke"
          ? "contract-only"
          : samples < 20
            ? "insufficient-samples"
            : "measured",
    };
  });
  return {
    apiRequests: metric("api_requests"),
    apiRps: metric("api_requests") / Math.max(1, seconds),
    unexpectedRate: metric("api_unexpected", "rate"),
    completedJourneys: metric("journeys_completed"),
    failedJourneys: metric("journeys_failed"),
    helperFailures: metric("mailbox_failures"),
    httpRequestsIncludingHelpers: metric("http_reqs"),
    endpoints,
    failedThresholds: Object.entries(data.metrics ?? {}).flatMap(([name, m]) =>
      Object.entries(m.thresholds ?? {})
        .filter(([, v]) => !v.ok)
        .map(([threshold]) => ({ metric: name, threshold })),
    ),
  };
}
export function dashboardLink(start, end) {
  const params = new URLSearchParams({
    from: String(start),
    to: String(end),
    "var-environment": "load-test",
    "var-instance": "k6-api",
    "var-route": "$__all",
    "var-method": "$__all",
  });
  return `http://localhost:3002/d/fabricius-api-observability?${params}`;
}
