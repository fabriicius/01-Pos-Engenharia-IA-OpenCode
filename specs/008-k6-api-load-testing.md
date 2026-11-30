# k6 API Load Testing and Observability Data

- **Spec:** 008-k6-api-load-testing
- **Status:** ready-for-implementation
- **Created:** 2026-11-28
- **Last updated:** 2026-11-28
- **Source:** user prompt: “Precisamos gerar dados da nossa API para enriquecer a dash de observabilidade. Vamos utilizar a ferramenta K6 para estressar os endpoints da nossa API, visando ter uma grande massa de dados e também aproveitar para fazer testes de carga. Precisamos estressar todos os endpoints atuais.” Repository inspection and official k6/Mailpit documentation inform the design; the user explicitly approved the concrete plan and bounded local execution with “pode” on 2026-11-28.

## Problem & motivation

The observability dashboard from spec 007 has real instrumentation but no repeatable representative workload across all current endpoints. Ad hoc malformed requests produce rejections without exercising account confirmation, valid sessions, password recovery or successful resets. The maintainer needs reproducible load that produces real HTTP/database/email telemetry and reports measured throughput, latency and failure behavior without confusing expected auth rejections with API defects or disrupting an existing account's session.

## Goals / non-goals

- **Goals:** exercise successful behavior on all seven current endpoints with k6; provide smoke, load and stress profiles; generate enough traffic to make the existing dashboard useful; report aggregate and per-endpoint measurements with honest sample counts; keep external email and ordinary users outside the fixture lifecycle.
- **Non-goals:** claim production capacity from a local machine, promise a fixed number of requests regardless of hardware, define contractual SLOs, or replace correctness tests with performance tests.
- **Explicitly out of scope:** distributed/cloud load generation, browser tests, test traffic against arbitrary production/staging hosts, new business endpoints, authentication bypasses, SQL-seeded confirmation/reset tokens, production inbox delivery, and synthetic injection of API metrics into Mimir.

## Users & jobs to be done

- The maintainer runs a short smoke check before generating a larger volume of dashboard data.
- The developer runs a repeatable workload, inspects latency/throughput/errors per endpoint and follows generated logs/traces to a bottleneck.
- The operator compares normal load with a bounded stress ramp, retaining a report of what actually happened, including breaches and aborted runs.

## Domain model & vocabulary

- **Run:** a uniquely identified, local execution with a profile, start/end times, configuration, test instance and output directory.
- **Journey:** one virtual user's complete account lifecycle with a fresh identity for that iteration. An identity is never shared concurrently across VUs.
- **API request:** HTTP to one of the seven current product endpoints; mailbox polling and orchestration probes are helper traffic, measured separately.
- **Expected rejection:** a deliberate contract probe with an exact expected status/body class. It is counted separately from successful API requests and unexpected failures.
- **Business completion:** a real observed lifecycle transition. Password-recovery HTTP 202 alone does not prove that a reset email exists; successful SMTP acceptance is not proof of external inbox delivery.
- **Load instance:** a separately started API process, default HTTP port 3001 and metrics port 9465, labeled `environment="load-test"`, `instance="k6-api"`. The existing API remains on 3000/9464.
- **Fixture ownership:** exact synthetic recipient identities belonging to this run. Existing users, sessions, messages and unrelated database rows are never fixture data.

## Scope in code

- **[current]** Nest API, real PostgreSQL schema and authentication semantics; implemented request/database/email observability from 007; existing dashboard and Alloy OTLP path.
- **[target]** `load-tests/k6/`: k6 journey, bounded helpers, smoke/load/stress options, expected-response classification, tagged metrics and safe summary output.
- **[target]** a local Node orchestration entry point under `load-tests/`: preflight, pinned Docker k6/Mailpit lifecycle, isolated API process, ephemeral scrape discovery, ownership-aware fixture cleanup and result finalization.
- **[target]** `apps/api/src/main.ts`: configurable validated HTTP `PORT` with existing default 3000; preserve TypeScript/decorator-compatible build/start conventions.
- **[target]** `monitoring/alloy.alloy` and Compose mounts: discover an ignored runtime directory of active load-instance scrape targets; preserve the ordinary API scrape and all existing provisioning.
- **[target]** root npm scripts, `.gitignore`, documented example settings if needed, `.docs/LOAD_TESTING.md`, `.docs/ARCHITECTURE.md`, `.docs/QA.md`, `.docs/OBSERVABILITY.md`, README and `.adrs/0009-k6-load-testing.md`.
- **[current, preserved]** domain behavior, token generation/claiming, session versioning, recovery cooldown, API response contracts, SQL schema and normal email configuration.

