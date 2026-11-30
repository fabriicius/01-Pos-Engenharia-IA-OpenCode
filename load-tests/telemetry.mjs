import { URLSearchParams } from "node:url";
import { ROUTES } from "./config.mjs";
import { jsonRequest } from "./runtime.mjs";
export async function prometheus(query) {
  const data = await jsonRequest(
    `http://127.0.0.1:9009/prometheus/api/v1/query?${new URLSearchParams({ query })}`,
    { headers: { "X-Scope-OrgID": "fabricius" } },
  );
  if (data.status !== "success") throw new Error("Mimir query failed");
  return data.data.result;
}
export async function verifyTelemetry(start, end) {
  const series = await prometheus(
    'sum by (route,status) (api_http_requests_total{service="fabricius-api",environment="load-test",instance="k6-api"})',
  );
  const covered = ROUTES.filter((route) =>
    series.some(
      (s) =>
        s.metric.route === route &&
        /^2/.test(s.metric.status) &&
        Number(s.value[1]) > 0,
    ),
  );
  const query =
    '{job="fabricius-api",instance="k6-api"} | json | line_format "{{.body}}" | json | event="http.request"';
  const logs = await jsonRequest(
    `http://127.0.0.1:3100/loki/api/v1/query_range?${new URLSearchParams({ query, start: String(start * 1000000), end: String(end * 1000000), limit: "1" })}`,
  );
  const value = logs.data.result[0]?.values[0]?.[1];
  const event = value ? JSON.parse(value) : null;
  let spans = 0;
  if (event?.trace_id) {
    const trace = await jsonRequest(
      `http://127.0.0.1:3200/api/traces/${event.trace_id}`,
    );
    for (const batch of trace.batches ?? trace.resourceSpans ?? [])
      for (const scope of batch.scopeSpans ??
        batch.instrumentationLibrarySpans ??
        [])
        spans += (scope.spans ?? []).length;
  }
  return {
    coveredRoutes: covered,
    routeStatusSeries: series.map((s) => ({
      route: s.metric.route,
      status: s.metric.status,
      count: Number(s.value[1]),
    })),
    logObserved: Boolean(event),
    traceObserved: spans > 0,
  };
}
