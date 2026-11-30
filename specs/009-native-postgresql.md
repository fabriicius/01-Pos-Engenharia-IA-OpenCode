# Native PostgreSQL without Supabase

- **Spec:** 009-native-postgresql
- **Status:** ready-for-implementation
- **Created:** 2026-11-30
- **Last updated:** 2026-11-30
- **Source:** `/create-spec` request in the attached screenshot, followed by user decisions on 2026-11-30: use Docker, start with an empty database, and keep the existing `DATABASE_URL` behavior.

## Problem & motivation

[current] Developers must start a Supabase stack to obtain a local PostgreSQL database even though the API already accesses PostgreSQL directly through `pg` and Drizzle. Supabase adds a CLI dependency, services, configuration and onboarding instructions that the application does not need. Database configuration is also inconsistent: the API, migration configuration and SQL probes accept an environment override with a local fallback, while the load runner uses a hardcoded URL. Success means a clean checkout can run the existing application against standalone PostgreSQL through the existing infrastructure commands without installing or starting Supabase.

## Goals / non-goals

- **Goals:**
  - [target] Replace the local Supabase stack with standalone PostgreSQL in the existing Docker Compose project.
  - [target] Remove Supabase dependencies, executable integrations, configuration and obsolete database environment aliases.
  - [target] Keep `DATABASE_URL` as the only operator-facing database connection variable, preserving its optional override and existing local fallback.
  - [target] Keep the current schema, migrations, authentication contracts, observability and local load workflow working.
  - [target] Document a fresh-database cutover and update current development instructions.
- **Non-goals:**
  - Replace `pg`, Drizzle, the authentication implementation or the current database schema.
  - Make `DATABASE_URL` mandatory when the documented local default is sufficient.
  - Add database administration UI, pooling services, production hosting or a new secrets manager.
- **Explicitly out of scope:**
  - Copy existing Supabase data into the new database, backfill records or migrate Supabase-managed schemas.
  - Delete old database volumes or unrelated Docker resources automatically.
  - Remove JWT, email, client, Grafana or observability configuration unrelated to the database connection.
  - Rewrite historical specs and ADRs to pretend Supabase was never used.

## Users & jobs to be done

- Developers start, migrate, stop and restart the local infrastructure without a Supabase installation.
- Maintainers configure an alternate PostgreSQL connection using the existing `DATABASE_URL` override.
- QA operators run authentication SQL probes and local load smoke tests against the intended database without hidden, divergent connection settings.

## Domain model & vocabulary

- **Local PostgreSQL:** a PostgreSQL 17 container in this repository's Compose project, replacing the database previously provided by Supabase. The major version matches the current `supabase/config.toml` setting.
- **Effective database URL:** an explicitly exported `DATABASE_URL`, otherwise the repository development environment value, otherwise `postgresql://postgres:postgres@127.0.0.1:54322/postgres`. An explicit invalid value is an error, not a request to use the fallback.
- **Database bootstrap settings:** container-internal PostgreSQL initialization values for the local `postgres` user, password and database. These are local defaults in Compose, not additional operator-facing connection variables.
- **Application data:** the existing users, account-confirmation tokens, password-reset tokens and migration journal. Existing constraints, transaction behavior and session rules remain in force.
- Not applicable — no new expert, connector, task, knowledge or artifact concepts from `.docs/BUSINESS.md` are introduced.

## Scope in code