## Behavior

### Happy path

1. The maintainer invokes the documented smoke, load or stress command. The runner validates the selected profile/intensity, required Docker/build/database access, available ports and local telemetry path before generating load.
2. The runner starts a dedicated pinned Mailpit instance with local-only HTTP/SMTP bindings and no outbound relay, then starts the built API with its own port, synthetic SMTP credentials and test labels. The existing API process and its environment are not modified.
3. Mailpit accepts the dummy SMTP credentials through its documented local-testing options. The existing Mailtrap SMTP adapter sends only to this capture service; there is no need to add a testing email adapter to the application.
4. When the isolated API and its metrics listener are ready, the runner publishes an ephemeral file-discovery target for Alloy and waits for at least one successful collection. All API requests use the real public HTTP interfaces.
5. Each VU iteration creates a unique synthetic address, executes the successful journey below and runs a bounded selection of explicit expected-rejection probes. Fresh identities preserve one-time-token and cooldown semantics without sleeping for 60 seconds or weakening business rules.
6. k6 ramps according to the selected profile, checks status and required response shapes, and records API-only metrics separately from mailbox/helper activity. Request latency excludes Mailpit polling time; journey duration and helper latency remain visible as separate measurements.
7. The runner saves an ignored machine-readable summary plus a concise readable report with run configuration, exact traffic/time interval, per-route counts/latency/failures, fixture counts, abort/breach classification and dashboard link filtered to the load instance.
8. After allowing telemetry export/scrape to settle, the runner verifies generated route/status series, one structured event and a correlated trace through the existing backends. It removes the discovery target before stopping the API, cleans only owned fixtures by default, and exits with the original benchmark outcome.

### Endpoint inventory and journey

| Method and endpoint                 | Successful traffic                                                                           | Deliberate rejection coverage                                                                                      |
| ----------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `GET /`                             | 200 and the existing hello-world shape                                                       | No fabricated rejection needed.                                                                                    |
| `POST /api/v1/auth/sign-up`         | 201 for a unique synthetic account with valid matching passwords                             | Controlled 400 validation and 409 duplicate of this journey's own account.                                         |
| `POST /api/v1/auth/confirm-account` | 200 using the actual fresh confirmation token extracted from this recipient's captured email | Controlled 410 replay after successful consumption.                                                                |
| `POST /api/v1/auth/sign-in`         | 200 with the active account/current password; capture the returned Bearer token              | Controlled 401 wrong password; 403 may be checked before this journey confirms its own pending account.            |
| `GET /api/v1/auth/me`               | 200 with the newest token; validate the current session shape                                | Controlled 401 with no token and with a token invalidated by this journey's later login/reset.                     |
| `POST /api/v1/auth/forgot-password` | 202 for the active account, followed by finding the actual fresh reset email                 | Controlled 400 malformed email; an optional repeated 202 checks cooldown without treating it as a second dispatch. |
| `POST /api/v1/auth/reset-password`  | 200 with the fresh captured reset token and valid new matching password                      | Controlled 410 replay after consumption; malformed payload 400.                                                    |

The journey requests the root, signs up, finds the confirmation message, confirms, validates its confirmation-issued session, signs in, validates the latest session, requests recovery, finds the reset message, resets the password, checks rejection of the old session, signs in using the new password and validates the new session. Assert token-bearing response shapes before continuing; never fabricate a token or continue dependent positive steps with missing data. Sample additional expected-error probes every fifth journey by default so they enrich the dashboard without dominating the successful workload. The smoke profile executes each probe at least once.

### Proposed profiles and thresholds

These initial local profiles and budgets were approved with `.plans/008-k6-api-load-testing-plan.md`; they are test defaults, not capacity claims. Use k6's closed VU model so a slower system reduces achieved request rate instead of creating an unbounded queue. A one-second think time follows each completed journey; helper polling has bounded independent waits.

