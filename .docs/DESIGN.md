# Design

> Visual direction for the product UI. Status: **[current]** since spec 010 (ADR 0010).

## Direction — "Executive editorial", dark only

Expert Studio (placeholder brand, `apps/app/src/brand.ts`) is a platform where business leaders hand questions to senior AI experts. The UI should read as calm, senior and trustworthy, not as a generic SaaS template.

- **Dark theme only.** `<html class="dark">` plus `color-scheme: dark`. Do not add a light theme unless product direction changes.
- **One bold element per screen.** On auth pages it is the brand panel: the Fraunces display line and the CEO/CMO/CTO roster, set as a typographic list rather than cards. Everything else stays quiet.
- **Accessible by default:**
  - WCAG 2.2 AA contrast.
  - Visible `:focus-visible` rings.
  - Semantic HTML.
  - Color never used as the only signal: status always pairs an icon with text.
- **Responsive by default:**
  - Auth pages split at `lg` (1024px). Below that, the brand panel collapses to a wordmark header.
  - Usable from 360px with no horizontal scroll.
- **Restrained motion:** one 500ms reveal of the brand panel text, disabled under `prefers-reduced-motion`. Spinners stop under reduced motion. Controls transition colors only.
- **Avoid:** all-caps eyebrow labels, `→` in buttons, numbered markers for non-sequences, gradient washes (the single brand-panel glow is the exception), identical card grids.

## Color tokens

Declared once in `packages/ui/src/styles/globals.css`.

| Token                  | Hex       | Name      | Use                               |
| ---------------------- | --------- | --------- | --------------------------------- |
| `--background`         | `#161412` | Graphite  | Page background                   |
| `--card` / `--popover` | `#1F1C19` | Ember     | Inputs, raised surfaces           |
| `--panel`              | `#0F0E0D` | Panel     | Auth brand panel                  |
| `--muted` / `--accent` | `#2A2622` | —         | Subtle fills                      |
| `--border`             | `#3A352F` | Ash line  | Decorative separators only        |
| `--input`              | `#736B61` | —         | Form control borders              |
| `--foreground`         | `#EEE8DE` | Ivory     | Text                              |
| `--muted-foreground`   | `#A69D90` | Stone     | Secondary text, hints             |
| `--primary` / `--ring` | `#5DB3A6` | Deep teal | Primary actions, links, focus     |
| `--primary-foreground` | `#0F2421` | —         | Text on primary                   |
| `--destructive`        | `#E5806E` | Brick     | Error text/icon (on a 10% tint)   |
| `--success`            | `#8FD1C4` | —         | Success text/icon (on a 10% tint) |

### Measured contrast

| Pair                                   | Ratio           | Requirement |
| -------------------------------------- | --------------- | ----------- |
| Foreground on background               | 15.08:1         | 4.5:1       |
| Foreground on card                     | 13.92:1         | 4.5:1       |
| Muted text on background               | 6.87:1          | 4.5:1       |
| Muted text on card                     | 6.34:1          | 4.5:1       |
| Primary (links) on background          | 7.41:1          | 4.5:1       |
| Primary foreground on primary (button) | 6.54:1          | 4.5:1       |
| Focus ring on background / card        | 7.41:1 / 6.83:1 | 3:1         |
| Input border on card / background      | 3.23:1 / 3.50:1 | 3:1         |
| Destructive on card                    | 6.17:1          | 4.5:1       |
| Muted text on brand panel              | 7.21:1          | 4.5:1       |

Re-measure whenever a token changes. Record the new ratio here.

## Typography

- **Fraunces Variable** (`font-heading`): page titles, wordmark, brand display line, roster monograms. Weight 400–500, tight tracking (-0.02em to -0.03em) at display sizes, `text-wrap: balance`.
- **Inter Variable** (`font-sans`): everything else. Body 15–16px, line-height 1.55.
- Both are bundled through `@fontsource-variable/*`. No external font hosts.

## Layout and components

- Auth pages: `AuthLayout` (`apps/app/src/auth/layout/`) with `BrandPanel` and `AuthHeading`. The form column is at most 26rem wide, and inputs and buttons are 44px tall.
- Private pages: `AppShell` (`apps/app/src/app-shell/`) with a slim wordmark header.
- Feedback: `StatusMessage` (`role="alert"` for errors, `role="status"` for confirmations).
- Before/after screenshots of the redesign live in `.screenshots/` (see `.docs/QA.md`).
