# Implementation plan — Native PostgreSQL without Supabase

- **Spec:** specs/009-native-postgresql.md
- **Status:** done
- **Created:** 2026-11-30

## Objective

Replace the local Supabase stack with standalone PostgreSQL 17 in Docker Compose. Keep the existing schema, authentication, telemetry and optional `DATABASE_URL` override/local fallback, with consistent configuration across application and operator commands.

## Context loaded

- **AGENTS.md files read:** `AGENTS.md`, `.docs/AGENTS.md`. No nested application/package instructions were found.
- **Context pack read:** `.docs/RULES.md`, `.docs/ARCHITECTURE.md`, `.docs/DEVELOPMENT.md`, `.docs/QA.md`, `.docs/OBSERVABILITY.md`.
- **Skills loaded:** `implement-me`, `feature-concept` (readiness pass only), `tdd` (configuration and operator seams).
- **Readiness result:** all 15 acceptance criteria are observable; Docker, an empty database and the current optional URL behavior have been confirmed by the user. No material requirements remain open. No UI or business-domain change requires design/product discovery.
- **Verified in code/config:**
  - Root `package.json` invokes Supabase before Compose and pins its CLI; the lockfile must be updated with removal.
  - `docker-compose.yml` already manages LGTM/Alloy and optional Mailpit; it has persistent monitoring volumes but no PostgreSQL service.
  - `drizzle.config.ts`, `DatabaseClient` and the SQL probes already use `postgresql://postgres:postgres@127.0.0.1:54322/postgres` as fallback.
  - `AppModule` uses the default working-directory-relative Nest environment loading; normal workspace commands do not explicitly load root `.env`.
  - `load-tests/config.mjs` hardcodes the URL; `run.mjs` uses it for the pool and isolated API. Cleanup already checks fixture ownership.
  - `.env.example` contains obsolete database aliases alongside unrelated application and monitoring settings.
  - `turbo.json` has no database environment declarations. Installed Turbo docs confirm strict filtering and that Turbo does not itself load `.env` files.
  - Installed Turbo documentation read: `docs/README.md` and `docs/crafting-your-repository/using-environment-variables.mdx` under the resolved root `node_modules/turbo` package. Read the configuration reference before modifying its relevant fields.
  - Read-only Docker inventory found this project's Supabase services running, with its database on host port 54322, plus the existing five Compose services. Docker Compose v5.5.1, Node v22.22.1 and npm 9.2.0 are available.
- **Target items not yet implemented:** standalone PostgreSQL, unified connection configuration, vendor removal, cutover instructions and the superseding ADR. No source or live infrastructure changes have been made during planning.

## Decisions carried from the spec

- Use the existing Docker Compose project with PostgreSQL 17, host binding `127.0.0.1:54322`, the existing development identity and a new named volume. Pin an available concrete official PostgreSQL 17 image after verification during implementation. ADR: `.adrs/0009-native-postgresql.md`.
- Start the new database empty and recreate the application schema using existing migrations. Stop only this project's old Supabase stack, preserving its volumes. No data import or automatic volume deletion. ADR: same record.
- Retain optional `DATABASE_URL` with precedence: exported value, root development `.env`, existing local fallback. Explicit invalid values must fail without switching targets or disclosing credentials. ADR: same record.
- Keep `pg`, Drizzle, migration history, authentication contracts, database telemetry and unrelated environment variables. Repository facts: existing API database adapter, migrations, Compose configuration and environment example.
- Retain historical specs and ADRs, clearly marking superseded infrastructure guidance; update current onboarding/QA documentation.

## Approach

First make the local database lifecycle independent of Supabase. Then align database connection selection at infrastructure/configuration boundaries and keep the local benchmark restricted to local targets. Finish removal, documentation and integration verification in the same change. Keep domain/application code and client UI unchanged.

Prefer a small shared configuration seam or existing launch/configuration facilities over a new workspace package. Preserve the Nest `tsc` metadata/watch workflow. Support both root and documented workspace entry points; ensure Turbo passes the required exported variables without broadly relaxing environment filtering. Keep default automated tests independent of a live database and developer secrets.

## Work breakdown (vertical slices)

### Slice 1 — Developers start a ready standalone database and retain its data