| Profile | Default schedule                                                           | Purpose                                                                             |
| ------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Smoke   | 1 VU, 1 full journey, bounded overall timeout                              | Prove every positive endpoint, token/mailbox flow and error classifier before load. |
| Load    | Ramp to 2 VUs in 1m, 5 in 2m, 10 in 2m, then 0 in 1m; 6m total             | Repeatable baseline and substantial dashboard activity.                             |
| Stress  | Ramp to 5 VUs in 1m, 10 in 2m, 20 in 2m, 30 in 4m, then 0 in 1m; 10m total | Observe degradation and recovery while respecting local bounds.                     |

Allow explicit overrides for stage scale/duration and a bounded maximum VU ceiling, validating them before startup and recording the effective values. A smoke failure blocks automatic escalation. By default, do not silently repeat a finished profile to achieve a fictional target sample size.

- **Smoke correctness:** all required positive/probe checks pass, every endpoint has at least one successful response, and helper operations complete within their deadlines.
- **Load correctness/performance:** API-only unexpected failure rate below 1%, exact contract checks at least 99%, positive-response p95 below 2 seconds and p99 below 5 seconds per endpoint. These are initial test budgets; report their measured values and failed thresholds, not only a global pass/fail.
- **Stress:** retain the same budget measurements to identify breach points, but do not claim the system passed when a budget is exceeded. A breached performance threshold produces a benchmark finding/nonzero outcome, not an assertion that the runner is broken.
- **Abort limits:** enforce HTTP request timeouts, bounded Mailpit polling, maximum run/graceful-stop durations and delayed severe-degradation abort thresholds. Proposed emergency threshold: unexpected API failure fraction above 20% or API positive-response p95 above 10 seconds after a two-minute observation delay; earlier setup/mailbox failures stop dependent journeys and are classified separately. Record configured delays and cumulative-threshold limitations.
- **Sample sufficiency:** show counts alongside percentiles. Fewer than 20 positive observations for any endpoint makes that endpoint's performance conclusion insufficient, even if an aggregate threshold passes; smoke is a contract check and is exempt from a performance conclusion.

### Edge cases & failure modes

- **Empty / single / very large data:** smoke works against an empty migrated database by creating its own accounts. Unique run/VU/iteration identity ownership prevents collisions. No fixed minimum achieved RPS or fixture count is assumed; report actual totals and sample sufficiency. Mailbox message capacity and cleanup must keep the 10-minute default bounded.
- **Stale / missing / untrusted data:** accept confirmation/reset links only from the exact owned recipient and expected message type, with the expected application path. Never select a global “latest message” or an arbitrary existing account. Mailbox timeout/missing token is a setup/journey dependency failure, not API response latency. Missing observability data is reported, never replaced by injected synthetic metrics.
- **Duplicate submit / retries / concurrency / idempotency:** do not retry state-changing requests blindly after an ambiguous timeout. A VU owns a fresh account per iteration; no concurrent sign-in invalidates another VU's session. Confirmation/reset replay is only an explicit negative probe, not the positive load path. Recovery uses a fresh eligible identity rather than bypassing the cooldown.
- **Recoverable vs operator-only failures:** failed preflight exits before load. On cancellation, threshold abort or process failure, finalize available results and attempt target/process/fixture cleanup without hiding the original error. Cleanup failure reports exact remaining run ownership and a safe retry command. Never stop the normal API, reset a real account or delete infrastructure volumes.

### Loading, empty & offline states

This is a CLI workflow. Print English phase/status messages without passwords, tokens, recipients or message bodies. Show elapsed time/profile/VUs, final request totals and artifact paths. If Docker, PostgreSQL, Mailpit, Alloy or the isolated API is unavailable, identify that boundary and stop the dependent phase. A partial/aborted run remains a partial report; zero traffic or missing samples is never reported as successful performance validation.

## UX & accessibility

Not applicable to application component UI — this feature adds no frontend. Use readable CLI output, text labels rather than color-only status, documented commands and plain JSON/text artifacts. Provide the existing Grafana dashboard deep link with the actual run time range, `load-test` environment and `k6-api` instance. Do not modify the user's Grafana theme or ordinary API selection.

## Technical approach

