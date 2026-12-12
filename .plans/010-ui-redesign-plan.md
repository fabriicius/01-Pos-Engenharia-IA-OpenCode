# Implementation plan — Professional UI redesign of all existing pages

- **Spec:** specs/010-ui-redesign.md
- **Status:** approved
- **Created:** 2026-12-12

## Objective

Every route and state of `apps/app` uses one dark "Executive editorial" design language under the placeholder brand Expert Studio. The look is built on Tailwind v4 + shadcn/ui primitives in `@repo/ui`. Committed `.screenshots/<screen>_before.png` / `_after.png` pairs (Playwright MCP, 1440×900) prove the change, and docs and ADR 0010 describe the result.

## Context loaded

- **AGENTS.md files read:** `AGENTS.md`, `.docs/AGENTS.md` (no nested AGENTS.md in `apps/app` or `packages/ui`).
- **Context pack read:** `.docs/ARCHITECTURE.md`, `.docs/DEVELOPMENT.md`, `.docs/RULES.md`, `.docs/QA.md`, `.docs/BUSINESS.md`, `.docs/DESIGN.md`, `.docs/DESIGN_SYSTEM.md`.
- **Skills loaded:** `frontend-design`, `shadcn` (rules read from `SKILL.md`; its auto `info` command fails at the monorepo root and must be run with `-c apps/app`). `web-design-guidelines` is not installed; Slice 0 installs it. `tdd` is loaded before Slice 3 tests.
- **Verified in code/config:**
  - `apps/app/package.json`: React 19.2, React Router 7, Vite 8, no Tailwind, no `@repo/ui` dependency.
  - `apps/app/src/index.css`: global element-level CSS, partial pastel palette.
  - `apps/app/index.html`: title "Hello World".
  - `apps/app/src/App.tsx`: 6 routes; `AppHomePage` is inline.
  - `packages/ui`: starter `button` / `card` / `code`, export map `./* → ./src/*.tsx`, unused by the app.
  - `.gitignore`: no `.screenshots` entry.
  - No `.mcp.json`.
  - `ResetPasswordPage.tsx`: any `?token=` renders the form without an API call.
  - `.docs/QA.md` sign-up step 1 says "no dark mode", so it must change.
- **Target items not yet implemented:** shadcn foundation (`.docs/DESIGN_SYSTEM.md` [target]); `npm run test:e2e` stays [target] and is out of scope.

## Decisions carried from the spec

- D-1 Redesign all pages and states; screenshot six essential screens — ADR: not needed.
- D-2 Dark-only "Executive editorial" direction — ADR: `.adrs/0010-ui-foundation-and-dark-direction.md`.
- D-3 Tailwind v4 + shadcn/ui in `packages/ui` — ADR: same 0010.
- D-4 Playwright MCP registered in `.mcp.json`, with `playwright-cli` as the reported fallback.
- D-5 `.screenshots/`, committed, PNG, 1440×900, `<screen>_before|after.png`.
- D-6 Install `web-design-guidelines`; use it and `frontend-design`.
- D-7 Existing strings unchanged; "Expert Studio" in one constant.
- D-8 `app-home` captured against the real stack.
- D-9 Self-hosted fonts via `@fontsource`.
- D-10 Independent of `cadastro-sem-confirmacao-email`.

## Design plan (frontend-design pass)

**Subject:** a platform where business leaders delegate work to senior AI experts (CEO, CMO, CTO). **Audience:** executives evaluating the product. **Primary job of these screens:** get the user in quickly while conveying senior, trustworthy judgment.

**Color (dark only, warm, no pure-black tell):**

| Token     | Hex       | Role                                                           |
| --------- | --------- | -------------------------------------------------------------- |
| Graphite  | `#161412` | page background                                                |
| Ember     | `#1F1C19` | cards, inputs, raised surfaces                                 |
| Ash line  | `#3A352F` | borders, separators                                            |
| Ivory     | `#EEE8DE` | foreground text                                                |
| Stone     | `#A69D90` | muted / secondary text                                         |
| Deep teal | `#5DB3A6` | primary actions, focus ring, links (on-primary text `#0F2421`) |
| Brick     | `#E5806E` | destructive text/border on a tinted surface                    |

All pairs are checked for AA in Slice 2, and the ratios are recorded in `.docs/DESIGN.md`. Values may shift slightly to meet AA, but the roles stay fixed.

**Type:**