- **Files:** `docker-compose.yml`, root `package.json`, `package-lock.json`, `supabase/` removal coordinated with the cutover, initial cutover notes in `README.md`.
- **Behavior:** inspect project identifiers, stop the existing project-specific Supabase services using the installed CLI before removing it, and preserve all old volumes. Add official pinned PostgreSQL 17 with fixed local bootstrap defaults, loopback port binding, `pg_isready` health check and a dedicated volume. Make `infra:up` Compose-only with a documented bounded database readiness wait; keep `infra:down` volume-preserving.
- **Seam / test:** real Compose startup, database readiness/version, migration idempotency and stop/start persistence. These prove container and data lifecycle, not every authentication branch. Reuse existing migrations and SQL tools; avoid tests that merely assert YAML strings.
- **Verification:** `docker compose config --quiet`; `npm run infra:up`; PostgreSQL version/readiness query; `npm run db:migrate` twice; create one uniquely identified disposable record, run `infra:down`/`infra:up`, confirm it survives and remove only that record. Verify a controlled startup failure exits within the documented bound without stopping unrelated services or deleting volumes. Covers AC-1–4 and AC-14.

### Slice 2 — All database clients honor the same URL selection policy

- **Files:** `apps/api/src/app.module.ts`, `apps/api/src/auth/infrastructure/database.ts`, `drizzle.config.ts`, opt-in confirmation/password-reset SQL probes, focused configuration tests and the smallest necessary configuration/launch helper; `turbo.json` only for necessary environment forwarding/cache inputs.
- **Behavior:** explicitly locate the root development environment where needed. Preserve exported-value precedence, optional local fallback and Nest compilation/watch behavior. Validate explicit malformed/empty/unsupported URLs with sanitized failures; never silently use a fallback after an explicit connection failure. Do not change schema or transaction semantics.
- **Seam / test:** public configuration/command boundaries with temporary environment fixtures and child processes where working-directory behavior matters. Exercise fallback, file override, exported override and invalid input in red/green cycles. These catch connection-selection drift; real SQL probes cover connectivity separately. Existing default tests must not consume developer credentials or require a database.
- **Verification:** focused configuration tests; `npm run test -w api`; real migration and API connection using the local database; enabled SQL probes; inspect Turbo environment forwarding using the documented root workflow. Covers AC-5–9 and preserves AC-12.

### Slice 3 — The local load workflow follows the configured database safely

- **Files:** `load-tests/config.mjs`, `load-tests/run.mjs`, relevant `load-tests/test/*.test.mjs`, shared configuration seam if introduced.
- **Behavior:** replace the hardcoded URL with the same selection policy. Supply the effective URL to both runner and isolated API. Reject non-local database targets before seed/cleanup for both normal runs and cleanup-only commands. Preserve ownership validation, bounded workloads and cleanup. Avoid serializing connection credentials or raw driver errors into reports.
- **Seam / test:** configuration plus runner/cleanup entry points; verify local selection and remote-target rejection before database mutation, reusing existing ownership tests. These tests do not replace a real end-to-end smoke run.
- **Verification:** `npm run load:test`; `npm run load:smoke`; inspect the resulting report and fixture cleanup; confirm unrelated records remain intact. Full load and stress campaigns are outside this replacement's QA scope. Covers AC-10–12.

### Slice 4 — A clean checkout needs no Supabase configuration or dependency

- **Files:** `.env.example`, root dependency manifests, remaining `supabase/` files, `README.md`, `.docs/ARCHITECTURE.md`, `.docs/DEVELOPMENT.md`, `.docs/QA.md`, `.docs/OBSERVABILITY.md`, relevant load instructions, `.adrs/0009-native-postgresql.md` and a supersession note on historical infrastructure decisions as needed.
- **Behavior:** remove vendor-only dependencies/configuration and database aliases. Preserve JWT/email/client/monitoring settings. Explain new startup/readiness, migration, persistence, first cutover, legacy-volume recovery and root environment precedence. Historical references remain explicitly historical; active onboarding must work without Supabase.
- **Seam / test:** installed dependency tree, active-command inspection, scoped repository search, current docs compared with executed commands. This catches incomplete removal, not runtime behavior.
- **Verification:** full quality gates below; verify no executable Supabase dependency/config remains; review current documentation and run instructions against the replacement stack. Covers AC-8 and AC-13–15.

## Dependencies & additions

- Remove the root Supabase CLI and only transitive dependencies no longer needed by other packages.
- Add one pinned official PostgreSQL 17 container and one named database volume; retain all existing monitoring images and Mailpit profile.
- No replacement database driver, ORM, new workspace package, schema migration, client dependency or production service is planned.
- Use existing configuration capabilities and Node facilities where practical. Any unavoidable direct package addition must be justified in the delivery report.

## Risks, assumptions & follow-ups

