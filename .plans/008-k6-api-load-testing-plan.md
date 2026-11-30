# Implementation plan — k6 API load testing

- **Spec:** `specs/008-k6-api-load-testing.md`
- **Status:** approved
- **Created:** 2026-11-28

## Objective

Generate real request/dependency telemetry across all seven existing API endpoints and execute reproducible k6 smoke, load and stress profiles. Deliver measured throughput, per-endpoint latency/errors, coverage evidence and a Grafana link for the exact test window, with isolated synthetic accounts and locally captured email.

## Context loaded

- **AGENTS.md files read:** root `AGENTS.md` and `.docs/AGENTS.md`; repository search found no nested application instructions.
- **Context pack:** `.docs/ARCHITECTURE.md` (from spec 007 delivery), `.docs/DEVELOPMENT.md`, `.docs/RULES.md`, `.docs/QA.md`, `.docs/BUSINESS.md`, `.docs/OBSERVABILITY.md`; spec 007 and its implementation record remain relevant. No React/component changes are planned.
- **Skills:** `create-spec` delegates the new spec to `feature-concept`; `implement-me` governs the concrete plan/approval/implementation workflow. Use `tdd` for the proposed runner and contract seams after approval.
- **Code/config verified:** all auth controllers and relevant use cases, token/session rules, email factory/SMTP adapter, schema/FKs, API bootstrap, package scripts, Docker Compose, Alloy pipeline and Supabase SMTP settings.
- **Live evidence:** repository initially clean; API `GET /` returns 200; local API telemetry reports effective provider `console`; existing LGTM/Alloy and local Supabase containers are running. Local k6 executable and k6 Docker image are absent. The API hardcodes port 3000; metrics port and telemetry environment/instance already support configuration. Supabase Inbucket's UI is exposed but its SMTP port is not, so it cannot be assumed to be the API's SMTP sink.
- **Primary references reviewed:** official Grafana k6 scenarios/ramping-VUs/thresholds/expected-status/remote-write documentation and Mailpit SMTP/API/Docker documentation. Mailpit supports accepting dummy SMTP credentials over a local connection; no production email adapter change is necessary.
- **Not implemented:** k6 scripts, isolated runner, local Mailpit profile, ephemeral scrape targets, test profiles, data cleanup, reports or actual load execution. This planning stage has not created accounts, sent email or run a benchmark.

## Decisions carried from the spec

- Cover the actual seven endpoint contracts, including valid successful confirmation and password-reset operations. Do not populate the dashboard primarily by replaying invalid tokens or malformed requests.
- Use one fresh synthetic identity per journey. Obtain confirmation/reset tokens from that identity's real locally captured emails, and obtain JWTs from API responses. Preserve bcrypt cost, token expiry, recovery cooldown and last-login/session-version behavior.
- Keep the current API on port 3000 running. Add a configurable API port with default 3000; the owned load instance uses 3001, metrics 9465, environment `load-test` and instance `k6-api`. Its PostgreSQL is the existing local test database, so database/host contention remains part of the test and must be reported.
- Direct the isolated API's existing SMTP adapter to dedicated local Mailpit with dummy credentials. Do not use external Mailtrap/Resend delivery, scrape console output, seed raw tokens directly in SQL or add diagnostic token endpoints.
- Use the existing Alloy/LGTM stack. Discover a temporary load-target descriptor only while the owned API is running; keep no permanently down optional scrape target. Store test results/runtime descriptors outside Git.
- Measure API requests separately from Mailpit polling, readiness and cleanup. Keep endpoint/case/profile names bounded; omit raw URL/VU/iteration identity tags and never export passwords, tokens, recipient addresses or message IDs.
- Run bounded profiles sequentially after implementation approval. Proposed defaults are reviewed below; observed stress threshold failures are findings, not reasons to weaken checks or claim success.

## Approach

