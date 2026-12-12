# Professional UI redesign of all existing pages

- **Spec:** 010-ui-redesign
- **Status:** ready-for-implementation
- **Created:** 2026-12-12
- **Last updated:** 2026-12-12 (D-11 added during implementation)
- **Source:** create-spec / feature-concept session; user confirmed the consolidated scope ("confirmado").

## Problem & motivation

Every screen in `apps/app` was built without the mandated UI skills (`frontend-design`, `web-design-guidelines`), and they look plain and unprofessional. A single global stylesheet (`apps/app/src/index.css`) styles bare HTML elements. Pages are a narrow column with a serif heading and full-width buttons. The browser tab still reads "Hello World", and `/app/home` is a "Hello World" placeholder. For a platform that sells senior AI "experts" to business leaders, the first screens a user sees undermine trust. The fix is done when every existing page and state uses one elegant dark design language, and committed before/after screenshots show the difference.

## Goals / non-goals

- **Goals:**
  - Redesign every existing route and visible state of `apps/app` with a new "Executive editorial" dark-only visual direction and the placeholder brand **Expert Studio**.
  - Introduce Tailwind CSS v4 and shadcn/ui as the UI foundation. Reusable primitives live in `packages/ui` (`@repo/ui`) and are driven by semantic dark tokens.
  - Capture before/after screenshots of the six essential screens with the Playwright MCP into a committed `.screenshots/` folder. Capture the before screenshots before any UI change.
  - Install the missing `web-design-guidelines` skill. Load it and `frontend-design` before implementing, and pass a final guidelines review.
  - Rewrite `.docs/DESIGN.md` and update `.docs/DESIGN_SYSTEM.md`, `.docs/ARCHITECTURE.md`, `.docs/QA.md`, and `AGENTS.md`/`.docs/AGENTS.md` quick facts where they change. Record the foundation decision in ADR 0010.
- **Non-goals:**
  - Change behavior, routing, guards, API calls, token storage, validation rules, or state machines of any page.
  - Change existing user-facing strings (headings, labels, buttons, status/error messages, link texts).
  - Light theme or a theme toggle.
  - New product features on `/app/home`: it gets an app shell and an empty state only.
- **Explicitly out of scope:**
  - Integrating `specs/cadastro-sem-confirmacao-email.md` (sign-up without email confirmation). That spec is implemented later and inherits the new visuals.
  - Mobile/tablet screenshots (layouts must still be responsive; only desktop is captured).
  - Visual regression tooling in CI, `npm run test:e2e`, or Playwright test suites.
  - Choosing a real product name. "Expert Studio" is a placeholder.
  - API (`apps/api`), database, infrastructure, or observability changes.

## Users & jobs to be done

- A business leader evaluating the platform opens sign-up or sign-in and should immediately see a credible, polished product.
- A returning user completes sign-in, password recovery, or account confirmation quickly, with clear feedback in every state.
- The team reviewing the PR compares `_before` and `_after` screenshots without running the app.
- Future feature work composes `@repo/ui` primitives and tokens instead of writing one-off CSS.

## Domain model & vocabulary

- **Expert:** a custom AI agent acting as a senior specialist (CEO, CMO, CTO Expert), per `.docs/BUSINESS.md`. The auth brand panel presents these three profiles as product context; it adds no domain behavior.
- **Expert Studio:** placeholder brand name, defined once in a single app constant (for example `apps/app/src/brand.ts`). It is used by the wordmark and the document `<title>`.
- **Essential screen:** one of the six screens captured in `.screenshots/` (see Behavior).
- **Before / after screenshot:** `.screenshots/<screen>_before.png` (current UI, captured before any change) and `.screenshots/<screen>_after.png` (redesigned UI). Both are captured at the same URL, state, and viewport.

## Scope in code

