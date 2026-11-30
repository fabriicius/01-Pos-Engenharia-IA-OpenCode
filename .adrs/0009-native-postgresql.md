# ADR 0009 — Standalone PostgreSQL for local development

- **Status:** accepted
- **Date:** 2026-11-30
- **Spec:** [009-native-postgresql](../specs/009-native-postgresql.md)
- **Supersedes:** the Supabase local infrastructure choice in ADR 0001 (D-7) and corresponding historical operating instructions; other decisions remain valid.

## Context

The application already owns authentication and connects through `pg` and Drizzle. Supabase supplied a local PostgreSQL server but required an additional CLI, configuration and unrelated services. The user selected Docker, allowed a fresh database and requested preserving the existing optional `DATABASE_URL` behavior.

## Decisions

1. Add the official `postgres:17.12` image to the existing Compose project. Keep the major version, development identity and host port, binding only `127.0.0.1:54322`. Use `pg_isready`, a 90-second startup readiness bound and a new `postgres-data` named volume. Normal shutdown includes the optional Mailpit profile to avoid containers retaining a deleted network, and preserves all named volumes.
2. Stop this project's old Supabase stack with its default backup behavior before removing the CLI and configuration. Start standalone PostgreSQL empty and apply the existing Drizzle migrations. Do not import Supabase schemas/snippets, reuse its data directory, delete old volumes or alter unrelated Docker projects.
3. Use `DATABASE_URL` as the sole operator-facing connection input, selected from the exported environment, root `.env` or the existing local fallback. Invalid explicit values fail with sanitized diagnostics. Compose initializes a fixed local development identity independently of any hosted connection override.
4. Share URL selection through a small CommonJS configuration module with TypeScript declarations, supporting existing CommonJS API output, Drizzle and ESM operator scripts without a new workspace package. The API explicitly loads root `.env` outside default tests; tests remain independent of developer secrets and live SQL. Keep Nest's metadata-preserving compiler/watch flow.
5. Forward the database override through Turbo's strict environment mode and account for shared configuration/development-file inputs in caching. Keep environment filtering in place.
6. The local load runner and its isolated API use the same selected URL. Run and cleanup refuse non-loopback targets and host query overrides before fixture writes. This preserves the benchmark's former local scope when removing its hardcoded connection. Ordinary API/migration clients still support hosted databases.
7. Retain `pg`, Drizzle, migration history, schema, authentication, telemetry, monitoring and unrelated environment settings. Remove the Supabase dependency/configuration and obsolete database aliases. Preserve historical documents with explicit supersession notes.

## Alternatives considered

- Keep Supabase: rejected because only its PostgreSQL capability is used.
- Replace the driver/ORM or authentication: rejected because existing native adapters already satisfy the application contracts.
- Require `DATABASE_URL` with no fallback: rejected to preserve the user-selected local behavior.
- Automatically migrate/delete legacy data: rejected because an empty replacement is permitted and preserving old volumes makes deliberate recovery possible.
- Add a new shared package or relax Turbo environment filtering globally: rejected as unnecessary for this configuration boundary.

## Consequences and rollback

Clean checkouts need Docker Compose and npm dependencies, with no Supabase installation. Local initialization is smaller and independent of provider-managed schemas. Existing checkouts require a one-time stop of the former project stack to free 54322. A configured hosted URL remains intentional and must be overridden explicitly when performing local validation.

Rollback restores the prior code/config/dependencies, stops the replacement without deleting its volume and starts the old stack against its preserved volumes. Records written only to the replacement are not automatically copied back. Production provisioning, data import, pooling, administration UI and volume deletion remain outside this decision.

## Verification

Verify Compose configuration/readiness, migrations twice, restart persistence, API/client suites, six opt-in SQL probes, URL precedence/invalid configuration, local load smoke/cleanup, standalone operator lint and existing live telemetry. Actual command outcomes and any unavailable checks are recorded in [the implementation plan](../.plans/009-native-postgresql-plan.md).