- **[current → target]** `docker-compose.yml`: add the standalone database service, health check, loopback port binding and dedicated persistent volume while preserving LGTM, Alloy and the Mailpit profile.
- **[current → target]** Root `package.json` and `package-lock.json`: remove the Supabase CLI and its now-unused transitive dependencies; change infrastructure scripts to Compose-only operation.
- **[current → target]** `supabase/`, including `config.toml`, `.gitignore` and the unused SQL snippet: remove obsolete vendor configuration and files. The current snippet is not part of the Drizzle migration history.
- **[current → target]** `.env.example`: retain one database URL and remove `POSTGRES_PASSWORD`, `DATABASE_URL_POOLED`, `POSTGRES_URL` and `PRISMA_DATABASE_URL` as operator-facing database inputs. Preserve unrelated settings. Document corresponding edits to ignored developer `.env` files without copying or committing their secrets.
- **[current → target]** `drizzle.config.ts`, `apps/api/src/auth/infrastructure/database.ts`, the two opt-in SQL probe files and `load-tests/config.mjs` / `load-tests/run.mjs`: align effective connection selection and environment loading. Touch launch/configuration seams only as needed; do not create a new package just for this change.
- **[current, retained]** `drizzle/`, authentication repositories and use cases, `pg` / Drizzle dependencies and database telemetry: retain their contracts and migration history.
- **[current → target]** `README.md`, `.docs/ARCHITECTURE.md`, `.docs/DEVELOPMENT.md`, `.docs/QA.md`, and relevant observability/load instructions: describe the new stack and cutover. Add an architectural decision record superseding the Supabase infrastructure decisions in ADR 0001. Historical references may remain when clearly identified as superseded history.

## Behavior

### Happy path

1. The developer installs dependencies and copies `.env.example` to `.env` as documented. No Supabase executable is required.
2. For an existing checkout, the developer stops this project's old Supabase services once using the documented cutover procedure before removing the CLI/configuration. Old volumes are left intact. A fresh checkout skips this step.
3. `npm run infra:up` starts standalone PostgreSQL and the existing default Compose services. PostgreSQL listens on `127.0.0.1:54322`, forwarding to container port 5432, and uses a new named volume. The command verifies database readiness with a bounded wait and fails if the database cannot become ready.
4. `npm run db:migrate` applies the existing Drizzle migrations to the effective database URL. The first local database starts empty; migrations recreate the application schema. Repeating the command does not recreate tables or lose records.
5. The API and opt-in database probes use the same connection-selection policy. Without an override, their local URL remains unchanged. Existing authentication and database telemetry work against the new database.
6. The local load runner uses the effective local URL for both its own SQL connection and the isolated API process, including cleanup. Its local-only target boundary remains in force.
7. `npm run infra:down` stops the Compose stack without deleting volumes. Restarting it preserves records in the new database volume.

### Edge cases & failure modes

- **Empty / single / very large data:** the accepted cutover starts with no application records. Normal migrations and application writes handle empty and populated databases; moving a large legacy dataset is out of scope.
- **Stale / missing / untrusted data:** missing `DATABASE_URL` uses the existing local fallback. An explicit empty, malformed, unsupported or unreachable URL must not silently connect elsewhere. Report the configuration or connection failure without echoing credentials. A persisted local volume must not be reinitialized because initialization defaults changed.
- **Duplicate submit / retries / concurrency / idempotency:** repeated `infra:up` reuses the Compose service and volume; migrations retain their existing journal-based idempotency. Keep current application transaction and token concurrency behavior. Infrastructure commands do not run migrations or reset data implicitly.
- **Recoverable vs operator-only failures:** Docker not running, a port collision, an unhealthy database or bad credentials stop the dependent operation with an actionable error. The developer corrects the boundary and retries. Do not kill unrelated containers, delete volumes, change ports silently or fall back from an explicit failing override.
- **Alternate database targets:** setting `DATABASE_URL` redirects API/migration clients; it does not provision that server or change the identity of the fixed local Compose database. The benchmark remains local-only and must reject a non-local database target before fixture writes or cleanup rather than expanding its current scope.
- **Legacy services:** removing the CLI dependency does not stop already-running Supabase containers. The one-time cutover must address those project-specific containers before the replacement claims the existing port. Old data volumes are not attached directly to the new official image.

### Loading, empty & offline states

