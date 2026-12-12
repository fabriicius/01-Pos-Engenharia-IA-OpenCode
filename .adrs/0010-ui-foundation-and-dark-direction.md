# ADR 0010 — UI foundation (Tailwind v4 + shadcn/ui) and dark-only "Executive editorial" direction

- **Status:** accepted
- **Date:** 2026-12-12
- **Spec:** [010-ui-redesign](../specs/010-ui-redesign.md)
- **Supersedes:** the pastel, light-theme-only visual direction previously described in `.docs/DESIGN.md`. Other ADRs remain valid.

## Context

The client (`apps/app`) was styled by one global stylesheet over bare HTML elements. The result looked plain and unprofessional for a product that sells senior AI experts to business leaders. `.docs/DESIGN_SYSTEM.md` already named shadcn/ui as the target foundation, but nothing was set up: `@repo/ui` held three unused starter components. The user asked for a professional redesign of every page. They chose a new visual direction, dark theme only, and the placeholder brand "Expert Studio".

## Decisions

1. **Styling engine:** Tailwind CSS v4 through `@tailwindcss/vite` in `apps/app`. There is no `tailwind.config`: tokens live in CSS with `@theme inline`.
2. **Component foundation:** shadcn/ui, style `base-nova` (Base UI primitives, lucide icons), generated into `packages/ui/src/components` and exported as `@repo/ui/components/*`. Both `apps/app/components.json` and `packages/ui/components.json` exist, so `npx shadcn@latest add <name> -c apps/app` writes primitives to the shared package. The starter `button`/`card`/`code` files were removed.
3. **Tokens:** one stylesheet, `packages/ui/src/styles/globals.css` (exported as `@repo/ui/globals.css`), declares the semantic tokens on `:root`. `<html class="dark">` makes shadcn `dark:` variants apply. There is no light token set.
4. **Direction:** "Executive editorial", dark only.
   - Colors: warm graphite surfaces, ivory text, a single deep-teal accent, and brick for errors.
   - Type: Fraunces for headings and Inter for UI.
   - Brand panel: a typographic expert roster as the one bold element.
   - Values and contrast ratios are in `.docs/DESIGN.md`.
5. **Fonts:** self-hosted through `@fontsource-variable/fraunces` and `@fontsource-variable/inter`, bundled by Vite. No third-party font requests.
6. **Shared button focus:** the generated Button's translucent focus ring was replaced by a solid 2px ring with a 2px background offset, so focus stays visible on the teal primary fill.
7. **Type alignment:** root `package.json` `overrides` pins `@types/react`/`@types/react-dom` to 19.3.0. A second hoisted copy made shared components fail type-checking from the app.

## Alternatives considered

- **Plain CSS with custom properties:** fewer dependencies, but every later feature would rebuild primitives (inputs, alerts, focus) by hand. Rejected.
- **Refining the pastel light palette:** rejected by the user in favor of a new direction.
- **Light theme or a theme toggle:** rejected. Dark only halves the contrast and screenshot work, and no product need for a toggle exists.
- **Radix-based shadcn style:** the CLI default for this version is Base UI (`base-nova`); there was no reason to diverge.
- **Google Fonts CDN:** rejected for privacy and deterministic rendering.

## Consequences and rollback

- New UI work composes `@repo/ui` primitives and semantic tokens. Hard-coded colors are a review finding.
- `packages/ui` now depends on `shadcn` (for `shadcn/tailwind.css`), `@base-ui/react`, `cn`, `class-variance-authority`, `lucide-react`, `tw-animate-css` and the two font packages. The lockfile grows accordingly.
- Rollback: revert the spec 010 change set. No data, API or infrastructure state is involved.
