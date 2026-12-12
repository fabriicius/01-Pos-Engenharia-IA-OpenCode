# Foundation monorepo

A Turborepo/npm-workspaces foundation for the expert platform. It contains a NestJS API (`GET /` plus `/api/v1/auth/*` for sign-up, sign-in, account confirmation, password-recovery requests, password reset and session validation), a React + Vite client with public `/auth/sign-up`, `/auth/sign-in`, `/auth/confirm-account`, `/auth/forgot-password` and `/auth/reset-password` pages, standalone PostgreSQL 17 in Docker Compose, a Grafana LGTM stack, and reproducible quality commands.

Architectural decisions are recorded in [`.adrs/0001-foundation.md`](.adrs/0001-foundation.md), [`.adrs/0002-sign-up-conventions.md`](.adrs/0002-sign-up-conventions.md), [`.adrs/0003-sessions.md`](.adrs/0003-sessions.md), [`.adrs/0004-confirm-account.md`](.adrs/0004-confirm-account.md) [`.adrs/0005-forgot-password.md`](.adrs/0005-forgot-password.md), [`.adrs/0006-landing-route.md`](.adrs/0006-landing-route.md) and [`.adrs/0007-reset-password.md`](.adrs/0007-reset-password.md) and [`.adrs/0011-temporary-registration-without-email-confirmation.md`](.adrs/0011-temporary-registration-without-email-confirmation.md). Product direction lives in `.docs/BUSINESS.md`; engineering context lives in `.docs/`.

## Workspaces

| Path                         | Package                   | Role                                                                                                                                             | Port |
| ---------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| `apps/api`                   | `api`                     | NestJS API, `GET /` and `/api/v1/auth/*`                                                                                                         | 3000 |
| `apps/app`                   | `app`                     | React + Vite pages: `/`, `/auth/sign-up`, `/auth/sign-in`, `/auth/confirm-account`, `/auth/forgot-password`, `/auth/reset-password`, `/app/home` | 5173 |
| `packages/ui`                | `@repo/ui`                | Shared React components                                                                                                                          | —    |
| `packages/eslint-config`     | `@repo/eslint-config`     | Shared ESLint flat configs                                                                                                                       | —    |
| `packages/typescript-config` | `@repo/typescript-config` | Shared TSConfig presets                                                                                                                          | —    |

The starter `apps/web` and `apps/docs` apps were removed by the foundation spec. Next.js-only dependencies and the `./next-js` ESLint export remain installed but unused (D-13).

## Quickstart

Requires Node `22.15+` on the 22.x line, 24.x, or 26+ (verified on `v22.22.1`), npm `9.2.0`, and Docker with Compose v5 for local infrastructure.

```sh
npm install                 # also installs Lefthook hooks via prepare
cp .env.example .env        # local-only defaults; never reuse in production
npm run infra:up            # PostgreSQL + monitoring, readiness wait up to 90s
npm run db:migrate          # recreate the application schema on the fresh database

npm run dev                 # API on :3000, client on :5173
curl http://localhost:3000/ # {"message":"Hello World"}
# open http://localhost:5173/ → redirects to /auth/sign-in (sign-in form)
# open http://localhost:5173/auth/sign-up → public sign-up form
# open http://localhost:5173/auth/sign-in → public sign-in form
# open the emailed /auth/confirm-account?token={TOKEN} link → confirms the account (only with ACCOUNT_CONFIRMATION_REQUIRED=true)
# open http://localhost:5173/auth/forgot-password → public reset-request form
# open the emailed /auth/reset-password?token={TOKEN} link → set a new password
```

## Authentication