- Fraunces (variable, optical size) for display and headings, with a soft "WONK"-free cut at weight 400–500 and tight tracking at display sizes.
- Inter for UI and body.
- Scale on a 1.25 ratio: 14 / 16 / 20 / 25 / 31 / 39 / 61 px.
- Body line-height 1.55, form column measure ≤ 28rem.

**Layout:**

```
Desktop ≥1024px (auth)                       Mobile <1024px (auth)
┌──────────────────────┬─────────────────┐   ┌───────────────────┐
│ Expert Studio        │                 │   │ Expert Studio     │
│                      │  Sign in        │   ├───────────────────┤
│ Senior judgment,     │  subtitle       │   │ Sign in           │
│ on call.             │  [ Email     ]  │   │ [ Email        ]  │
│                      │  [ Password  ]  │   │ [ Password     ]  │
│ CEO  strategy…       │  [  Sign in  ]  │   │ [   Sign in    ]  │
│ CMO  growth…         │  links          │   │ links             │
│ CTO  architecture…   │                 │   └───────────────────┘
│ (teal glow, bottom)  │                 │
└──────────────────────┴─────────────────┘
       ~55%                  ~45%
```

- Everything is left-aligned. The form column is vertically centered.
- The brand panel is a deeper tone than the page, with a single radial teal glow anchored bottom-left.
- The app shell is a slim top header (wordmark left), with the content area holding an `Empty` state.

**Principles:**

- The one bold element is the Fraunces display line in the brand panel ("Senior judgment, on call.") together with the expert roster, set as a typographic list (role monogram in Fraunces, one-line focus in Inter). The roster is not cards and has no numbering.
- Everything else stays quiet: one radius scale (inputs/buttons 8px, panels 14px), no drop shadows except a subtle elevation on the form card, and no gradients other than the single glow.
- Motion: one page-load reveal of the brand panel text (opacity/translate, 400ms), off under `prefers-reduced-motion`. Buttons and inputs get color transitions only.

**Review against generic defaults:**

- Default trait 2 (near-black plus one bright acid accent) is avoided: the background is a warm graphite, not `#0B0B0B`/`#111`, and the accent is a desaturated deep teal used sparingly.
- Template chrome is rejected: no all-caps eyebrows, no "A · B · C" meta strings, no `→` on buttons, no monospace labels, no 01/02/03.
- The SaaS card kit is rejected: the roster is typographic, and only the form sits on a surface.

## Approach

UI-only change in two layers:

- `packages/ui` gains the shadcn foundation: `components.json`, a `cn` util, primitives added through the CLI, and a `globals.css` with Tailwind v4 `@theme inline` tokens.
- `apps/app` imports that stylesheet, adds the Tailwind Vite plugin and `@fontsource` fonts, and composes an `AuthLayout`, a brand panel, and an `AppShell`.

Each page's JSX is restructured around `Field`/`Input`/`Button`/`Alert`/`Spinner`. Its state machine, handlers, ids, `role`s and strings are left untouched, so the existing Vitest suite is the regression net. Screenshots and the skill/MCP setup bracket the code work.

## Work breakdown (vertical slices)

### Slice 0 — Tooling and before evidence (no UI change)

- **Files:**
  - `.mcp.json` (new: `playwright` server → `npx @playwright/mcp@latest`).
  - `web-design-guidelines` skill installed with `npx skills add vercel-labs/agent-skills --skill web-design-guidelines` (source verified first), which writes `.agents/skills/`, `.claude/skills/` and `skills-lock.json`.
  - `.screenshots/*_before.png` (6 files).
- **Seam / test:** the screenshots are the visual source of truth.
- **Verification:**
  1. `npm run infra:up`, `npm run db:migrate`, `npm run dev`.
  2. Create a QA user "Ada Example" / `qa.redesign@example.com` via `/auth/sign-up` and confirm it via the console-fallback link.
  3. Capture the 6 screens at 1440×900 with the Playwright MCP.
  4. Commit `chore(ui): capture pre-redesign screenshots and tooling`, so history shows the before images precede UI edits.
- **Constraint:** the Playwright MCP is only callable from a session that loaded `.mcp.json`. This session started before `.mcp.json` existed, so the MCP tools may not be available until Claude Code is restarted. If so, I stop and ask you to restart, or use the `playwright-cli` fallback with your OK (reported per the spec handoff).

### Slice 1 — UI foundation (Tailwind v4 + shadcn in `@repo/ui`)