Add test tooling under `load-tests/`, using pinned Docker k6 and Mailpit versions resolved and verified during implementation. A Node runner builds/starts an owned API process with explicit local settings, arranges active-target discovery, invokes k6 and produces a report. The same API implementation and PostgreSQL schema serve requests; only runtime port selection changes in application bootstrap. The runner owns its processes, generated-account namespace and runtime files, and must terminate/clean them through a `finally` path even after failed thresholds or cancellation.

## Work breakdown (vertical slices)

### Slice 1 — Local isolated harness starts and stops predictably

- **Files:** `apps/api/src/main.ts` and a small runtime-port helper/test if useful; `docker-compose.yml`; `monitoring/alloy.alloy`; an ignored runtime target directory; new `load-tests/run.mjs` and shared runner/config helpers; root scripts and ignore rules.
- **Behavior:** default API behavior stays on 3000; runner chooses 3001/9465 and refuses occupied ports rather than killing an existing process. It explicitly sets local DB, SMTP, JWT and telemetry configuration, starts only owned processes and waits for readiness. Add a profile-scoped local Mailpit service. Extend Alloy with file discovery plus a separate scrape component for descriptors that exist only during an active run.
- **Seam / test:** pure configuration/argument boundaries plus a child-process/temporary-files lifecycle seam. Catch invalid ports/profiles, accidental remote targets, bad cleanup scope, startup failure, interruption and stale discovery files. Existing HTTP regression tests catch default-port/bootstrap regressions.
- **Verification:** installed TypeScript/lint/tests/build; Compose configuration validation and actual Alloy-image validation. Prove that an empty discovery directory yields no optional down target; prove occupied test ports do not stop the current API.

### Slice 2 — One genuine journey succeeds through all endpoints

- **Files:** new `load-tests/k6/api.k6.js`, bounded mailbox helper and profile/contract modules; runner smoke path and result schema.
- **Journey:** `GET /`; sign up a unique `.invalid` identity; poll its confirmation email with a deadline; confirm account; sign in; validate the resulting session; request password recovery; poll the matching reset email; reset once with the real token; verify the earlier session is rejected; sign in with the new password and validate the new session. Do not visit the token-bearing frontend URLs.
- **Failure mix:** add a small explicitly tagged selection of validation, invalid-credentials/unauthenticated, duplicate-registration or replay cases. Their exact expected statuses are separate from unexpected API errors. Each journey follows its own account and latest JWT, preventing artificial cross-VU last-login races.
- **Seam / test:** mailbox parsing/filtering/deadline behavior, fixed expected-status contracts, fake server fixtures and the real 1-VU k6 smoke. Require a successful request to every endpoint; a run with missing success coverage fails. Helper failures remain distinguishable from API latency/errors.
- **Verification:** `k6 inspect`/supported script validation with the selected pinned image, helper tests and an actual smoke run after approval. Confirm all seven success counters and actual password/session effects rather than accepting HTTP 202 as proof of dispatch.

### Slice 3 — Controlled load and stress produce useful measurements

- **Files:** profile configuration, k6 thresholds/summary output, runner report handling, root CLI scripts; a scoped cleanup helper and report location under ignored output.
- **Profiles proposed for approval:** commands `load:smoke`, `load:run`, and `load:stress`, respectively; none exists yet.

| Profile | Workload                                                            | Bound                                                     |
| ------- | ------------------------------------------------------------------- | --------------------------------------------------------- |
| Smoke   | 1 VU, one complete successful journey plus selected expected errors | Per-request/mailbox deadlines and a short overall timeout |
| Load    | Ramp to 2 VUs in 1m, 5 in 2m, 10 in 2m, then 0 in 1m                | Approximately 6 minutes, plus bounded startup/drain       |
| Stress  | Ramp to 5 VUs in 1m, 10 in 2m, 20 in 2m, 30 in 4m, then 0 in 1m     | Approximately 10 minutes, plus bounded startup/drain      |