- `apps/app/src/index.css` [current] → replaced by the Tailwind v4 entry stylesheet with dark semantic tokens and font imports [target].
- `apps/app/vite.config.ts` [current] → adds the Tailwind v4 Vite plugin [target].
- `apps/app/package.json` [current] → depends on `@repo/ui`, Tailwind, and `@fontsource` packages (Fraunces, Inter) [target].
- `apps/app/index.html` [current, title "Hello World"] → `<title>Expert Studio</title>`, `color-scheme: dark` [target].
- `apps/app/src/auth/{sign-in,sign-up,confirm-account,forgot-password,reset-password}/*Page.tsx` [current] → restyled with shared auth layout and `@repo/ui` primitives; logic untouched [target].
- `apps/app/src/auth/route-guard/RouteGuard.tsx` [current] → "Checking your session…" and "Unable to verify your session." states restyled [target].
- `apps/app/src/App.tsx` `AppHomePage` [current placeholder] → app shell (header with wordmark) plus a designed empty state; it keeps the existing heading and placeholder copy so QA.md steps stay valid [target].
- `packages/ui` [current: starter `button`, `card`, `code`, no shadcn] → shadcn/ui setup (`components.json`, `cn` util, primitives such as Button, Input, Label, Card, Alert, plus a Spinner/status component), exported via `./*` [target]. Starter components that are no longer used are removed.
- `apps/app/src/auth/layout/` (new) — shared `AuthLayout` (split brand panel and form column) [target].
- `.mcp.json` (new) — registers the Playwright MCP server (`@playwright/mcp`) for this project [target].
- `.screenshots/` (new, committed) — 12 PNG files [target].
- `.agents/skills/web-design-guidelines/` and `.claude/skills/web-design-guidelines/` plus `skills-lock.json` — installed skill [target].
- Docs: `.docs/DESIGN.md`, `.docs/DESIGN_SYSTEM.md`, `.docs/ARCHITECTURE.md`, `.docs/QA.md`, `AGENTS.md` and `.docs/AGENTS.md` quick facts; new `.adrs/0010-ui-foundation-and-dark-direction.md` [target].

## Behavior

### Happy path

1. **Preparation (before any UI change):** install the `web-design-guidelines` skill, register the Playwright MCP in `.mcp.json`, start the real stack (`npm run infra:up`, `npm run db:migrate`, `npm run dev`), and create and confirm a QA user through the existing flows.
2. **Before capture:** with the Playwright MCP at a 1440×900 desktop viewport, capture the six essential screens of the current UI into `.screenshots/`:

   | Screen file prefix | URL / state                                                                                                          |
   | ------------------ | -------------------------------------------------------------------------------------------------------------------- |
   | `sign-in`          | `/auth/sign-in`, empty form                                                                                          |
   | `sign-up`          | `/auth/sign-up`, empty form                                                                                          |
   | `forgot-password`  | `/auth/forgot-password`, empty form                                                                                  |
   | `reset-password`   | `/auth/reset-password?token=qa-screenshot-token`, form (the page renders the form for any token without an API call) |
   | `confirm-account`  | `/auth/confirm-account` without token, "invalid link" state                                                          |
   | `app-home`         | `/app/home` signed in as the QA user, after the session check resolves                                               |

   For the guest-only screens, capture with no `auth_token` in storage. Capture `app-home` after signing in through the UI.

3. Commit the before screenshots (or keep them staged) before the first UI change, so the history proves they show the original UI.
4. **Implementation:** load `frontend-design` and `web-design-guidelines`, set up Tailwind v4 and shadcn/ui in `packages/ui`, then restyle every route and state in the new direction (see UX & accessibility).
5. **After capture:** repeat step 2 at the same URLs, state, and viewport, writing `<screen>_after.png`.
6. **Review:** run a `web-design-guidelines` review over the changed UI files, fix every violation, check contrast, and run the QA checks.

### Edge cases & failure modes

- **Empty / single / very large data:** Not applicable — the pages render forms and fixed messages, not data collections. Long error messages from the API must wrap inside the alert without overflowing the form column.
- **Stale / missing / untrusted data:** API error messages keep their current text-only rendering (no HTML injection). `confirm-account` and `reset-password` without a token keep their current invalid-link states, restyled.
- **Duplicate submit / retries / concurrency / idempotency:** Submit buttons keep their existing `disabled` + in-flight label behavior ("Signing in…", "Creating account…", "Sending link…", the reset label). The redesign adds a visual spinner but does not change the disabling logic. Retry buttons keep their handlers.
- **Recoverable vs operator-only failures:** If the stack cannot start, `app-home` cannot be captured. The implementer reports it as blocked rather than faking the screen by mocking `/auth/me`. The other five screens need only the Vite dev server.
- **Missing before screenshot:** Once UI files have changed, a missing before screenshot cannot be recreated from the working tree. Recreate it from the pre-change commit (`git stash` or a worktree at the base commit), never from the redesigned UI.

### Loading, empty & offline states

Every existing state is redesigned, not only the six captured screens:

- Submitting states on all forms: spinner inside the primary button plus the existing label.
- `confirm-account`: loading ("Confirming your account…"), invalid link, and generic error with "Try again".
- `reset-password`: invalid link (with "Request a new link" / "Back to sign in") and form.
- `sign-up` and `forgot-password`: success messages, styled as success callouts with an icon and text.
- Route guard: "Checking your session…" as a centered, branded loading view; "Unable to verify your session." as an error view with a keyboard-reachable "Retry".
- `/app/home`: app shell plus an empty state that keeps the existing heading and placeholder text.