- **Files:**
  - `packages/ui/package.json`: deps `tailwindcss`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, the shadcn primitive peer deps; export map adds `./components/*`, `./lib/*`, `./globals.css`.
  - `packages/ui/components.json`, `packages/ui/src/lib/utils.ts`, `packages/ui/src/styles/globals.css`.
  - `packages/ui/src/components/{button,input,label,field,card,alert,spinner,separator,empty}.tsx` via `npx shadcn@latest add` with `-c packages/ui`.
  - Remove starter `src/{button,card,code}.tsx` (verified unused).
  - `apps/app/package.json` (`@repo/ui`, `tailwindcss`, `@tailwindcss/vite`, `@fontsource-variable/fraunces`, `@fontsource-variable/inter`), `apps/app/components.json`, `apps/app/vite.config.ts`, `apps/app/src/index.css` (Tailwind entry: imports ui globals and fonts, `@source` for `packages/ui`).
- **Seam / test:** existing Vitest suite still passes (jsdom ignores CSS). `npm run build` proves Tailwind compiles across workspaces.
- **Verification:** `npm run lint`, `npm run check-types`, `npm run test`, `npm run build`.

### Slice 2 — Dark token system and brand constant

- **Files:** `packages/ui/src/styles/globals.css` (semantic tokens `--background`, `--foreground`, `--card`, `--muted`, `--muted-foreground`, `--primary`, `--primary-foreground`, `--border`, `--input`, `--ring`, `--destructive`, `--success`, radius, font families), `apps/app/index.html` (`<title>Expert Studio</title>`, `color-scheme: dark`, `class` for dark if the shadcn base requires it), `apps/app/src/brand.ts` (`BRAND_NAME = "Expert Studio"` and document title helper).
- **Seam / test:** contrast ratios computed with a small node script (scratch, not committed) for each pair and recorded in DESIGN.md.
- **Verification:** ratios ≥ 4.5:1 for text and ≥ 3:1 for ring/border.

### Slice 3 — Auth layout and brand panel

- **Files:** `apps/app/src/auth/layout/AuthLayout.tsx`, `apps/app/src/auth/layout/BrandPanel.tsx`, `apps/app/src/auth/layout/AuthLayout.test.tsx`.
- **Seam / test (tdd red → green):**
  - `AuthLayout` renders the "Expert Studio" wordmark, the CEO/CMO/CTO roster (brand panel), and its children inside a single `<main>`.
  - The brand panel adds no `<h1>`, so the page's heading stays the only `h1`.
- **Verification:** `npm run test -w app`.

### Slice 4 — Sign-in and sign-up

- **Files:** `SignInPage.tsx`, `SignUpPage.tsx` (wrap in `AuthLayout`; `FieldGroup`/`Field`/`Input`; `Button` with `Spinner` while submitting; `Alert` for `role="alert"` error, keeping `id="form-error"`; success `Alert` keeps `role="status"`; secondary links styled with tokens).
- **Seam / test:** existing `SignInPage.test.tsx` and `SignUpPage.test.tsx` pass with no text/role/label assertion edits.
- **Verification:** `npm run test -w app`; manual check in the browser.

### Slice 5 — Forgot, reset, confirm-account

- **Files:** `ForgotPasswordPage.tsx`, `ResetPasswordPage.tsx`, `ConfirmAccountPage.tsx` (same composition, invalid-link and error states as `Alert` with recovery links/buttons, loading state with `Spinner` + `role="status"`).
- **Seam / test:** the existing three test files are unchanged and passing.
- **Verification:** `npm run test -w app`.

### Slice 6 — Route guard states and app shell

- **Files:** `RouteGuard.tsx` (checking: centered branded status with `Spinner`; unavailable: `Alert` + "Retry" `Button`), `apps/app/src/app-shell/AppShell.tsx`, `apps/app/src/app-shell/AppHomePage.tsx` (moved out of `App.tsx`; `Empty` with the existing "Hello World" heading and placeholder copy), `App.tsx` (import only), plus an `AppShell` test (wordmark in a `<header>`).
- **Seam / test:** `RouteGuard.test.tsx` and `App.test.tsx` unchanged and passing; the new shell test passes.
- **Verification:** `npm run test -w app`.

### Slice 7 — After evidence and guidelines review

- **Files:** `.screenshots/*_after.png` (6 files).
- **Seam / test:**
  - Capture the same 6 URLs and states at 1440×900 with the Playwright MCP.
  - Run the `web-design-guidelines` review on changed UI files and fix violations.
  - Do a keyboard-only pass and a 390px-wide responsive check (manual, not committed).
