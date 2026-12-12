# Design System

> Component and token guidance for UI work. Status: **[current]** since spec 010 (ADR 0010).

## Base

- **Styling:** Tailwind CSS v4 via `@tailwindcss/vite` in `apps/app` (no `tailwind.config`; tokens use `@theme inline`).
- **Components:** shadcn/ui, style `base-nova` (Base UI primitives, lucide icons).
- **Shared package:** `packages/ui` (`@repo/ui`) owns primitives, the `cn` util and the token stylesheet:

  | Import                       | Source                                  |
  | ---------------------------- | --------------------------------------- |
  | `@repo/ui/globals.css`       | `packages/ui/src/styles/globals.css`    |
  | `@repo/ui/components/<name>` | `packages/ui/src/components/<name>.tsx` |
  | `@repo/ui/lib/utils` (`cn`)  | `packages/ui/src/lib/utils.ts`          |

- **Installed primitives:** `alert`, `button`, `card`, `empty`, `field`, `input`, `label`, `separator`, `spinner`.
- **App composition** (stays in `apps/app/src`): `components/` (`Wordmark`, `TextLink`, `FormInput`, `SubmitButton`, `StatusMessage`), `auth/layout/` (`AuthLayout`, `AuthHeading`, `BrandPanel`), `app-shell/` (`AppShell`, `AppHomePage`).

## Adding a primitive

```sh
npx shadcn@latest add <component> -c apps/app   # writes into packages/ui/src/components
npx prettier --write packages/ui
```

Run `npx shadcn@latest info -c apps/app` to inspect the configuration; running it from the repository root without `-c` fails with `monorepo_root`. Review every generated file. If a generated focus style is translucent on a filled control, replace it with a solid ring (see `button.tsx`).

## Component conventions

- Compose `@repo/ui` primitives before writing custom markup: `Field`/`FieldLabel`/`FieldDescription` for forms, `Alert` (through `StatusMessage`) for callouts, `Empty` for empty states, `Spinner` for loading.
- Use semantic tokens (`bg-background`, `text-muted-foreground`, `text-primary`, `border-input`). Never hard-code hex values in components.
- Use `className` for layout and sizing. Do not override component colors ad hoc. Use `gap-*` instead of `space-*`.
- A decorative spinner inside a labelled control is `aria-hidden` with no `role`, so it does not add a second `status` region.
- Keep page strings, element ids, `role`s and labels stable. Tests and `.docs/QA.md` depend on them.
- Dark only: do not add `light` variants or a theme toggle.

## Tokens

See `.docs/DESIGN.md` for the palette, roles and measured contrast ratios.

## Workflow for UI changes

1. Read `DESIGN.md`, `DEVELOPMENT.md` and `AGENTS.md`.
2. Load the `frontend-design`, `web-design-guidelines` and `shadcn` skills before implementing.
3. Check `@repo/ui` for an existing primitive before creating one.
4. Run the checks in `QA.md`. For visual changes, capture before/after screenshots into `.screenshots/` with the Playwright MCP.
