# NearShelf design

Rules for NearShelf and the shop sites, so new screens (such as the pharmacy dashboard) look like one product. The source of truth is the `:root` block in `sites/nearshelf/styles.css`; use its tokens, never raw values.

## Feel

Warm, calm and trustworthy, like a good neighbourhood chemist. It's an app people use to get a task done, so plain words beat brand talk. Say what is happening, what was found and what to do next.

## Color

| Token | Value | Use |
|---|---|---|
| `--paper` | `#f6f4ee` | Page background |
| `--surface` | `#ffffff` | Cards, inputs, popovers |
| `--ink` | `#14241f` | Body text |
| `--ink-soft` | `#33443e` | Secondary text |
| `--muted` | `#5b6862` | Hints and captions |
| `--line` | `#e3ddd0` | Borders and dividers |
| `--brand` | `#0f5f4f` | Main buttons, links, focus, icons |
| `--brand-deep` | `#0a4438` | Hover on brand |
| `--brand-tint` | `#e5f1ec` | Focus halo, selected rows |
| `--ok` / `--ok-tint` | `#166534` / `#e3f4e8` | Hold confirmed, in stock |
| `--bad` / `--bad-tint` | `#9f1239` / `#fbe8ee` | Errors, failed checks |
| `--accent` / `--accent-tint` | `#9a3412` / `#fdf0e6` | Warnings, unsure scan lines |
| `--gold` | `#f2b56b` | Logo dots only |

One main button per view uses `--brand`. Others are outline buttons on `--surface`.

## Type

- Font: Instrument Sans, self-hosted in `sites/nearshelf/fonts/` (no third-party requests), with the system font as fallback.
- Body text is 16px with a line height of 1.55. Never go below 12px.
- Weights: 400 for text, 600 for labels and buttons, 700 for headings and hold codes.
- Hold codes use `font-variant-numeric: tabular-nums` and light letter spacing.

## Shape and space

- Corners: `--radius-sm` (10px) for small controls, `--radius` (14px) for cards and panels, `--radius-pill` for chips, the chat input and round buttons.
- Spacing steps: 4, 8, 12, 16, 24, 40px.
- Shadows: only `--shadow`, and only on the main page cards.
- Focus: `--focus` (a brand ring with a tint halo) on every interactive element.

## Components

- **Chat card**: full-height chat. The header holds the title, place chip, AI status, Developer icon and My holds. The input is a pill with upload, text and send.
- **Shop card**: name, distance and hours, what it can give, and one Hold button. A card exists only when it holds an action.
- **Status cards**: green hold success card (code, Copy, pickup time, address); white no-stock card with one main action.
- **Shop checklist**: one row per shop asked: … asking, ✓ answered, ✕ failed.
- **Icons**: inline SVG line icons, 20px, `stroke: currentColor`, 1.8 stroke. No emoji in the UI.

## Phone (under 600px)

The chat fills the screen (`100dvh`). Buttons are at least 44px. The input stays on one row. Cards stack in one column.

## Accessibility

- Text contrast is 4.5:1 or more.
- The chat is an `aria-live="polite"` region, and status cards use `role="status"`.
- Icon-only buttons have an `aria-label`.
- Every action can be reached with Tab.