- **Verification:** review findings reported as zero open; the screenshot pairs exist.

### Slice 8 — Docs and ADR

- **Files:**
  - `.docs/DESIGN.md`: rewrite with the dark direction, tokens, contrast table, and typography.
  - `.docs/DESIGN_SYSTEM.md`: Tailwind v4 + shadcn current, aliases, how to add components with `-c packages/ui`.
  - `.docs/ARCHITECTURE.md`: `apps/app` and `@repo/ui` stack rows.
  - `.docs/QA.md`: replace "no dark mode", add the before/after screenshot procedure with the Playwright MCP.
  - `AGENTS.md` / `.docs/AGENTS.md` quick facts if the package list changes.
  - `.adrs/0010-ui-foundation-and-dark-direction.md`.
- **Seam / test:** the AC-11 checklist.
- **Verification:** `npx prettier --check "**/*.{ts,tsx,md}"`.

## Dependencies & additions

- `apps/app`:
  - `tailwindcss`, `@tailwindcss/vite`: styling engine (D-3).
  - `@fontsource-variable/fraunces`, `@fontsource-variable/inter`: self-hosted fonts (D-9).
  - `@repo/ui`: shared primitives.
- `packages/ui`:
  - `class-variance-authority`, `clsx`, `tailwind-merge`: shadcn's `cn` and variants.
  - `lucide-react`: icons used by Alert and Spinner.
  - The primitive library shadcn selects at init (Radix or Base UI; the CLI default is accepted and recorded in the ADR).
- Dev-time only: `@playwright/mcp` (run via `npx` from `.mcp.json`, not added to package.json) and the `web-design-guidelines` skill.

## Risks, assumptions & follow-ups

- **Risk:** the Playwright MCP is unavailable in the current session until a restart. Mitigation: pause and ask; the fallback is `playwright-cli`, reported.
- **Risk:** the shadcn CLI may not support this Vite plus `packages/ui` monorepo layout cleanly. Mitigation: hand-write `components.json` aliases and verify with `npx shadcn@latest info -c apps/app`; fall back to adding components with `-c packages/ui`.
- **Risk:** TypeScript 7 / Vite 8 / React 19.2 versions may be newer than shadcn's templates expect. Mitigation: run `check-types` after each add and fix generated code minimally.
- **Risk:** restructuring JSX could break test queries. Mitigation: keep ids, labels, roles, and strings; run tests after each page.
- **Risk:** the brand panel's added copy ("Senior judgment, on call.", roster lines) must be English, and it is the only new copy.
- **Assumption:** Docker is available to run the real stack for the `app-home` capture (D-8). If not, report it as blocked rather than mocking.
- **Follow-ups:** real product name; `cadastro-sem-confirmacao-email` on the new UI; automated visual regression / `test:e2e`.

## ADR candidates

- `.adrs/0010-ui-foundation-and-dark-direction.md` covers Tailwind v4 + shadcn/ui in `@repo/ui`, the dark-only direction superseding the pastel light-only guidance, and self-hosted fonts.

## Quality checks (from QA.md)

- [ ] `npm run lint`
- [ ] `npm run check-types`
- [ ] `npm run test`
- [ ] `npm run build` (assert `apps/app/dist/**` exists)
- [ ] `npx prettier --check "**/*.{ts,tsx,md}"`
- [ ] New `AuthLayout` and `AppShell` tests added and passing; existing suites unchanged

## Manual QA

1. `npm run dev`, then open `/auth/sign-in` at 1440×900. Expect the split layout with the brand panel and roster, Fraunces heading, and dark tokens.
2. Resize to 390px. Expect the panel to collapse to a wordmark header, with no horizontal scroll.
3. Tab through sign-in. Expect visible teal focus rings and the order email → password → submit → links.
4. Submit wrong credentials. Expect the error `Alert` to be announced with the unchanged text.
5. Open `/auth/confirm-account` with no token. Expect the invalid-link alert plus the "Create an account" link.
6. Sign in as the QA user. Expect `/app/home` to show the header wordmark and the empty state; the tab title reads "Expert Studio".
7. Stop the API with a token stored and reload `/app/home`. Expect the "Unable to verify your session." alert and a working Retry.
8. DevTools Network on any page: no third-party font or asset requests.
9. Compare each `.screenshots/<screen>_before.png` with its `_after.png`.

## Rollback

Revert the PR. The before screenshots stay in history (committed in Slice 0). No data or API changes.

## Approval

- [x] Approved by user on 2026-12-12 — scope as written above.