- The live old database occupies 54322. Stop its project-specific stack before bringing up the replacement; inspect scope and preserve old volumes. Never stop unrelated Docker projects.
- The user permits an empty replacement database; old records will not appear in the new application. Recovery is possible only by deliberately returning to the old stack, not by attaching its volume to the new image.
- Root environment loading can affect existing email/telemetry settings. Exported process values must retain precedence; automated tests must remain isolated from local secrets. Do not print `.env` contents.
- Turbo strict filtering can drop exported values. Make the narrow documented adjustment and verify the root invocation as well as direct workspace commands.
- Image availability and existing readiness support must be checked before choosing the exact pin/command. No engine major upgrade or host port change is authorized by this plan.
- Restarting Compose for persistence verification briefly interrupts local monitoring. Preserve monitoring volumes and restore services after checks.
- The live telemetry verifier needs API traffic and scrape/evaluation time. Record actual results; report unavailable checks and precise causes without substituting assumptions.
- Deliberate follow-ups: production database provisioning, data import, pooling, administration UI, removal of legacy volumes and broad benchmark redesign remain outside scope.

## ADR candidates

- `.adrs/0009-native-postgresql.md`: replace the Supabase local lifecycle with standalone PostgreSQL, preserve optional URL behavior and migration history, and choose an empty cutover with volume-preserving recovery. Explicitly supersede the relevant local-infrastructure decisions in ADR 0001 without rewriting history.

## Quality checks (from QA.md)

- [x] Focused configuration and local-target tests run red before green at the seams above.
- [x] `npm run lint`
- [x] `npm run check-types`
- [x] `npm run test`
- [x] `npm run build` and confirm `apps/app/dist/` exists.
- [x] `npx prettier --check "**/*.{ts,tsx,md}"`, plus changed JSON/YAML/MJS formatting and standalone script lint where relevant.
- [x] `npm run load:test`
- [x] `docker compose config --quiet`
- [x] `npm run infra:up`, migrations twice, live database version/readiness and bounded failure check.
- [x] `npm run infra:down` / `npm run infra:up` persistence check with a disposable record.
- [x] `RUN_DB_PROBE=1 npm run test -w api`
- [x] `npm run load:smoke`
- [x] `npm run observability:verify` with API running and sufficient scrape time.
- [x] Existing database instrumentation tests remain passing. Alert fixtures were not rerun: no alert rules changed and live verification passed.
- [x] Inspect all diffs, Supabase removal and the dependency tree before delivery.

## Manual QA

1. Follow the one-time cutover on this checkout: old project services stop, old volumes remain, and the new database starts with no application users.
2. Start infrastructure without a Supabase executable; inspect the PostgreSQL service health and the unchanged monitoring endpoints.
3. Apply migrations twice, then exercise existing auth contracts through tests and the local smoke journey. Verify confirmation/reset SQL probes pass.
4. Check default URL behavior, root-file configuration and exported override from normal command entry points. Invalid explicit configuration must fail with sanitized output.
5. Create a uniquely identified temporary record, stop/start Compose, verify persistence and remove only that record. Confirm volumes remain present.
6. Inspect the existing Grafana database readiness/pool/query/transaction signals and the load report; no connection secrets should appear. Confirm normal fixture cleanup.

## Rollback

Revert this implementation's code/config/dependency changes using a separate revert change. Stop the replacement service without deleting its volume, restore the previous CLI/configuration and start the old project stack against its preserved volumes. Do not run two databases on 54322 simultaneously. New records written only to standalone PostgreSQL are not copied back automatically. Never delete volumes as part of rollback.

## Approval

- [x] Approved by the user on 2026-11-30: “execute o plano”. Scope includes the documented test seams, volume-preserving local infrastructure cutover and final commit/push.
- After approval and successful implementation/QA, execute the mandatory `commit-and-push` delivery workflow on the current branch with existing hooks enabled, including the new spec and plan. Inspect all pending changes first; do not force-push or rewrite history.

## Execution results — 2026-11-30

### Delivered behavior and files

- Standalone `postgres:17.12` now runs healthy on `127.0.0.1:54322`, with `postgres-data`, the existing initialization identity and bounded readiness. The project-specific old stack was stopped with its default backup behavior before uninstalling the CLI; its three legacy volumes remain present.
- Supabase configuration/snippet/generated local metadata were removed. npm removed eight packages, including the CLI and its no-longer-needed dependencies; no library dependency was added. `pg`, Drizzle and the entire migration history remain unchanged.
- API, Drizzle and opt-in probes use `scripts/database-config.cjs` / `.d.cts`; the load runner uses the same selector and forwards its value to the isolated API. Root `.env` loading, exported overrides, fallback, sanitized invalid configuration and remote load-target rejection are implemented. Default tests ignore the developer environment file.
- Updated files are the infrastructure/manifests, root environment example and Turbo/ESLint configuration, API composition/database/probes, load configuration/runner/tests, README, current engineering/QA/observability docs, historical ADR supersession notes, ADR 0009, this plan and spec 009. The new configuration test uses literal expected URLs and temporary environment files without a live database.
- Obsolete database aliases were also removed from the ignored local `.env`; its existing `DATABASE_URL` and all unrelated values were preserved. This private file is not committed.