- **Thresholds:** smoke requires complete functional success/coverage; load initially targets API unexpected-error rate below 1%, at least 99% contract checks, successful-request p95 below 2 seconds and p99 below 5 seconds per endpoint. Show fewer than 20 successful observations as insufficient for a performance conclusion. Stress reports the same diagnostic budgets and uses delayed severe-degradation aborts: unexpected API failure fraction above 20% or positive-response p95 above 10 seconds, evaluated after a two-minute observation delay. Report these as initial local test expectations, not contractual SLOs. Rate thresholds are cumulative k6 metrics, not an invented rolling-window guarantee. Keep request/mailbox deadlines and graceful ramp-down bounded.
- **Isolation/metrics:** tag API versus mailbox/control traffic explicitly. k6's top-level HTTP statistics include helper traffic, so the benchmark report must use API-filtered submetrics and per-endpoint counts. Remove dynamic URL/identity system tags. Optionally export k6 aggregate statistics to local Mimir with the matching tenant; use supported trend-stat output unless native histogram ingestion is explicitly verified.
- **Data:** all application records are created through HTTP. A generated run namespace identifies only synthetic accounts from that execution; cleanup uses a private manifest of exact owned IDs/identities with parameterized local SQL and FK cascades, never broad table deletion or deletion by a loose prefix alone. Persist/validate ownership before destructive cleanup so aborted runs remain identifiable. Default cleanup removes synthetic business/email data while preserving telemetry and redacted summaries. An explicit retention option may retain run data, with an equally scoped later cleanup command. Never require weakening authentication settings to increase volume.
- **Seam / test:** profile/threshold configuration, safe namespace cleanup and report aggregation from controlled known data; actual smoke/load/stress executions. On any threshold failure preserve the real nonzero exit status and measurements while still running teardown. Do not claim a request count or supported capacity before measurement.
- **Verification:** finish smoke first, then load and stress sequentially. Record actual stage/concurrency, completed/interrupted journeys, per-endpoint successful/expected/unexpected counts, p50/p95/p99, observed throughput, k6 exit reason and cleanup outcome. Inspect current API reachability before/after; do not treat the isolated instance as isolation from shared CPU/PostgreSQL contention.

### Slice 4 — Existing Grafana dashboard proves ingestion and the run is repeatable

- **Files:** new `.docs/LOAD_TESTING.md`, ADR `.adrs/0009-k6-load-testing.md`, relevant architecture/QA/observability docs, README and `.env.example` only for real settings introduced; spec/plan delivery records.
- **Behavior:** retain enough drain time for a final 15-second scrape and asynchronous exports. Then remove the temporary target before stopping the owned API. Produce a dashboard URL scoped to `load-test` / `k6-api` and the measured start/end time so post-run health/stale states are not misread. Verify request counters for all seven routes, email/database activity and an actual correlated trace in existing LGTM sources.
- **Seam / test:** connected Grafana/API queries independent of the k6 summary. Compare endpoint traffic increments with completed coverage and disclose scrape-rate estimates versus exact k6 counts. Confirm no unexpected target remains registered and no unrelated account/process/volume was changed.
- **Verification:** actual PromQL/LogQL/Tempo evidence, saved redacted report and operating instructions. Any UI change to the existing dashboard needs a demonstrated operational need; a new custom frontend is not planned.

## Dependencies & additions

- Pinned official k6 Docker image, or a documented compatible native k6 override; k6 is not an npm runtime dependency. Docker fallback initially supports the current Linux environment with host networking for loopback-only targets.
- Pinned Mailpit Docker image and its existing local HTTP API/SMTP protocol; no outbound relay configured. Resolve exact versions during implementation instead of silently using `latest`.
- Existing Node tooling, `pg`, SMTP adapter and LGTM stack; avoid new API runtime dependencies unless a verified requirement demands one. Pure helper tests can use the installed test tools or Node's test runner where appropriate.
- Application bootstrap supports a configurable port, retaining 3000 by default. No public route, database schema, password cost or auth rule changes are planned.

