# Architecture

> Source of truth for the repository structure and technical stack.  
> Status legend: **[current]** implemented in this repo, **[target]** planned/desired direction.

## Current state

### Monorepo

- **Package manager**: npm workspaces (`package-lock.json`, `workspaces: ["apps/*", "packages/*"]`)
- **Task orchestration**: Turborepo (`turbo.json`)
- **Language**: TypeScript across apps and packages
- **Node**: `^22.15.0 || ^24.0.0 || >=26.0.0` (verified on `v22.22.1`; see root `package.json`)

### Workspaces

| Path                         | Package                   | Role                                                                                                                           | Stack                                                                                                       | Status    |
| ---------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | --------- |
| `apps/api`                   | `api`                     | HTTP API (port 3000): `GET /` and `/api/v1/auth/*`                                                                             | NestJS, TypeScript, Drizzle/Postgres, class-validator, bcrypt, jsonwebtoken, Nodemailer, Vitest + Supertest | [current] |
| `apps/app`                   | `app`                     | Web client (port 5173): `/` → sign-in redirect, guarded `/app/*` and public `/auth/*` (sign-in/sign-up redirect stored tokens) | React 19, React Router 7, Vite 8, Tailwind CSS 4, `@repo/ui` (shadcn/ui), TypeScript, Vitest                | [current] |
| `packages/ui`                | `@repo/ui`                | Shared shadcn/ui primitives, `cn` util and dark token stylesheet (`@repo/ui/globals.css`)                                      | React 19, TypeScript, shadcn/ui `base-nova` (Base UI), Tailwind CSS 4, lucide                               | [current] |
| `packages/eslint-config`     | `@repo/eslint-config`     | Shared ESLint config                                                                                                           | ESLint 10                                                                                                   | [current] |
| `packages/typescript-config` | `@repo/typescript-config` | Shared TSConfig presets                                                                                                        | TypeScript                                                                                                  | [current] |

The starter Next.js apps `apps/web` and `apps/docs` were removed by the foundation spec. Next.js-only dependencies (`next`, `@next/eslint-plugin-next`) and the `./next-js` ESLint export remain installed but are used by no workspace (D-13 in `.adrs/0001-foundation.md`).

### Current scripts

Run from repository root:

```sh
npm install
npm run dev          # turbo dev (api:3000, app:5173)
npm run build        # turbo build (Vite emits apps/app/dist/**)
npm run lint         # turbo lint
npm run check-types  # turbo check-types
npm run types:check  # alias of check-types
npm run code:fix     # turbo code:fix (mutating: eslint --fix + Prettier)
npm run test         # turbo test (Vitest: HTTP + client render seams)
npm run format       # prettier --write "**/*.{ts,tsx,md}"
npm run infra:up     # docker compose up -d --wait --wait-timeout 90
npm run infra:down   # docker compose --profile load-test down (preserves volumes)
npm run db:migrate   # drizzle-kit migrate
npm run observability:verify       # live dashboard queries / provisioning / rule health
npm run observability:test-alerts  # isolated rule fixtures in Docker
npm run load:test       # database configuration and load-runner tests, no live DB required
npm run load:smoke      # one local authentication journey with isolated API + Mailpit
npm run load:run        # smoke, then bounded load profile
npm run load:stress     # smoke, then bounded stress profile
npm run load:cleanup -- output/load-tests/RUN_DIRECTORY  # retry owned-fixture cleanup
```

`code:fix` is registered with `"cache": false` in `turbo.json` because it mutates source files. `types:check` and `check-types` run the same workspace checks. `apps/api` dev runs `node dev.mjs`, which compiles with `tsc --watch` and restarts the built app with `node --watch-path=dist`; this preserves `emitDecoratorMetadata` for Nest DI and DTO validation (D-16 in `.adrs/0001-foundation.md`).

### Current tooling