### Quality evidence

| Check                                                      | Result                                                                                                                                                    |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`                                             | Pass after removing obsolete ESLint suppression comments made unnecessary by explicit Turbo declarations.                                                 |
| `npm run check-types`                                      | Pass for API, client and shared UI.                                                                                                                       |
| `npm run test`                                             | Pass: 87 API tests and 56 client tests; six live SQL probes skipped by default as intended.                                                               |
| `npm run build`                                            | Pass for API and client; `apps/app/dist/` present.                                                                                                        |
| `npm run load:test`                                        | Pass: 12 tests, including fallback, file/export precedence, invalid URLs and local-target policy.                                                         |
| Explicit local `RUN_DB_PROBE=1 npm run test -w api`        | Pass: 93 API tests, including all six SQL probes.                                                                                                         |
| `npx prettier --check "**/*.{ts,tsx,md}"`                  | Pass; changed CJS/CTS/MJS/JSON/YAML files also checked.                                                                                                   |
| Standalone operator/config ESLint                          | Pass with zero warnings.                                                                                                                                  |
| `docker compose config --quiet`                            | Pass.                                                                                                                                                     |
| PostgreSQL startup/version and local migrations twice      | Pass: PostgreSQL 17.12; zero initial users; second migration preserves schema/data.                                                                       |
| Stop/start persistence                                     | Pass twice; the disposable user survives and monitoring/legacy volumes remain present.                                                                    |
| Isolated port-collision startup                            | Refused in 0.3 seconds; existing database owner and data untouched; temporary test project removed.                                                       |
| Root `npm run dev -- --filter=api` with exported local URL | Pass: API returns Hello World and database readiness is 1 despite the hosted root-file URL, proving exported forwarding/precedence.                       |
| Local `npm run load:smoke`                                 | Pass: completed, 20 API requests, one journey, all seven routes observed; one owned user and six captured messages cleaned.                               |
| Remote load run and cleanup commands                       | Both refuse the target before workflow execution with sanitized output.                                                                                   |
| Wrong local credentials                                    | Fail as expected; diagnostics and generated report contain neither synthetic credentials nor raw PostgreSQL authentication errors.                        |
| `npm run observability:verify`                             | Pass after the final infrastructure restart: 88 panel queries, 39 content panels, saved provisioning, healthy API scrape and seven evaluated alert rules. |
| Dependency/removal inspection                              | No installed Supabase package or active vendor configuration; references remain only in historical/cutover material and an unrelated skill example.       |
| `git diff --check` / ignore inspection                     | Pass; private environment, dependencies, compiled output and load reports remain ignored.                                                                 |

Full load/stress campaigns, browser E2E and alert fixture reruns were not performed: no UI, workload-profile or alert-rule changes require them. Existing API/client contract suites and one real smoke journey cover the affected behavior.

### Findings, corrections and operator notes

- **Migration-target incident:** the first two migration invocations honored the pre-existing root `.env` hosted connection and returned success before the verification query against the new local database exposed the mismatch. There is no before/after evidence establishing whether those invocations applied any previously unapplied remote migration. The user was informed; no speculative remote rollback was attempted. All subsequent live database validation/mutation explicitly selected the local URL. The original configured URL was preserved.
- A stale load lock belonged to a process that no longer existed. It was renamed to a private backup rather than discarded, then the smoke was retried.
- The first smoke retry exposed an old stopped Mailpit container attached to a deleted Compose network. `infra:down` now includes the existing `load-test` profile, removing that lifecycle defect while preserving named volumes. The full stop/start persistence check and smoke then passed.
- The unrelated persistence sentinel survived load cleanup, and zero load users remained. Only that sentinel was subsequently deleted. Generated successful and intentional-failure reports remain private under ignored `output/load-tests/`.
- After live checks, the API watcher started solely for this task was stopped. The new PostgreSQL/monitoring stack remains available; Mailpit remains an optional local capture service. Re-run the README commands for manual operation; use an explicit local URL if preserving a hosted root configuration.

### Delivery

Implementation and QA are complete. Commit/push follow the mandatory `commit-and-push` skill with all diffs inspected, hooks enabled and no history rewriting. Final SHA/push outcome is reported to the user after execution.