- **Architecture and layer ownership:** keep k6 and orchestration outside application domain code. The only planned API behavior change is configurable HTTP binding with the existing default preserved. Use the compiled Nest entry point and current decorator metadata; avoid a `tsx` bootstrap. Own subprocesses/containers by the run and clean only those resources.
- **Public seam / interface:** k6 calls the actual seven HTTP interfaces. Node orchestration supplies validated local configuration and controls lifecycle; Mailpit's API is a bounded test helper, not a new API endpoint. Proposed commands are `load:smoke`, `load:run` and `load:stress`, to be implemented/documented rather than assumed present today.
- **Data flow, persistence, and source traceability:** real API traffic writes genuine account/token rows and emits existing 007 metrics/logs/traces. Mailpit captures real SMTP messages locally so k6 can consume one-time tokens. Per-run result metadata records tool/image versions, profile, actual interval and route-tagged measurements. Alloy receives an ephemeral load target through file discovery in ignored `monitoring/runtime/`; remove the target and allow discovery refresh before shutting down the isolated API. Keep ordinary API scraping intact and avoid permanently down test targets.
- **External boundaries and adapters:** pin supported Docker k6 and Mailpit versions during implementation; use existing PostgreSQL and LGTM. Mailpit has no SMTP relay configured. Its documented `MP_SMTP_AUTH_ACCEPT_ANY=true` and `MP_SMTP_AUTH_ALLOW_INSECURE=true` support dummy local credentials with the existing SMTP adapter. The load instance overrides email configuration explicitly, so root/API `.env` production credentials are not inherited for dispatch. Bind test control ports to localhost and reject non-local benchmark targets in this feature.
- **Security, privacy, and observability:** suppress k6 HTTP debug/payload dumping; avoid tokens/recipient/password/run IDs in metric tags. Disable raw URL, VU and iteration system tags; supply fixed request names for API and mailbox helpers so recipient/message identifiers never become metric names. Keep tags bounded to route/method/profile/traffic class/scenario; run ownership belongs in local metadata, not API telemetry cardinality. Exclude raw mailbox responses and fixture manifests from committed artifacts. A run may use the existing development database, but owned rows are isolated logically; shared database/host resource contention remains part of the recorded local-test limitation. Do not claim the separate process provides dedicated database capacity.
- **Migration, rollout, flag, and rollback:** no SQL migration, business rule bypass or automatic workload on application startup. Default cleanup deletes only exact owned users and their cascading confirmation/reset rows after the run; it does not erase already ingested telemetry. Offer an explicit retain-fixtures option for deliberate inspection/data retention, report its count and provide exact-manifest cleanup. Preserve a minimal private ownership manifest so interrupted runs can be cleaned; never issue a broad user deletion based only on a suffix/prefix. Rollback removes runner/discovery additions and restores the default bootstrap binding, preserving LGTM/database volumes and unrelated records.

### Results and interpretation

The readable/machine-readable outputs include profile, test versions, configured/effective stages, run interval, VUs, actual API RPS, total API requests and completed/failed journeys; helper request counts/failures separately; per-endpoint positive samples, expected rejections, unexpected failures, p50/p95/p99/max duration and thresholds; account/message creation/cleanup counts; telemetry verification outcome; termination reason and exit classification. Tag API and Mailpit targets distinctly and exclude helper traffic from API thresholds and performance conclusions even though k6's unfiltered builtin totals can include it. Save results under an ignored per-run directory. Do not commit raw benchmark JSON, local credentials or private manifests by default. Optional k6 client-metric remote write may complement the genuine API telemetry, using the explicit Mimir tenant and supported trend-stat series; native histogram support must not be assumed, and client-series export is never substituted for application signal verification.

## Decisions