- `POST /api/v1/auth/sign-up` accepts `firstName`, `lastName`, `email`, `password` and matching `confirmPassword` (minimum 8 characters). Errors return 400/409/502 with an en-US message.
- **Temporary default (ADR 0011):** with `ACCOUNT_CONFIRMATION_REQUIRED` absent or `false`, sign-up creates an `active` account and returns `{ accessToken, tokenType: "Bearer", expiresIn: 86400 }`. It sends no email and writes no confirmation token. The client stores the token and opens `/app/home`. Older pending accounts are untouched. Set `ACCOUNT_CONFIRMATION_REQUIRED=true` and restart the API to restore the confirmation flow below; any other value fails startup. Sign-in, forgot-password and reset-password still send email.
- With `ACCOUNT_CONFIRMATION_REQUIRED=true`, sign-up returns 201 with a short acknowledgement. A successful sign-up persists a `pending` account with a bcrypt hash and an opaque confirmation token whose SHA-256 hash expires in 24 hours. The confirmation email is sent through `EmailService`: Mailtrap SMTP by default in development/test, Resend in production, and a console fallback when credentials are missing (the fallback prints the link for local QA).
- `APP_URL` builds the `{APP_URL}/auth/confirm-account?token={TOKEN}` link; `VITE_API_URL` points the client at the API. `EMAIL_PROVIDER` overrides the environment-based provider choice. All variables are documented in `.env.example` and are local-only defaults.
- `POST /api/v1/auth/confirm-account` accepts `{ token }` in the JSON body. The page reads the query token and POSTs it once, so a plain GET or scanner prefetch consumes nothing. Success returns `{ accessToken, tokenType: "Bearer", expiresIn: 86400 }`, activates the account, increments `session_version` and sends "A new session was created". Unknown, expired, used or already-active tokens all return the same generic 410: "This confirmation link is invalid or has expired." A failed email restores status, token usage and version and returns 502. There is no self-service resend endpoint in this initiative (ADR 0004).
- `POST /api/v1/auth/sign-in` accepts `{ email, password }`. It compares with bcrypt, returns 401 with one generic message for an unknown email or wrong password, 403 with confirmation guidance for a `pending` account, and 502 if the notification fails. Success returns `{ accessToken, tokenType: "Bearer", expiresIn: 86400 }` and sends "A new session was created" through `EmailService`.
- `POST /api/v1/auth/forgot-password` accepts `{ email }` and always returns the same en-US 202 message for any well-formed address. Only an `active` account gets a "Reset your password" email with a one-hour `{APP_URL}/auth/reset-password?token={TOKEN}` link, stored as a SHA-256 hash in `password_reset_tokens`. A silent 60-second cooldown suppresses repeats and a new request invalidates the previous unconsumed token. Unknown emails, `pending` accounts, throttled repeats and failed email dispatch are indistinguishable in the response; a failed dispatch deletes the new token and logs the error (ADR 0005). Token consumption and the password change are implemented by `005-reset-password` below.
- `POST /api/v1/auth/reset-password` accepts `{ token, password, confirmPassword }` (minimum 8 characters and matching confirmation). One conditional claim consumes the unconsumed, unexpired token, replaces the bcrypt hash and increments `users.session_version` in one transaction, then sends "Your password has been reset" with the UTC time and no token link. It returns 200 with `"Your password has been reset."`; expired, used and unknown tokens all return the same generic 410, and a failed email restores hash, token usage and version and returns 502 (ADR 0007). All earlier JWTs stop validating; no JWT is issued.
- A session is an HS256 JWT signed with `JWT_SECRET`, carrying `sub` and a `ver` claim matched against `users.session_version`. The version is incremented atomically on every session creation (sign-in and account confirmation) and on password reset, so the last login wins and a reset revokes all earlier tokens. `GET /api/v1/auth/me` with `Authorization: Bearer {token}` returns non-sensitive account data or 401 for stale, expired, tampered or missing tokens. Email failure restores the previous version and withholds the token.
- The client stores the token in `localStorage` under `auth_token`, adds the Bearer header through `apiFetch`, and removes it on any 401. The tradeoff and mitigations are documented in ADR 0003.
- `/` redirects to `/auth/sign-in` (ADR 0006). Every `/auth/*` page is public, except `/auth/sign-in` and `/auth/sign-up`, which redirect a stored token to `/app/home`; `/auth/confirm-account`, `/auth/forgot-password` and `/auth/reset-password` stay reachable with a token so emailed links work. Every `/app/*` page is guarded client-side: `apps/app/src/auth/route-guard/` reads `auth_token`, checks it with `Authorization: Bearer` through `GET /api/v1/auth/me`, shows "Checking your session…" while validating, clears the token and redirects on 401, and offers Retry on a network failure or 5xx without clearing the token. `/app/home` remains the hello-world placeholder. This guard is client-only: future private API endpoints must validate the Bearer token themselves. A lost or expired confirmation link is a dead end for confirmation by design — sign up again to receive a duplicate-email 409 rather than a resend. Password recovery is requested at `/auth/forgot-password` and completed on the emailed `/auth/reset-password?token={TOKEN}` page; after a successful reset the user signs in again with the new password.