## UX & accessibility

- **Direction — "Executive editorial", dark only:**
  - Warm graphite background (around `#121110`) with layered, slightly lighter surfaces for cards and inputs.
  - Warm off-white foreground, with muted text for secondary copy.
  - A single deep-teal accent, brightened for AA contrast on dark, used for primary actions, focus rings, and highlights.
  - Status colors for success, error, and warning, always paired with an icon and text.
  - Headings in Fraunces (serif), body and UI in Inter. Both are self-hosted via `@fontsource`; no external font CDN.
  - Restrained motion (subtle fade/translate on mount, transitions on hover/focus), disabled under `prefers-reduced-motion`.
  - The final palette values are chosen during implementation under the constraints above and documented in `.docs/DESIGN.md`.
- **Auth layout:**
  - At desktop widths, a split screen: a brand panel with the Expert Studio wordmark, a one-line value proposition, and the three expert profiles (CEO, CMO, CTO) with short descriptions from `.docs/BUSINESS.md`, set in a deeper tone with a subtle teal glow. The form column sits in an elevated card or on the surface.
  - Below roughly 1024 px, the brand panel collapses to a compact wordmark header, and the form takes the full width.
- **App shell (`/app/home`):** a top header with the wordmark, and a content area with the empty state. No navigation items for features that do not exist.
- **Copy:** all existing strings stay byte-identical. Added copy is limited to the brand panel, subtitles under headings, the document title, and the cross-navigation links of D-11. Added copy is in English.
- **Accessibility (WCAG 2.2 AA):**
  - Text contrast ≥ 4.5:1 (≥ 3:1 for large text and UI component boundaries).
  - Visible `:focus-visible` rings on every interactive element.
  - Labels stay associated with inputs, and `aria-describedby` hints and errors are preserved.
  - Existing `role="status"`/`role="alert"` semantics are preserved.
  - One `<main>` and one `<h1>` per page.
  - Brand panel imagery is decorative (`aria-hidden`) or has text alternatives.
  - Logical tab order: the form comes before secondary links.
- **Responsiveness:** usable without horizontal scroll from 360 px to 1920 px wide. Only desktop is screenshotted.
- **Tokens/components:** colors, radii, and spacing come from semantic CSS variables (`--background`, `--foreground`, `--card`, `--muted`, `--primary`, `--ring`, `--destructive`, and others) declared once. Components never hard-code hex values.

## Technical approach

- **Architecture and layer ownership:** UI-only change in `apps/app` (composition, layouts, pages) and `packages/ui` (primitives, `cn`, token-consuming components). Page logic (state, `apiFetch`, navigation) is untouched; only JSX structure and class names change. App-specific composition (`AuthLayout`, brand panel, app shell) stays in `apps/app`. Generic primitives go to `@repo/ui`.
- **Public seam / interface:** `@repo/ui/<component>` imports (existing `./*` export map). Tokens are exposed as CSS variables in the app's Tailwind entry stylesheet. `packages/ui` sources must be included in Tailwind's content scanning (`@source`).
- **Data flow, persistence, and source traceability:** Not applicable — no data, API, or storage changes.
- **External boundaries and adapters:** The Playwright MCP (`@playwright/mcp`) is a dev-time tool registered in `.mcp.json`; it is not a runtime dependency. Install `web-design-guidelines` from its published source (vercel-labs agent-skills) with the repo's skills tooling, so that `skills-lock.json` records it. The implementer verifies the source before installing and stops to ask if it cannot be found.
- **Security, privacy, and observability:** Screenshots must not show real personal data, secrets, or JWTs. Use a QA user with a fictional name and email, and keep devtools and storage out of the frame. Fonts are self-hosted, so the app makes no third-party requests. No telemetry changes.
- **Migration, rollout, flag, and rollback:** No flag. Single PR, rolled back by reverting it. The before screenshots stay in history.

## Decisions

