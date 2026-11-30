import { test } from "node:test";
import assert from "node:assert/strict";
import { summarize } from "../report.mjs";
test("API results exclude helpers and preserve insufficient samples and real failures", () => {
  const summary = {
    metrics: {
      api_requests: { values: { count: 10 } },
      http_reqs: { values: { count: 35 } },
      "api_positive_samples{endpoint:/}": { values: { count: 2 } },
      "api_positive_duration{endpoint:/}": {
        values: { med: 8, "p(95)": 12, "p(99)": 15, max: 16 },
        thresholds: { "p(95)<10": { ok: false } },
      },
    },
  };
  const report = summarize(summary, "load", 2);
  assert.equal(report.apiRps, 5);
  assert.equal(report.httpRequestsIncludingHelpers, 35);
  assert.equal(report.endpoints[0].p95Ms, 12);
  assert.equal(
    report.endpoints[0].performanceConclusion,
    "insufficient-samples",
  );
  assert.equal(report.failedThresholds.length, 1);
});