Not applicable — no UI states are added. CLI startup reports database readiness or a bounded failure; unavailable database operations fail normally and can be retried after recovery. Existing client loading/error states remain unchanged.

## UX & accessibility

Not applicable — this is an infrastructure and configuration change with no new screens, routes, forms or visual components. CLI instructions and errors remain in English, identify the failed boundary and exclude connection secrets.

## Technical approach

- **Architecture and layer ownership:** keep PostgreSQL access in the existing infrastructure adapters, with Nest configuration at the composition boundary and Drizzle configuration at the migration boundary. Domain/application code must not acquire knowledge of Docker or Supabase removal. Preserve Nest decorator metadata and the existing compile/watch workflow.
- **Public seam / interface:** retain `infra:up`, `infra:down` and `db:migrate`. Compose owns the database lifecycle. `DATABASE_URL` remains an optional PostgreSQL URI override; no `SUPABASE_*`, provider aliases or separate user/password/host variables are required to operate the application database.
- **Data flow, persistence, and source traceability:** use an official PostgreSQL 17 image with a concrete version pinned and verified during implementation. Keep the local `postgres` / `postgres` / `postgres` identity and host port 54322 for continuity. Use a dedicated named volume and a `pg_isready`-based health check. Keep existing SQL migrations, snapshots and journal unchanged unless an actual standalone-PostgreSQL incompatibility is demonstrated; such an incompatibility must be resolved without changing business behavior. Product source traceability is not applicable to this infrastructure change.
- **External boundaries and adapters:** Docker Compose provisions only the documented local database and existing services. API, migration tooling, SQL probes and local load operations honor an exported `DATABASE_URL` before the repository root `.env`, then use the same local fallback. Make root development environment loading explicit where needed, including API commands launched from their workspace. Preserve environment overrides supplied to the isolated load API. Container initialization uses fixed development defaults rather than parsing arbitrary remote URLs or adding operator inputs.
- **Security, privacy, and observability:** bind PostgreSQL to loopback; identify default credentials as development-only. Preserve PostgreSQL pool/query/transaction/readiness instrumentation and its sanitized fields. Do not print URLs, passwords, SQL binds or arbitrary driver errors in new diagnostics or generated load reports. Preserve the existing local-only load workflow when replacing its hardcoded URL with configuration. Do not read or publish real secrets while updating example files.
- **Migration, rollout, flag, and rollback:** no feature flag, dual write or data import is needed. Document stopping the old project-specific stack before uninstalling its CLI, starting a fresh standalone database, applying migrations and restarting the API. Preserve old Supabase volumes for deliberate recovery, but do not count them as migrated data. Rollback reverts code/config/dependencies, stops the replacement service without deleting its volume, restores the prior Supabase workflow and reconnects to the preserved old data if needed; records written only to the new database are not automatically copied back. Deleting either database's volumes remains an explicit operator action outside this implementation.

## Decisions