- **D-1 — Redesign all pages and states; screenshot only six essential screens:** consistency requires every state to share the new components; the screenshots prove the change without exploding the checklist. Rejected: screenshotting every state (noise); redesigning only the essential screens (mixed visual languages). ADR: no. Verified by: `apps/app/src/App.tsx`.
- **D-2 — New "Executive editorial" direction, dark only:** user chose a new direction (option A) and dark-only theme; it replaces the pastel light-only guidance in `.docs/DESIGN.md`. Rejected: refine current pastel palette; "technical precision" (Linear-like) and "human warmth" directions; light or dual theme. ADR: yes (0010). Verified by: `.docs/DESIGN.md` (superseded).
- **D-3 — Tailwind CSS v4 + shadcn/ui in `packages/ui`:** matches the `.docs/DESIGN_SYSTEM.md` target foundation and scales to future features. Rejected: plain CSS with tokens. ADR: yes (0010). Verified by: `.docs/DESIGN_SYSTEM.md`, `packages/ui/package.json`.
- **D-4 — Playwright MCP registered in project `.mcp.json` for screenshots:** user explicitly requires the Playwright MCP; none is configured today. Rejected: `playwright-cli` skill only (kept as fallback if the MCP cannot run); a scripted `@playwright/test` screenshot command. ADR: no. Verified by: absence of `.mcp.json` at repo root.
- **D-5 — `.screenshots/` committed, PNG, desktop 1440×900, `<screen>_before.png` / `<screen>_after.png`:** user chose desktop only. The folder name corrects the typo `.screeshots` from the request. Rejected: gitignored folder (PR reviewers could not see the comparison); mobile captures. ADR: no. Verified by: `.gitignore`.
- **D-6 — Install `web-design-guidelines` and make it and `frontend-design` mandatory:** `.docs/AGENTS.md` requires both, but only `frontend-design` is installed. Rejected: proceeding with `frontend-design` only. ADR: no. Verified by: `.agents/skills/`, `skills-lock.json`.
- **D-7 — Existing strings unchanged; added copy in English; brand placeholder "Expert Studio" in one constant:** keeps Vitest assertions and `.docs/QA.md` steps valid and makes renaming trivial. Rejected: rewriting copy; Portuguese UI. ADR: no. Verified by: `apps/app/src/**/*.test.tsx`, `.docs/QA.md`.
- **D-8 — Capture `app-home` against the real stack with a real QA session:** faithful to production behavior. Rejected: mocking `/auth/me` in the browser. ADR: no. Verified by: `apps/app/src/auth/route-guard/RouteGuard.tsx`.
- **D-9 — Self-hosted fonts via `@fontsource` (Fraunces, Inter):** no third-party requests, deterministic screenshots. Rejected: Google Fonts CDN. ADR: no (covered in 0010 context). Verified by: `apps/app/package.json`.
- **D-10 — Independent of `cadastro-sem-confirmacao-email`:** redesign the current sign-up success state; the later spec inherits the visuals. ADR: no. Verified by: `specs/cadastro-sem-confirmacao-email.md`, `apps/app/src/auth/sign-up/SignUpPage.tsx`.
- **D-11 — Cross-navigation links between auth pages (added during implementation, user-approved 2026-12-12):** sign-in links to "Forgot password?" (`/auth/forgot-password`) and "Create an account" (`/auth/sign-up`); sign-up links to "Sign in" (`/auth/sign-in`); forgot-password links "Back to sign in". Links only, no routing or behavior change. Rejected: leaving the pages without a way between them. ADR: no. Verified by: `apps/app/src/auth/*/*Page.tsx`.

## Test strategy & seams

- **Client render seam (Vitest + Testing Library, existing):** every existing `apps/app/src/**/*.test.tsx` and `api-client.test.ts` passes. Assertions on text, roles, labels, and navigation stay unchanged; editing an assertion to make it pass is a regression unless the assertion only targeted a CSS class name. This catches behavior/semantic regressions from the JSX restructuring. It misses visual quality.
- **New render tests (light):** `AuthLayout` renders the brand panel with the "Expert Studio" wordmark and exactly one `<h1>` from the page. `document.title` is "Expert Studio". The app shell renders the wordmark on `/app/home`. Follow `tdd` red-green for these.
- **Visual seam (manual, Playwright MCP):** the 12 screenshots are the independent source of truth for the visual change. Reviewers compare pairs.
- **Guidelines review:** a `web-design-guidelines` review of changed UI files reports no open violations. The result is summarized in the PR or implementation report.
- **Accessibility seam (manual):** keyboard-only pass through each essential screen (visible focus, logical order). Check contrast of text, muted text, the primary button, and the focus ring against the token values, recording the ratios in `.docs/DESIGN.md`.
- **Quality gates:** `npm run lint`, `npm run check-types`, `npm run test`, `npm run build` all pass.

## Acceptance criteria