| Tool               | Purpose                                              | Status    |
| ------------------ | ---------------------------------------------------- | --------- |
| Turborepo          | Task orchestration/caching                           | [current] |
| TypeScript         | Static typing                                        | [current] |
| ESLint + Prettier  | Linting and formatting (`code:fix`)                  | [current] |
| Vitest + Supertest | HTTP contract, use-case unit and client render tests | [current] |
| React Router       | `/`, `/auth/*` and `/app/*` client routes            | [current] |
| Tailwind CSS 4     | Client styling via `@tailwindcss/vite` (ADR 0010)    | [current] |
| shadcn/ui          | Primitives generated into `packages/ui` (ADR 0010)   | [current] |
| Playwright MCP     | Dev-time browser/screenshots via `.mcp.json`         | [current] |
| Drizzle ORM        | Typed Postgres client and repositories               | [current] |
| class-validator    | Global DTO validation for auth endpoints             | [current] |
| bcrypt             | Password hashing (cost 12) and comparison            | [current] |
| jsonwebtoken       | HS256 access tokens with 24-hour expiry              | [current] |
| Nodemailer         | Mailtrap SMTP adapter                                | [current] |
| PostgreSQL 17.12   | Official pinned container; standalone local database | [current] |
| Drizzle Kit/ORM    | Migration application and schema tooling             | [current] |
| Docker Compose     | PostgreSQL, Loki, Grafana, Tempo, Mimir and Alloy    | [current] |
| Lefthook           | Local `pre-commit` / `commit-msg` hooks              | [current] |
| lint-staged        | Format/lint staged files on commit                   | [current] |
| Commitlint         | Conventional Commits enforcement                     | [current] |

### Local services and ports

| Service             | Port  | Notes                                                                                                                                                                 |
| ------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API (`apps/api`)    | 3000  | `GET /` → `{"message":"Hello World"}`; `/api/v1/auth/sign-up`, `sign-in`, `confirm-account`, `forgot-password`, `me`                                                  |
| Client (`apps/app`) | 5173  | `/` → redirects to `/auth/sign-in`; `/auth/sign-up`; `/auth/sign-in`; `/auth/confirm-account`; `/auth/forgot-password`; `/auth/reset-password`; `/app/home` (guarded) |
| Grafana             | 3002  | Loki (default), Tempo, Mimir datasources provisioned                                                                                                                  |
| Loki                | 3100  | Logs                                                                                                                                                                  |
| Tempo               | 3200  | Traces                                                                                                                                                                |
| PostgreSQL 17.12    | 54322 | `DATABASE_URL` target for `db:migrate`                                                                                                                                |
| Mimir               | 9009  | Metrics                                                                                                                                                               |
| Mailpit SMTP        | 1025  | Loopback only; optional `load-test` profile for captured test email                                                                                                   |
| Mailpit UI/API      | 8025  | Loopback only; same optional profile                                                                                                                                  |
| Load-test API       | 3001  | Loopback only; temporary runner-owned API, separate from development API                                                                                              |
| Load-test metrics   | 9465  | Temporary API metrics listener scraped through Alloy during a run                                                                                                     |

### Database configuration and lifecycle (current)

Local defaults live in `.env.example`; copy it to root `.env` before starting the stack. These credentials are development-only. PostgreSQL binds only `127.0.0.1:54322`, uses a dedicated `postgres-data` volume and a `pg_isready` health check; startup waits up to 90 seconds for readiness. Shutdown preserves all named volumes. Mailpit remains opt-in through the `load-test` Compose profile.

The shared `scripts/database-config.cjs` configuration boundary selects exported `DATABASE_URL`, then root `.env`, then the existing local URL. API configuration explicitly locates root `.env`; default tests ignore it. Drizzle, opt-in SQL probes and the local load runner use the same URL policy. Explicit invalid URLs fail with sanitized diagnostics; hosted URLs remain supported by ordinary application/migration commands, while benchmark run and cleanup refuse remote targets. Compose bootstrap values are fixed local defaults, independent of the connection override. Turbo forwards the database override to dev and hashes the relevant test environment and shared configuration inputs. No new workspace package or schema change is needed. ADR 0009 supersedes the former Supabase infrastructure choice; the fresh-database cutover and rollback are documented in README.

`DATABASE_URL` is the sole operator-facing database connection variable; the fallback is `postgresql://postgres:postgres@127.0.0.1:54322/postgres`. Changing that URL selects the target for migrations and application clients; it does not reconfigure or provision the Compose database. Local QA explicitly exports the loopback URL before database operations, without editing the developer's root `.env`. See the local infrastructure commands in [QA.md](QA.md#local-infrastructure-checks).