- **D-1 — Real journeys cover all endpoints:** successful confirmation/reset traffic requires consuming real email tokens. Rejected: only hammering validation/410 paths or forging database/token state. ADR: yes. Verified by: all current auth controllers/use cases and token-claim repositories.
- **D-2 — One fresh identity per VU iteration:** preserves last-login-wins, one-time-token and recovery cooldown invariants. Rejected: a shared global user or disabling cooldown/version checks. ADR: yes. Verified by: `sign-in.use-case.ts`, `confirm-account.use-case.ts`, `forgot-password.use-case.ts`, `reset-password.use-case.ts`.
- **D-3 — Separate load API plus local Mailpit:** generate measured real SMTP behavior without changing the normal process/email provider. Rejected: external email blasts, stdout token scraping and a fake application email adapter. ADR: yes. Verified by: existing SMTP adapter/factory, configurable telemetry ports and official Mailpit SMTP options.
- **D-4 — Three bounded profiles:** smoke proves functionality; load supplies a comparable baseline; stress intentionally explores degradation. Rejected: unbounded infinite traffic and automatic stress during ordinary `npm test` or `npm run dev`. ADR: no. The user approved the stage/intensity defaults and bounded local execution with “pode” on 2026-11-28.
- **D-5 — Classify exact expected statuses per request:** a deliberate 401/410 is not an unexpected API failure, but a 401 in a positive sign-in remains a failed journey. Rejected: treating all 4xx as success globally. ADR: no. Verified by: official k6 per-request `responseCallback`/`expectedStatuses` behavior and existing HTTP contracts.
- **D-6 — API measurements exclude mailbox helpers:** otherwise token polling contaminates API RPS/latency/failure conclusions. Rejected: reporting unfiltered aggregate HTTP metrics as API performance. ADR: no. Verified by: k6 tagged metrics/threshold support and Mailpit helper boundary.
- **D-7 — Active-only file discovery for test scraping:** existing Alloy can collect the load instance without replacing the normal API target or retaining permanent down targets. Rejected: changing the normal API's labels/ports or leaving a static test scrape when no run exists. ADR: yes. Verified by: `monitoring/alloy.alloy` and `docker-compose.yml`.
- **D-8 — Exact ownership cleanup, optional retention:** generate telemetry without permanently accumulating fixture accounts by accident. Rejected: clearing `users`, deleting by loose email suffix or deleting unrelated mailbox contents. ADR: yes. Verified by: schema foreign keys cascade from owned users; the shared local database contains application records outside this test.
- **D-9 — Threshold breach is an experimental finding:** preserve nonzero exits and measured values for stress conclusions. Rejected: raising thresholds after seeing results merely to produce green output. ADR: no. Verified by: official k6 threshold/abort semantics.

## Test strategy & seams

- **Runner lifecycle seam:** fake controlled subprocess/network boundaries test preflight, override validation, port conflicts, ownership, cancellation, cleanup and exit propagation. Catch accidental external configuration and leftover targets/processes; miss actual Docker behavior. Source of truth: this spec's ownership/locality rules.
- **Journey/classification seam:** controlled HTTP/mailbox fixtures prove exact recipient/type matching, safe token extraction, current-session handling, no blind mutation retries and expected/unexpected status separation. Source of truth: current API contracts and message text builders.
- **Real smoke seam:** a complete live journey must produce a positive response on all seven routes using actual persisted users, real SMTP capture and one-time tokens. Catch adapter/runtime integration issues that mocks miss; report actual route/status coverage.
- **Metrics/report seam:** known API/helper inputs prove helper exclusion, route sample counts, percentile/breach reporting and secret-free artifacts. Validate that checks are connected to thresholds/exit status; k6 checks alone do not fail a run.
- **Live telemetry seam:** query the existing Grafana datasources for the test instance/time range and open at least one correlated request trace. This proves genuine application observations, not just k6's client counters. Existing observability/alert tests remain intact.
- **Regression seam:** repository lint/type checks/tests/build, Compose/Alloy validation and normal `GET /` behavior with default port before/after a run. No load/stress traffic runs implicitly in the standard test suite.

## Acceptance criteria