## Quality commands

```sh
npm run lint                # ESLint via Turborepo
npm run check-types         # TypeScript via Turborepo
npm run types:check         # alias of check-types
npm run test                # Vitest + Supertest smoke tests
npm run build               # builds all workspaces; emits apps/app/dist/**
npm run code:fix            # eslint --fix + Prettier write (mutating, uncached)
npm run format              # Prettier write for ts/tsx/md
npx prettier --check "**/*.{ts,tsx,md}"  # non-mutating format check
```

See [`.docs/QA.md`](.docs/QA.md) for the full list, recommended order and probes.

## Local infrastructure

```sh
npm run infra:up            # docker compose up -d --wait --wait-timeout 90
npm run db:migrate          # Drizzle migration (idempotent)
npm run infra:down          # docker compose --profile load-test down; volumes preserved
```

| Service          | Port  | Notes                                                       |
| ---------------- | ----- | ----------------------------------------------------------- |
| PostgreSQL 17.12 | 54322 | Loopback only; `DATABASE_URL` in `.env.example`             |
| Grafana          | 3002  | `admin`/`admin`; Loki, Tempo, Mimir datasources provisioned |
| Loki             | 3100  | Logs                                                        |
| Tempo            | 3200  | Traces                                                      |
| Mimir            | 9009  | Metrics                                                     |

Configuration lives in `docker-compose.yml`, `monitoring/`, `grafana/provisioning/`, `drizzle.config.ts` and `drizzle/`. `.env.example` carries development-only defaults; do not use them in production.

### Database configuration and persistence

`DATABASE_URL` is the only operator-facing database connection setting. API, Drizzle migrations, opt-in SQL probes and load commands use an exported value first, then the repository root `.env`, then `postgresql://postgres:postgres@127.0.0.1:54322/postgres`. Explicit empty or malformed values fail instead of selecting another database. The API loads root `.env` independently of its workspace directory; default tests ignore that file. Exported settings retain precedence.

Compose always initializes its own local database with development-only `postgres` user/password/database, independently of a hosted `DATABASE_URL` override. It binds `127.0.0.1:54322` and stores data in the new `postgres-data` named volume. Startup waits up to 90 seconds for readiness (image pulls happen before this readiness window). `infra:down` includes the optional Mailpit profile so stopped capture containers do not retain a deleted network; it preserves database and monitoring volumes. Migrations are explicit; startup never migrates, resets or imports data automatically.

Inspect the local database with `docker compose exec postgres psql -U postgres -d postgres`. Preserve JWT, email, client and monitoring settings. Remove obsolete `POSTGRES_PASSWORD`, `DATABASE_URL_POOLED`, `POSTGRES_URL` and `PRISMA_DATABASE_URL` entries from existing ignored `.env` files; do not change an intentional `DATABASE_URL` override or commit secrets. Use an explicit local `DATABASE_URL` when validating the replacement if your root environment points elsewhere.

### One-time cutover from the former Supabase stack

Historical checkouts may still have this project's old stack running on 54322. Before upgrading, run the formerly installed `supabase stop --project-id coders-module-4-fabricius` from that checkout; keep the CLI's default backup behavior. If upgrading first, a one-time `npx --yes supabase@3.3.0 stop --project-id coders-module-4-fabricius` provides the same legacy cleanup. This is a cutover tool only; normal installation and infrastructure commands have no Supabase dependency. Confirm the project identifier matches your legacy stack before stopping it.

