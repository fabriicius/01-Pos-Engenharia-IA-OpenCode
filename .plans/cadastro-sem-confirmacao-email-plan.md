# Implementation plan — cadastro-sem-confirmacao-email

- **Spec:** [cadastro-sem-confirmacao-email](../specs/cadastro-sem-confirmacao-email.md)
- **Status:** implemented
- **Created:** 2026-12-02
- **Revised:** 2026-12-12 — realigned after spec 010 (dark UI on `@repo/ui`, ADR 0010 taken, `web-design-guidelines` installed)

## Objective

Allow a new visitor to register, receive the existing 24-hour session, and enter `/app/home` without any registration email or confirmation step. Preserve the original registration flow behind an API-only configuration setting so operators can restore it later.

## Context loaded

- **AGENTS.md files read:** root `AGENTS.md` and `.docs/AGENTS.md`. Repository discovery found no nested instructions in the affected apps or load tooling.
- **Context pack read:** `.docs/ARCHITECTURE.md`, `.docs/DEVELOPMENT.md`, `.docs/RULES.md`, `.docs/QA.md`, `.docs/BUSINESS.md`, `.docs/DESIGN.md`, and `.docs/DESIGN_SYSTEM.md`.
- **Skills loaded:** `implement-me`, `feature-concept` (readiness check only), `tdd`, `frontend-design`, and `shadcn`; `commit-and-push` read for the mandatory delivery workflow. `web-design-guidelines` is now installed (spec 010) and will review the touched sign-up UI. No visual change is planned beyond reusing the spec 010 components (`AuthLayout`, `StatusMessage`, `SubmitButton`). Browser automation skill will be loaded if real-browser verification is performed.
- **Verified in code/config:** root and workspace `package.json` files confirm npm, NestJS, React/Vite, Vitest, Supertest, Testing Library, and the QA scripts. `turbo.json` currently forwards the database override and hashes test environment inputs. `sign-up.use-case.ts` creates a pending account/token, sends email after commit, and compensates delivery failure. `auth.controller.ts` always returns a confirmation acknowledgement. `sign-in.use-case.ts` independently sends a session email. `SignUpPage.tsx` always shows the check-email success state. `api-client.ts`, `SignInPage.tsx`, and the route guards establish token storage and guarded navigation.
- **Persistence and tooling verified:** `account.repository.ts` already supports activation with a session-version increment; `unit-of-work.ts` owns real SQL transactions. Existing sign-up unit/HTTP/client tests provide the initial seams. `confirmation-flow.spec.ts` demonstrates the opt-in PostgreSQL probe pattern. `load-tests/run.mjs` starts an isolated API whose email confirmation journey must remain enabled. `.env.example` supplies only public development defaults.
- **ADRs read:** 0002 (email/signup), 0003 (JWT/storage), 0004 (confirmation), and 0009 (standalone PostgreSQL superseding Supabase).
- **Installed Turbo guidance read:** resolved root `node_modules/turbo/package.json`, then `docs/README.md`, `crafting-your-repository/using-environment-variables.mdx`, and the configuration reference sections for `env` and `passThroughEnv`. Keep strict environment filtering; use passthrough for uncached development and hashed environment inputs for tests.
- **Readiness outcome:** the spec is ready, contains 15 Given/When/Then criteria, and has no open material question. The earlier user confirmation covers pending-account preservation and excludes ordinary login/recovery email changes. No spec rewrite or new interview is needed.
- **Target items not yet implemented:** the policy setting, immediate registration session, dual-result client handling, corresponding coverage, documentation, and ADR. Browser E2E and `test:e2e` remain target capabilities, not existing commands.
- **Initial worktree (2026-12-12):** branch `develop` at `0903f84` (spec 010 pushed); this spec and plan are untracked, as are unrelated `.claude/` and `teste.cs`, which stay out of this change. Include that spec and this plan with the eventual implementation commit. No implementation files have been changed during planning.

## Decisions carried from the spec

- `ACCOUNT_CONFIRMATION_REQUIRED` defaults to `false`, including when absent; explicit `true` restores the current flow. Invalid explicit values fail startup with a sanitized error. ADR: `.adrs/0011-temporary-registration-without-email-confirmation.md` (planned).
- New temporary-mode accounts become active and receive a versioned JWT within one transaction, with no confirmation-token row or email dispatch. Reuse the existing activation/signing ports; never call ordinary sign-in to create this session.
- The HTTP request stays unchanged. HTTP 201 returns either the existing session shape or the exact original confirmation acknowledgement; the client follows the response and needs no policy flag.
- Preserve existing pending accounts, confirmation links, active accounts, session rules, login/recovery emails, and email adapters. Restoring confirmation affects future registration only.
- Keep standalone PostgreSQL, existing schema, dependencies, and the spec 010 visual layout. No migration, backfill, new email provider, session store, or component system is required.

## Approach

Implement small red-to-green behavior slices through the existing auth layers. First make API registration independent of delivery, then make the existing form consume its session response. Exercise the original confirmation branch explicitly instead of relying on defaults. Add configuration/operator integration, real persistence coverage, and documentation without widening the feature into an authentication refactor.