- [ ] AC-1 — Given the documented local prerequisites, when the smoke command runs, then k6 completes at least one valid journey and records a successful response on each of the seven inventory endpoints.
- [ ] AC-2 — Given confirmation and recovery emails are captured locally, when positive confirmation/reset steps execute, then they use fresh tokens from the exact owned recipient/type and do not seed or forge tokens.
- [ ] AC-3 — Given multiple VUs/iterations, when journeys overlap, then each owns a unique fresh account and successful session validation uses its latest token without another VU invalidating it.
- [ ] AC-4 — Given a successful reset, when the old session and the new password are checked, then the old session is rejected and sign-in/session validation with the new password succeeds.
- [ ] AC-5 — Given controlled validation/auth/token-replay probes, when responses are classified, then exact expected rejections are reported separately and the same rejection on a positive step fails its check/journey.
- [ ] AC-6 — Given recovery HTTP 202, when the journey continues, then it waits for the owned fresh reset message and fails on a bounded missing-message timeout instead of declaring email success from status alone.
- [ ] AC-7 — Given the default load/stress profiles, when executed, then they follow the documented bounded stage schedules and save effective overrides and achieved traffic rather than an assumed request volume.
- [ ] AC-8 — Given a failed smoke or invalid/non-local configuration, when escalation is attempted, then no load/stress traffic starts and the CLI reports the failed prerequisite.
- [ ] AC-9 — Given a performance/error budget breach, when k6 finishes or aborts, then the result preserves the measured breach, reason and nonzero outcome and distinguishes it from orchestration/helper failure.
- [ ] AC-10 — Given API requests plus Mailpit polling, when summary metrics are generated, then API RPS/failures/latency exclude helper traffic and each route reports counts and p50/p95/p99/max with insufficient-sample labeling.
- [ ] AC-11 — Given the normal API is already running, when a load run starts/stops, then it uses separate HTTP/metrics ports, test environment/instance labels and only owned subprocesses; normal API configuration/contracts remain unchanged.
- [ ] AC-12 — Given SMTP credentials exist in the developer's environment, when the load instance starts, then its explicit settings route all synthetic messages to local Mailpit with no outbound relay or external provider dispatch.
- [ ] AC-13 — Given an active test target, when Alloy discovers it, then real test-instance API metrics arrive in Mimir; after run shutdown, the discovery entry is removed without changing normal API scraping or leaving a permanent down test target.
- [ ] AC-14 — Given a completed run, when observability is verified, then the report links to the existing dashboard with its actual interval/test filters and proves generated route/status data, a structured event and a correlated trace.
- [ ] AC-15 — Given default cleanup, when the run ends, then only its exact owned users and dependent token rows/messages are removed, unrelated application data remains, and generated LGTM telemetry is retained according to backend policy.
- [ ] AC-16 — Given retention is explicitly selected or cleanup is interrupted, when results are finalized, then remaining owned fixture counts and an exact-manifest cleanup path are recorded without exposing credentials in readable output.
- [ ] AC-17 — Given cancellation, helper timeout, process failure or severe-load abort, when finalization runs, then it attempts owned target/process cleanup, saves partial results and does not hide the original benchmark/runner outcome.
- [ ] AC-18 — Given exported artifacts and metric tags, when inspected, then passwords, Bearer/confirmation/reset tokens, email content, raw mailbox responses and per-user/run tag values are absent from shareable output and private runtime/results files are ignored by git.
- [ ] AC-19 — Given a default API startup and the repository quality commands, when this feature is installed, then existing tests/contracts pass, default port 3000 remains usable and no load runs automatically during normal dev/test startup.
- [ ] AC-20 — Given delivery review, when the ADR and operating guide are read, then profiles, locality/shared-resource limits, thresholds, prerequisites, actual measured results, cleanup/retention, telemetry proof and all executed/skipped checks are documented honestly.

## Open questions & assumptions

None — the user explicitly approved `.plans/008-k6-api-load-testing-plan.md`, its profile/budget/cleanup defaults and bounded local smoke/load/stress execution with “pode” on 2026-11-28. The short feature-concept readiness pass found no material open decisions. Pinning/validating actual k6/Mailpit images and file-discovery syntax remains implementation verification, not an unresolved product question. Separate API/Mailpit processes still share the development host and, by default, local PostgreSQL; the approved reports must disclose that resource contention can affect the normal API despite process/fixture isolation.

## Handoff to implement-me

The short readiness pass is complete and the user approved the concrete plan and bounded local execution. Execute `.plans/008-k6-api-load-testing-plan.md` without requesting the same approval again. Implement vertical slices, prove smoke first, then run the agreed load/stress profiles, preserve findings and verify real dashboard data. Maintain every existing auth/privacy invariant from specs 001–007; use only owned identities, local SMTP capture and the existing telemetry path. Do not weaken tests, suppress breached thresholds, stop the normal API, change business cooldowns or claim a capacity limit that the measurements did not establish.