Then install current dependencies, run `npm run infra:up` and apply migrations. The replacement starts empty: it does not reuse Supabase volumes or import old records. Preserve old volumes for deliberate recovery; do not use volume-deletion flags or remove unrelated Docker resources. Rollback restores the old code/config/dependencies and old stack after stopping the replacement. Records written only to the new database do not automatically return to the old one. See [ADR 0009](.adrs/0009-native-postgresql.md).

### Local load smoke

Run `npm run load:test` for runner/configuration tests. With local infrastructure and migrations ready, run `npm run load:smoke` for the bounded authentication journey through the isolated API and Mailpit. The runner and isolated API share the selected database URL; non-loopback targets and host query overrides are refused before run/cleanup writes. API and migration commands continue supporting hosted PostgreSQL. To test locally while preserving a hosted root configuration, prefix the command with `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres`.

Private generated reports live under ignored `output/load-tests/`. Normal cleanup deletes only owned fixtures/messages; follow a report's cleanup retry instruction if interrupted. No full load/stress campaign runs automatically.

### Grafana MCP

Each developer uses a service account token from their own local Grafana instance. Open <http://localhost:3002>, go to **Administration → Users and access → Service accounts**, create a service account with the **Viewer** role, and generate a token. Add these values to your local `.env` (ignored by Git):

```dotenv
GRAFANA_URL=http://localhost:3002
GRAFANA_SERVICE_ACCOUNT_TOKEN=<your-local-service-account-token>
```

With `uvx` installed, run this command from the repository root to register the server in Codex:

```sh
codex mcp add grafana -- uvx --env-file "$PWD/.env" mcp-grafana@2.2.0 --disable-write
```

`uvx` loads the local `.env` whenever the MCP server starts. The token is not stored in the Codex configuration. Restart the Grafana MCP server after changing `.env`. This setup enables read access to dashboards, Loki logs, Mimir metrics, and Tempo traces. For other MCP clients, use the same command and arguments, replacing `$PWD/.env` with the absolute path to your checkout's `.env`.

## Commits

Lefthook runs `lint-staged` on `pre-commit` and `commitlint` on `commit-msg`. Use Conventional Commits, for example `feat: add foundation`.

From OpenCode, run `/commit-and-push` at the end of every spec execution. It analyzes all pending changes (including untracked files), derives a Conventional Commit message unless you pass one, stages everything with `git add -A`, commits with `Co-authored-by: OpenCode Agent <opencode@opencode.ai>`, and pushes the current branch. You can override the message: `/commit-and-push 'feat(api): add hello-world endpoint'`. Hooks and Commitlint are not bypassed.

## Turborepo utilities

Tasks are configured in `turbo.json`. Run a task for one workspace with npm filters, for example `npm run build -w app` or `npm run test -w api`. Remote caching is not configured; caching is local by default. Useful references: [Tasks](https://turborepo.dev/docs/crafting-your-repository/running-tasks), [Caching](https://turborepo.dev/docs/crafting-your-repository/caching), [Configuration](https://turborepo.dev/docs/reference/configuration).

## API observability

Start the API and `docker compose up -d` to collect real metrics, safe operational logs and request/dependency traces. Open [API Observability](http://localhost:3002/d/fabricius-api-observability) in Grafana's Observability folder. The versioned dashboard has 39 content panels across health, endpoints, authentication, PostgreSQL, email, runtime and investigation; seven Grafana-managed rules evaluate every minute.

```sh
npm run observability:verify       # query every panel and check live provisioning/evaluation
npm run observability:test-alerts  # isolated promtool fixtures; requires Docker
```

The API exposes internal Prometheus metrics at `:9464/metrics`; Alloy receives OTLP at `127.0.0.1:4318`, scrapes every 15 seconds and forwards to the existing LGTM stack. Mimir writes/reads use tenant `fabricius`. Allow two or more scrapes before interpreting rates; empty histories are not evidence of health. External alert notification delivery is intentionally unconfigured.

See [the operating guide](.docs/OBSERVABILITY.md), [ADR 0008](.adrs/0008-api-observability.md), [spec 007](specs/007-api-observability.md) and [its implementation plan](.plans/007-api-observability-plan.md) for metric meanings, settings, verification, limitations and rollback.