## Work breakdown (vertical slices)

### Slice 1 — Registration returns a usable session without email

- **Files:** `apps/api/src/auth/application/sign-up.use-case.ts`, its `.spec.ts`, `apps/api/src/auth/interface/auth.controller.ts`, `apps/api/test/sign-up.spec.ts`, and API configuration bootstrap/wiring in `apps/api/src/app.module.ts` or `auth.module.ts` as needed. Add a focused policy parser/configuration file and tests only where the existing bootstrap needs it.
- **Behavior:** parse the policy at startup; reuse hashing and normalized email. In temporary mode, transactionally create then activate the account, sign at the returned version, and return only after commit. Do not generate a confirmation token or call the email port. Keep the original email/compensation branch and acknowledgement when enabled.
- **Seam / test:** `SignUpUseCase.execute` tests orchestration and both modes; Supertest registration followed by `/api/v1/auth/me` tests the HTTP response and actual JWT/guard wiring with controlled persistence. These establish email independence, expiry, validation, duplicates, and failure mapping; in-memory ports do not prove SQL atomicity.
- **Verification:** one failing behavior test before each implementation step, then focused API runs with `npm run test -w api -- src/auth/application/sign-up.use-case.spec.ts test/sign-up.spec.ts`; run API type checking when signatures change. Update existing consumer fixtures to select confirmation mode explicitly where their scenario requires it.
- **Acceptance:** AC-1, AC-2, AC-5, AC-6, AC-8, AC-10, AC-11.

### Slice 2 — The registration form enters protected home

- **Files:** `apps/app/src/auth/sign-up/SignUpPage.tsx`, `SignUpPage.test.tsx`, and `apps/app/src/App.test.tsx` or existing route-guard tests if integration coverage needs them. Reuse `auth/api-client.ts` session helpers; avoid changes to unrelated screens.
- **Behavior:** validate the success response, persist a nonempty session token, and navigate to `/app/home` using existing session conventions. Only the recognized confirmation response displays the retained check-email state. Invalid bodies, network/storage failures, and pending submission retain accessible recovery behavior.
- **Seam / test:** Testing Library form submission with a router observes navigation, token storage, confirmation text, errors, and disabled submission. Include the existing real route guard with controlled `/auth/me` responses for access and reload-equivalent remount; this does not prove browser storage persistence or responsive layout.
- **Verification:** `npm run test -w app -- src/auth/sign-up/SignUpPage.test.tsx src/auth/route-guard/RouteGuard.test.tsx src/auth/route-guard/GuestOnlyRoute.test.tsx src/App.test.tsx`; `npm run check-types -w app`. Preserve the five inputs, labels, focus order, the dark spec 010 layout/components, the D-11 "Sign in" link, and en-US messages.
- **Acceptance:** AC-3, AC-4, AC-9, AC-14, and the client part of AC-10.

### Slice 3 — Policy overrides and existing operator journey work

- **Files:** `.env.example`, `turbo.json`, `load-tests/run.mjs`, and focused tests under `load-tests/test/`; API configuration tests from slice 1.
- **Behavior:** document the default, forward the operator override through development tasks, include the setting in relevant test cache inputs, and keep root environment loading/test isolation intact. The isolated load API explicitly overrides the policy to `true` after inheriting the parent environment.
- **Seam / test:** configuration parsing proves absent/false/true/invalid handling; the runner process-launch seam proves the explicit override survives a parent value of `false`. These tests do not prove a real SMTP/benchmark journey, which is covered by the local smoke.
- **Verification:** `npm run load:test`; `npx eslint load-tests/run.mjs load-tests/test/*.mjs --max-warnings 0`; inspect a Turbo dry-run summary for runtime forwarding/hash declarations using the installed CLI documentation if needed.
- **Acceptance:** configuration and rollout portions of AC-1, AC-10, AC-12, AC-15.

### Slice 4 — Persistence failures, uniqueness, and restoration are verified

- **Files:** add `apps/api/src/auth/infrastructure/sign-up-flow.spec.ts` following the existing opt-in SQL probes; extend the API/use-case integration tests where needed. Keep schema and migrations unchanged.
- **Seam / test:** execute registration against actual transactional repositories to verify rollback on activation/signing failure, committed active status/version, absence of confirmation-token rows, and concurrent case-insensitive uniqueness. Observe account/session behavior through the existing public ports and HTTP seam; use direct token-row checks only for the required persistence contract. Verify older pending accounts/links and temporary active sessions remain compatible when the policy changes.
- **Verification:** with an explicitly selected migrated loopback database, `RUN_DB_PROBE=1 npm run test -w api`; existing confirmation, sign-in, reset, and guard suites remain regression checks. Use disposable unique identities and clean up only fixtures owned by these tests.
- **Acceptance:** AC-7, AC-8, AC-12, AC-13, AC-14, AC-15.

### Slice 5 — Operators can release and restore the behavior