- [x] AC-1 — Given the repository before any UI change, when the implementation starts, then `.screenshots/` contains `sign-in_before.png`, `sign-up_before.png`, `forgot-password_before.png`, `reset-password_before.png`, `confirm-account_before.png` and `app-home_before.png`, captured with the Playwright MCP at 1440×900, and git history shows them added before or with unchanged UI files (never generated from the redesigned UI).
- [x] AC-2 — Given the redesign is complete, when `.screenshots/` is listed, then each of the six screens also has a `<screen>_after.png` captured at the same URL, state, and 1440×900 viewport, and the folder is committed (not gitignored).
- [x] AC-3 — Given a desktop browser at 1440×900 with no stored token, when a user opens `/auth/sign-in`, `/auth/sign-up`, `/auth/forgot-password` or `/auth/reset-password?token=x`, then the page shows the dark split layout with the "Expert Studio" brand panel presenting the CEO, CMO and CTO experts beside the form, using Fraunces headings and Inter body text.
- [x] AC-4 — Given a viewport 390 px wide, when any auth page is opened, then the brand panel collapses to a compact wordmark header, the form spans the width, and there is no horizontal scroll.
- [x] AC-5 — Given any page in any state (form, submitting, success, invalid link, generic error, session checking, session unavailable, home), when it renders, then it uses only the dark theme tokens, and all existing headings, labels, button labels, and status/error messages are identical to the current text.
- [x] AC-6 — Given a signed-in user, when they open `/app/home`, then after the session check they see an app shell with the "Expert Studio" wordmark header and a designed empty state containing the existing heading and placeholder copy, and the browser tab title reads "Expert Studio".
- [x] AC-7 — Given a keyboard-only user on any essential screen, when they Tab through the page, then every interactive element shows a visible focus ring, focus order follows form fields → submit → secondary links, and `role="status"`/`role="alert"` messages are still announced.
- [x] AC-8 — Given the final token values, when contrast is measured, then body text, muted text, and the primary button label meet ≥ 4.5:1, and focus rings and input borders meet ≥ 3:1 against their backgrounds, with ratios recorded in `.docs/DESIGN.md`.
- [x] AC-9 — Given the redesigned code, when `npm run lint`, `npm run check-types`, `npm run test` and `npm run build` run, then all pass, and no existing test assertion on text, role, label, or navigation was changed (negative case: a removed or rewritten text assertion fails review).
- [x] AC-10 — Given the repository after implementation, when a reviewer inspects it, then `web-design-guidelines` is installed (recorded in `skills-lock.json`), `.mcp.json` registers the Playwright MCP, and a guidelines review of the changed UI reports no open violations.
- [x] AC-11 — Given the repository after implementation, when the docs are read, then `.docs/DESIGN.md` describes the dark "Executive editorial" direction and tokens (light theme no longer mandated), `.docs/DESIGN_SYSTEM.md` describes the Tailwind v4 + shadcn/ui setup in `packages/ui` as current, `.docs/ARCHITECTURE.md` lists Tailwind/shadcn in the `apps/app` stack, `.docs/QA.md` documents the before/after screenshot procedure with the Playwright MCP, and `.adrs/0010-ui-foundation-and-dark-direction.md` records D-2 and D-3 with rejected alternatives.
- [x] AC-12 — Given the redesigned app running locally, when any page loads, then no request is made to a third-party font or asset host (negative case).

## Open questions & assumptions

None open. Settled assumptions:

- The folder name is `.screenshots` (typo `.screeshots` corrected, confirmed in session).
- The brand placeholder is "Expert Studio" (typo "Expert Stusio" corrected, confirmed in session).
- `reset-password?token=qa-screenshot-token` renders the form without an API call (verified in `ResetPasswordPage.tsx`).

## Handoff to implement-me

- **Order is mandatory:** (1) install `web-design-guidelines` and add `.mcp.json`; (2) start the stack, create and confirm a QA user (fictional data); (3) capture and commit the six `_before` screenshots; (4) only then touch UI code.
- Load `frontend-design`, `web-design-guidelines` and `shadcn` before writing UI. Follow `.docs/DEVELOPMENT.md` conventions.
- Do not change page logic, API calls, or strings. If a component restructure requires changing a test, only class/structure selectors may change, never text/role/label assertions.
- If the Playwright MCP cannot be started in the implementer's environment, use the `playwright` skill (`playwright-cli`) as the fallback, keep the same viewport and file names, and report the substitution.
- Documentation updates listed in AC-11 describe the new state as [current] only once the code lands in the same change. Remove the stale "pastel / light theme only" guidance.
- Follow-ups (not in this spec): real product name; implementing `cadastro-sem-confirmacao-email` on the new UI; automated visual regression / `test:e2e`.
- Manual QA data: QA user with a fictional name (for example "Ada Example", `qa.redesign@example.com`), created through `/auth/sign-up` and confirmed through the emailed link (console email adapter in local dev per `.docs/QA.md`).