`infra:up` does not apply migrations or reset data. `infra:down` includes the optional `load-test` profile so Mailpit is removed with the network, while PostgreSQL and monitoring named volumes remain available for the next startup.

### Local load tooling (current)

`load-tests/run.mjs` owns bounded k6 runs, an isolated API on port 3001, temporary Alloy discovery and fixture cleanup. `load-tests/config.mjs` defines the profiles and local database target policy; `load-tests/cleanup.mjs` validates exact run ownership before deleting records or captured messages. The runner and its API receive the same effective database URL. Normal run and cleanup commands reject non-loopback targets and host query overrides before fixture writes.

The runner uses `grafana/k6:2.4.0` and the optional Compose `axllent/mailpit:v1.34.0` service. Its telemetry labels are `environment=load-test` and `instance=k6-api`. Reports, manifests and private logs stay under ignored `output/load-tests/`; transient scrape descriptors stay under ignored `monitoring/runtime/`. Full load/stress runs are explicit operator commands, not part of the default unit test suite. See [QA.md](QA.md#local-load-checks) for prerequisites and verification.

### Authentication slice (current)

- `apps/api/src/auth/interface/` — `AuthController`, `SignUpRequestDto` and the password-match constraint. All routes are under `/api/v1` via `configureApp()` in `apps/api/src/setup.ts`.
- `apps/api/src/auth/application/` — `SignUpUseCase` owns the transaction boundary. `registration-policy.ts` parses `ACCOUNT_CONFIRMATION_REQUIRED`: absent or `false` (the temporary default) creates, activates (`session_version` 1) and signs a JWT in one transaction, with no token row and no email. `true` keeps token generation, email dispatch and compensation when dispatch fails. Any other value fails startup (ADR 0011).
- `apps/api/src/auth/domain/` — persistence ports (`UnitOfWork`, repositories, `PasswordHasher`), the `EmailService` port, token helpers and domain errors.
- `apps/api/src/auth/infrastructure/` — Drizzle client/repositories, bcrypt hasher and the Mailtrap/Resend/console email adapters selected by `createEmailService()`.
- Tables: `users` (UUID id, unique `lower(email)`, `pending|active` status) and `account_confirmation_tokens` (hashed token, 24-hour expiry, nullable `used_at`), created by `drizzle/0001_sign_up.sql`. The table definitions live in `apps/api/src/auth/infrastructure/schema.ts` and are re-exported by `drizzle/schema.ts` for `drizzle-kit`.
- Client: `BrowserRouter` in `apps/app/src/main.tsx`; `SignUpPage` posts to `${VITE_API_URL}/api/v1/auth/sign-up`. On a session body it stores `auth_token` and navigates to `/app/home`. On the exact confirmation acknowledgement it stays on the page with a success message. Any other body shows the generic error. The client has no flag of its own.
- Email provider details and the en-US/versioning conventions are recorded in ADR 0002.
- Sign-in extends the same slice: `SignInUseCase` verifies credentials and increments `session_version` atomically via `UPDATE ... RETURNING`, issues a JWT through the `AccessTokenService` port (`JwtAccessTokenService`), sends "A new session was created" and compensates a failed email with a conditional version restore. `GetCurrentSessionUseCase` and `SessionGuard` back `GET /auth/me`. `drizzle/0002_sign_in.sql` adds `session_version integer not null default 0`.
- Client: `SignInPage` posts credentials through `apiFetch`, stores `auth_token`, navigates to `/app/home`, and the shared helper adds `Authorization: Bearer` and removes the token on 401. The JWT/version and localStorage decisions are recorded in ADR 0003.
- `003-confirm-account` consumes the 001 token: `POST /api/v1/auth/confirm-account` claims an unused, unexpired hash with a conditional update, activates the account and increments `session_version` in one transaction, then signs the same 002 JWT and sends "A new session was created". Invalid, expired, used and already-active cases all return one generic 410; a failed email restores all three writes and returns 502. The public `/auth/confirm-account?token={TOKEN}` page POSTs the query token once and navigates to `/app/home` (ADR 0004). No resend endpoint exists in this initiative.
- `004-forgot-password` adds `drizzle/0003_forgot_password.sql`: the `password_reset_tokens` table holds an opaque token's SHA-256 hash, one-hour `expires_at`, nullable `used_at` and `created_at`, with a unique hash index and a partial unique index on `user_id WHERE used_at IS NULL`. `ForgotPasswordUseCase` locks the account row with `AccountRepository.findByEmailForUpdate` (`SELECT ... FOR UPDATE`) inside `UnitOfWork.run`, derives a silent 60-second cooldown from the newest unconsumed row, invalidates older rows and inserts the new token. Email dispatch follows the commit; a failed send deletes the new row, logs the error and still yields the same 202. `POST /api/v1/auth/forgot-password` returns one fixed message for active, unknown, `pending`, throttled and failed-dispatch cases (ADR 0005). The public `/auth/forgot-password` page stays on the generic success message and links back to sign-in.
- `005-reset-password` consumes that token with a conditional `UPDATE ... WHERE token_hash = ... AND used_at IS NULL AND expires_at > now RETURNING` claim, then replaces `users.password_hash` and increments `session_version` under the same `UnitOfWork` guard. `ResetPasswordUseCase` dispatches "Your password has been reset" after commit and compensates a failed send by releasing the claim and restoring the old hash and version. `POST /api/v1/auth/reset-password` validates `{ token, password, confirmPassword }` with the sign-up password rule, returns 200 with a short acknowledgement, one generic 410 for expired/used/unknown tokens and 502 on notification failure; no JWT is returned. The public `/auth/reset-password?token={TOKEN}` page validates locally, clears `auth_token` and navigates to `/auth/sign-in`. Incrementing `session_version` makes every earlier JWT fail `/auth/me` (ADR 0007); no migration or new dependency was added.
- Route protection is client-only: `apps/app/src/auth/route-guard/` wraps the `/app` layout and validates `auth_token` through `GET /api/v1/auth/me` with `Authorization: Bearer` on each navigation into `/app/*`. The guard states are `checking` (accessible "Checking your session…" status), `authenticated` (private content), `unauthenticated` (token cleared on 401, redirect to `/auth/sign-in`) and `unavailable` (network failure/5xx: "Unable to verify your session." with Retry, token preserved). `GuestOnlyRoute` redirects a stored token away from `/auth/sign-in` and `/auth/sign-up` by token presence, without a second validation call; `/auth/confirm-account`, `/auth/forgot-password` and `/auth/reset-password` stay public so emailed links work. There are no private product API endpoints yet, so future ones must validate the Bearer token themselves; no API, schema or middleware changes were made.

## Target architecture

These items remain product/engineering direction, not current implementation. Do not assume they exist unless verified in code/config.

| Area             | Target                                                                  | Notes                                                                          |
| ---------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Backend layering | `interface` / `application` / `domain` / `infrastructure` in `apps/api` | Implemented for the auth slice; other capabilities can follow the same pattern |
| Testing          | Playwright E2E in addition to Vitest/Supertest                          | Smoke coverage exists; browser E2E is deferred                                 |
| Deployment       | Vercel                                                                  | App/API deployment target                                                      |
| Design system    | Tokens/shadcn-ui                                                        | Deliberately not introduced in the foundation                                  |

ESLint + Prettier are the chosen lint/format stack (ADR 0001); OXLint/OXFmt were explicitly rejected and are not targets.

## Repository conventions

- Prefer inspecting actual files/config before relying on documentation.
- When implementing target architecture, update this file in the same change.
- Keep workspace/package names aligned with `package.json` and `turbo.json`.

## API observability (current)

`apps/api/src/observability/` owns an isolated Prometheus registry, manual OpenTelemetry spans and allowlisted structured events. HTTP instrumentation covers guards, validation, unmatched paths and aborted responses. Infrastructure wrappers observe pg query spans, whole transactions, readiness/pool state and email acceptance/failure/console outcomes without domain coupling. Startup binds metrics on `:9464`; tests construct the app without binding exporter ports.

Pinned Alloy scrapes metrics over Docker host-gateway and forwards metrics to Mimir with tenant `fabricius`, typed events to Loki and traces to Tempo. No stdout/Docker socket collection or broad library auto-instrumentation is enabled. Dashboard, datasource correlation and seven evaluated rules are provisioned from `grafana/`; stable existing datasource UIDs are preserved. See [OBSERVABILITY.md](OBSERVABILITY.md) and [ADR 0008](../.adrs/0008-api-observability.md).