## Risks, assumptions & follow-ups

- Bcrypt cost 12 plus PostgreSQL/email work can saturate a developer machine; this is an intended measurement. Report actual hardware/concurrency and use bounded ramps/abort conditions. Higher-intensity/long-duration tests require an explicit operator command, not a background traffic daemon.
- A fresh identity per journey avoids token replay and recovery cooldown artifacts but creates data. Ownership markers and cleanup need tests before the first run; an interrupted run must remain identifiable for later cleanup.
- Mailbox timing can limit achieved throughput. Keep mailbox metrics separate, bound polling and report helper bottlenecks rather than attributing them to the API. No claim of unlimited capacity or guaranteed request volume is made.
- The isolated API process shares the current host/database; existing development requests can experience resource contention. No existing API process will be killed or reconfigured.
- Raw tokens/passwords/mail contents must remain confined to local process memory/Mailpit; k6 reports, exported metrics and committed files must not contain them. Sensitive runtime artifacts are ignored and scoped cleanup must preserve unrelated local messages.
- Root `.env` and the API's working-directory `.env` behave differently today. The runner supplies explicit settings; do not depend on accidental credential inheritance.
- Existing observability telemetry remains after cleanup subject to backend retention. Native high-fidelity k6 histograms and a dedicated k6 dashboard are optional follow-ups unless verified needed for the requested existing API dashboard.

## ADR candidate

ADR 0009 (`.adrs/0009-k6-load-testing.md`): use real HTTP journeys plus local mailbox capture; separate load instance and active-only scraping; bounded profiles, expected-error classification, measurement limitations and ownership-scoped data lifecycle.

## Quality checks

- [ ] `npm run lint`
- [ ] `npm run check-types`
- [ ] `npm run test`
- [ ] `npm run build`
- [ ] Focused runner/mailbox/profile/cleanup behavior tests at the proposed seams
- [ ] Changed-file formatting; ESLint configuration for k6 globals/imports limited to load-test files
- [ ] `docker compose config --quiet` and actual Alloy configuration validation
- [ ] Existing `npm run observability:test-alerts` and `npm run observability:verify`
- [ ] New supported k6 validation/smoke/load/stress commands created and executed after approval
- [ ] Actual per-route Grafana evidence and redacted load-test report

If Turborepo configuration/commands must change, resolve the installed package and read its bundled documentation before editing, as root `AGENTS.md` requires. Direct uncached operator scripts are sufficient unless implementation proves otherwise.

## Manual QA

1. Verify the current API, local PostgreSQL and LGTM; build the API and start only the profile-scoped Mailpit plus the owned load process. Confirm default API remains reachable.
2. Run smoke and inspect the entire successful seven-endpoint journey, mailbox deadlines and password/session checks. Inspect namespace cleanup before increasing concurrency.
3. Run load, then stress with the proposed bounds. Preserve real failed thresholds and test-generator limitations in the report.
4. Open the generated Grafana time-window URL; verify traffic on every endpoint, HTTP distributions, database/email/runtime activity, Loki events and a correlated Tempo trace.
5. Check removal of active target, owned process shutdown and run-scoped account/message cleanup; test optional retention/later cleanup and interruption handling with isolated fixtures.

## Rollback

Stop only the owned k6/API process; remove the run's discovery descriptor and generated accounts/messages through scoped cleanup. Revert load tooling, optional Mailpit service/discovery additions and port configuration if desired. Preserve PostgreSQL/LGTM volumes and unrelated local data. Previously ingested telemetry is governed by retention; no destructive database reset is part of rollback.

## Approval

- [x] User approved the concrete implementation plan, test seams and bounded local smoke/load/stress execution on 2026-11-28: “pode”.

Explicit implementation and bounded run approval received. No further approval is required for the agreed scope.