- **Files:** `.adrs/0011-temporary-registration-without-email-confirmation.md`, `.docs/ARCHITECTURE.md`, `.docs/QA.md`, `.docs/DEVELOPMENT.md`, `README.md`, and this plan's final evidence/checklist.
- **Behavior:** document both HTTP results, startup configuration, default behavior, staged frontend/API deployment, rollback, old pending accounts, unproven email ownership, and the remaining email dependencies. Adjust old signup/confirmation QA prerequisites so they explicitly select the intended policy.
- **Seam / test:** documentation checked against implemented contracts and real package scripts. Complete the global gates and local smoke/browser checks below; report unavailable checks honestly.
- **Delivery:** report the implemented behavior, ADR, changed files, dependencies, checks, and remaining manual work. Apply `commit-and-push` after inspecting the complete pending set; use a Conventional Commit, the required OpenCode trailer, existing hooks, and push the current branch without rewriting history.
- **Acceptance:** AC-15 and complete evidence for AC-1 through AC-14.

## Dependencies & additions

No dependency additions/removals, migrations, infrastructure replacement, or production provisioning. Add one API-only environment setting, the smallest policy-validation seam, focused tests, and one ADR. Keep developer `.env` values and generated artifacts out of the change.

## Risks, assumptions & follow-ups

- Newly active accounts do not prove email ownership; this is the user-confirmed temporary tradeoff. Do not label them verified or retrofit a verification field.
- Ordinary sign-in and password recovery remain email-dependent. A subsequent ordinary login can still fail while delivery is unavailable; document this accepted scope explicitly.
- Pre-existing pending accounts stay pending, including existing expired-link limitations. No bulk activation or resend is included.
- Signing/activation must share the account-creation transaction. Returning a token before commit or creating a session by calling sign-in violates the spec.
- A network/storage failure after commit can leave an active account although the browser reports failure; retries may return 409. Do not promise transparent replay or add idempotency infrastructure.
- Deploy the client supporting both responses first, or keep explicit `true` during staggered deployment; enable the temporary default only once both components are compatible.
- Live checks depend on Docker, local migrated PostgreSQL, Mailpit/monitoring, and browser tooling. Use local connection overrides and preserve pre-existing services/data; record any unavailable prerequisite rather than treating a skipped check as passed.
- Restoration date, improving recovery for old pending accounts, broader email independence, and browser E2E infrastructure remain follow-ups outside this change.

## ADR candidates

- **ADR 0011:** temporary active registration without email ownership proof; API-only reversible policy; direct transactional first-session issuance; compatibility with existing pending accounts and the original confirmation implementation. Reference ADRs 0002–0004 and 0009 without rewriting their historical records.

## Quality checks (from QA.md)

- [x] Focused red/green API and client tests for each slice.
- [x] `npm run lint`
- [x] `npm run check-types`
- [x] `npm run test`
- [x] `npm run build`
- [x] `npm run load:test`
- [x] `npx prettier --check "**/*.{ts,tsx,md}"`
- [x] ESLint and Prettier checks for changed `.mjs`, JSON, and operator/config files.
- [x] `RUN_DB_PROBE=1 npm run test -w api` with explicit loopback `DATABASE_URL` and migrated PostgreSQL.
- [ ] `npm run load:smoke` — blocked: port 4318 is allocated by another Docker project's `docker-alloy-1`; not stopped (not ours). with local prerequisites, checking report and owned-fixture cleanup.
- [x] Browser/manual checks below, or an explicit explanation of unavailable tooling.
- [x] Mandatory commit hooks and push, with actual results recorded after implementation.

`npm run test:e2e` does not exist and will not be claimed as a completed gate. Do not run full load/stress profiles for this scope.

## Manual QA

1. Select the documented local PostgreSQL URL without editing private `.env`; start only the necessary local infrastructure and apply existing migrations. Start the API with confirmation absent or `false`, and start the existing Vite client.
2. With an unavailable configured email adapter, register a disposable unique address. Expect `/app/home`, a stored JWT, successful `/api/v1/auth/me`, an active account with version 1, no confirmation-token row, and no registration email or fallback body. Reload and confirm access remains available.
3. Submit mismatched/short passwords and duplicate email with different letter case. Expect accessible existing errors, no extra account/session, and a disabled submit control while pending. Check keyboard navigation, visible focus, and a narrow viewport.
4. Restart the API with confirmation `true`; register a different disposable address through a local capture provider. Expect the original check-email view, pending account, and confirmation link. Consume the link and confirm the established authenticated flow. A failing delivery adapter must retain the original 502 compensation.
5. Verify an older pending fixture remains pending, its valid old link still works, and restoring the policy preserves accounts/sessions created in temporary mode. A stale/invalid token must fail protected access; a transient API outage must preserve the existing retryable guard behavior.
6. Run the isolated local load smoke and inspect cleanup. Remove only the disposable fixtures created for this QA; preserve existing data/volumes and any services that were already running.

## Rollback

Set `ACCOUNT_CONFIRMATION_REQUIRED=true` and restart the API to restore confirmation for future registrations. The same frontend handles both responses. Active accounts and sessions created during the temporary period remain governed by the existing session rules; neither configuration restoration nor code rollback reverses their activation. A full code rollback must use a compatible frontend/API pair and preserve all database data and confirmation infrastructure.

## Approval

- [x] Approved by the user on 2026-12-12 — scope as written above.