- **D-1 — Docker Compose replaces Supabase local infrastructure:** the user answered “Docker”; the repository already has Compose-based infrastructure. Rejected: Doppler, a new orchestration tool and retaining the Supabase CLI. ADR: yes. Verified by: user answer 1 and `docker-compose.yml` / root `package.json`.
- **D-2 — Start with an empty application database:** the user explicitly allowed starting empty. Existing Drizzle migrations remain the schema source of truth; no legacy data export/import is required. Rejected: mandatory migration of local records and reusing the Supabase data directory. ADR: yes. Verified by: user answer 2 and `drizzle/`.
- **D-3 — Preserve optional `DATABASE_URL` and the local fallback:** the user's third answer was interpreted back as “DATABASE_URL mantenha como está.” Absence continues to work locally; an explicit override selects its intended database. Remove obsolete database aliases while preserving unrelated environment settings. Rejected: mandatory URL failure on absence and retaining divergent hardcoded benchmark configuration. ADR: yes. Verified by: user answer 3, `drizzle.config.ts`, `apps/api/src/auth/infrastructure/database.ts` and `.env.example`.
- **D-4 — Keep PostgreSQL 17, local identity and host port 54322:** these are continuity choices from the existing configuration, not a database engine upgrade or port migration. Pin the concrete image version during implementation. Rejected: changing the major version, port and default credentials as part of vendor removal. ADR: no; record within D-1. Verified by: `supabase/config.toml`, `.env.example` and the existing local fallback URLs.
- **D-5 — Keep `pg`, Drizzle, schema and business behavior:** the API already uses native PostgreSQL protocols and owns authentication. Rejected: replacing the ORM, reimplementing authentication and removing valid PostgreSQL code merely because the server previously came from Supabase. ADR: no. Verified by: `apps/api/package.json`, `apps/api/src/auth/infrastructure/database.ts`, schema/repository files and `drizzle/`.
- **D-6 — Preserve volumes and historical decisions:** stopping infrastructure is separate from destroying its data. Current documentation must describe standalone PostgreSQL, with a new ADR explaining which former decisions it supersedes. Rejected: automatic volume deletion and rewriting historical specs/ADRs into fictional current state. ADR: yes, as part of D-1/D-2. Verified by: existing volume-preserving scripts, `.adrs/0001-foundation.md` and the accepted fresh-database scope.

## Test strategy & seams

- **Configuration seam (focused unit/integration):** test absent URL, root development environment value, explicit exported override and explicit invalid override. Check behavior at API/migration/load entry points where configuration is loaded, without requiring a database for the default test suite. This catches divergent precedence and fallback behavior; it does not prove network connectivity. Source of truth: the literal local URL and precedence defined in this spec. Adapt existing test fixtures that instantiate the API; do not introduce a mandatory live-database dependency.
- **Infrastructure seam (Compose validation and live integration):** validate Compose, start the database without Supabase installed, check server major version/readiness, apply migrations twice and create a disposable record. Stop/start the stack and verify the record survives; clean up only the test record. This catches wrong initialization, readiness and volume behavior, but does not validate all authentication branches. Source of truth: PostgreSQL responses and the existing migration journal.
- **Persistence seam (existing opt-in integration probes):** run confirmation and password-reset SQL probes with `RUN_DB_PROBE=1` against the new local database. This covers real claim/release, uniqueness, locking and compensation writes; it misses full browser interactions. Keep probes opt-in. Source of truth: current domain contracts and schema constraints.
- **Application and operator seams (existing suites plus bounded smoke):** run the existing authentication/API/client suites, load-runner unit tests and one local load smoke profile. Verify the load API and cleanup share the selected local database and that unrelated fixtures remain intact. Reuse existing observability verification to confirm database readiness/query/transaction signals. Full load/stress campaigns and browser redesign testing are not required for vendor removal.
- **Removal/documentation seam (inspection):** inspect the dependency tree, active scripts/config and repository search results. Supabase references are allowed only in clearly historical/superseded records and cutover documentation; no active runtime or onboarding requirement may invoke the removed stack. This detects incomplete cleanup, but is not a substitute for live connectivity. Source of truth: effective package manifests, Compose configuration and executed commands.

## Acceptance criteria

- [x] AC-1 — Given dependencies are installed and Docker is running without a Supabase CLI installation, when `npm run infra:up` completes successfully, then standalone PostgreSQL 17 is ready on `127.0.0.1:54322` and the existing default Compose services are running.
- [x] AC-2 — Given PostgreSQL cannot start or become ready because of a port collision or initialization failure, when `npm run infra:up` is run, then it exits unsuccessfully within the documented readiness limit without deleting data or silently selecting another port.
- [x] AC-3 — Given the fresh standalone database is ready, when `npm run db:migrate` is run twice, then the existing application tables and constraints are available and the second run leaves existing records intact.
- [x] AC-4 — Given a record was written to the new local database, when `npm run infra:down` is followed by `npm run infra:up`, then the record still exists and shutdown has preserved the named database and existing observability volumes.
- [x] AC-5 — Given no `DATABASE_URL` is supplied in the environment or development file, when the API, migration command, enabled SQL probes and local load runner select their database, then all use the existing local URL `postgresql://postgres:postgres@127.0.0.1:54322/postgres`.
- [x] AC-6 — Given a valid `DATABASE_URL` is set in the repository root development environment file, when the documented API, migration and enabled probe commands run from their normal working directories, then they connect to that database; the local load runner and its isolated API also use that value when it is local.
- [x] AC-7 — Given an exported `DATABASE_URL` differs from the root development file, when a database consumer runs, then the exported value wins; given that explicit value is invalid or unreachable, the operation fails without connecting to the fallback or exposing credentials.
- [x] AC-8 — Given a developer follows the updated environment example, when they configure database access, then `DATABASE_URL` is the sole operator-facing database connection setting and the JWT, email, client and observability settings remain available.
- [x] AC-9 — Given the standalone database has been migrated, when existing authentication tests and opt-in SQL probes are run, then sign-up, confirmation, sign-in, session validation and password recovery/reset retain their current outcomes and SQL invariants.
- [x] AC-10 — Given the local load smoke profile runs against the configured local database, when it creates and cleans up its fixtures, then both the runner and isolated API use that same database, existing fixture ownership protections apply and unrelated records remain intact.
- [x] AC-11 — Given `DATABASE_URL` points to a non-local database, when a load run or load cleanup is requested, then it refuses the target before fixture writes or deletions while ordinary API/migration overrides remain supported.
- [x] AC-12 — Given the replacement stack is running, when API database traffic and a readiness cycle occur, then existing pool, readiness, query and transaction telemetry remains observable without connection credentials appearing in the new diagnostics or reports.
- [x] AC-13 — Given a clean checkout after implementation, when dependencies are installed and the documented infrastructure commands run, then no Supabase package or executable is required, no active Supabase configuration directory remains and no Supabase service is started by those commands.
- [x] AC-14 — Given this project's legacy Supabase stack is already running, when the documented one-time cutover is followed, then its services are stopped before the new database uses port 54322, the new database starts empty, and old volumes and unrelated Docker projects remain untouched.
- [x] AC-15 — Given a developer follows current onboarding and QA documentation, when they start, migrate, inspect and stop the infrastructure, then all commands and port descriptions match standalone PostgreSQL, existing LGTM/Alloy/Mailpit workflows still work and prior Supabase decisions are identifiable as superseded history.

## Open questions & assumptions

None — Docker and a fresh database were explicitly selected by the user. The user's request to keep `DATABASE_URL` as it is preserves the existing optional override/local fallback. PostgreSQL 17, the local credentials and port 54322 are verified continuity settings. The concrete image pin and bounded readiness implementation are implementation details to verify against the available Docker/Compose version.

## Handoff to implement-me

Implement this replacement as one coherent infrastructure change, using `/implement-me 009-native-postgresql`. This spec authorizes no live infrastructure mutation during specification writing. During implementation, inspect current project-specific Docker services before cutover; stop the old stack before removing the only available CLI/config needed for that step. A fresh database is permitted, but automatic deletion of legacy or new volumes is outside scope. Do not import the unused Supabase SQL snippet as a migration.

Read the installed Turborepo documentation before changing any Turbo configuration or task behavior; no Turbo configuration change is required by default. Resolve effective environment loading without replacing the existing Nest compile/watch flow. Keep default tests independent of a running database. Run the applicable repository quality gates, Compose validation, migration/idempotency and persistence checks, opt-in SQL probes, load-runner tests and one bounded local smoke run. Report each live check performed or unavailable. Update active documentation and add the superseding ADR in the implementation change. Creating this spec does not execute the implementation or its commit/push delivery workflow.
