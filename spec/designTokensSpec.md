# Title

The frontend uses Sass and one shared set of CSS design tokens taken from the design templates

## Context

The frontend (`/frontend`, Vite + React + TypeScript, pnpm) has only leftover Vite-template styling in `src/index.css` and `src/App.css` (purple accent, a fixed 1126px `#root`, hero and counter rules). No component uses those class names.

The real design is in six standalone HTML templates in `frontend/design/` (`index`, `signin`, `signup`, `overview`, `insights`, `transactions`). Each one repeats its own `:root` and hard-codes many values, so they already disagree:

- `--muted` is `#75817b` in `index`, `overview` and `insights`, and `#5d6a63` in `signin` and `signup`
- the page background is `--bg` in most files and `--canvas` in `transactions`
- the soft green is `--soft` in most files and `--green-soft` in `transactions`
- `--surface` and `--radius` exist only in `transactions`, the other files hard-code `white` and `16px`
- Inter is named as the font but is never loaded

Without one source of values, every new page copies and changes these numbers and the app drifts from the design. This feature adds Sass and one token source. The page restyling tickets build on it. It is frontend only: no backend change, no endpoint, no data change.

## Scope

- Add Sass to the frontend
- One shared token source: colors, font, type scale, radii, shadows, spacing and breakpoints
- Load the Inter font with the app
- Replace the leftover Vite-template styles with a minimal base stylesheet that uses the tokens
- Make the sign in and sign up templates use the same `--muted` value as the other templates

## Behaviour

- **Dependencies:** `sass` is a dev dependency of `frontend`. `@fontsource/inter` is a dependency. `vite.config.ts` does not change, because Vite compiles `.scss` when `sass` is installed
- **Location:** `frontend/src/styles/` with `_tokens.scss`, `_breakpoints.scss`, `_mixins.scss` and `main.scss`
- **Runtime tokens:** `_tokens.scss` defines CSS custom properties on `:root`. Components read them with `var(--name)`. Sass variables are used only where a CSS variable cannot be, which is breakpoints in media queries
- **One definition:** every value is written once, in `_tokens.scss`. Other files in `src/styles/` use `var(--name)` and never repeat a hex value
- **Colors:**

| Token | Value | Use |
| --- | --- | --- |
| `--ink` | `#222036` | Text |
| `--muted` | `#7b7996` | Decorative grey, not for text (about 4.2:1 on white) |
| `--muted-strong` | `#5d5b78` | Secondary text (AA on white, `--bg` and `--soft`) |
| `--line` | `#e4e3f1` | Borders |
| `--bg` | `#f5f5fc` | Page background |
| `--surface` | `#ffffff` | Cards, inputs |
| `--brand` | `#5a45b5` | Primary (indigo) |
| `--brand-hover` | `#483699` | Primary hover |
| `--soft` | `#e9e8f9` | Soft brand background |
| `--positive` | `#27845b` | Positive amounts (stays green: success is not a brand colour) |
| `--red` | `#bd554c` | Negative amounts |
| `--red-soft` | `#fbeeec` | Error background |
| `--red-text` | `#8f3a33` | Error text |
| `--red-border` | `#e3a8a2` | Error border |
| `--focus-ring` | `#5a45b555` | Focus outline color |

The board adds one token, `--column-bg` (`#eeedf8`): the background of a board column, a step darker than `--bg` so the white task cards stand out. Everything else on the board uses the tokens above (`--surface`, `--line`, `--brand`, `--red-text`, `--positive`, `--space-N`, `--radius-*`, `--shadow-card`, `--text-*`).

Sizes for the board: `--tap-target` (44px, the smallest button or input on a touch screen) and `--board-offset` / `--board-offset-phone` (280px / 228px, the height above a column: nav bar, signed-in bar, page heading and page padding; a column's `max-height` is the viewport minus this). The board uses the skeleton's `$bp-md` (700px) and the `hover-device` and `scrollbar` mixins in `_mixins.scss`.

The landing page tokens (`--brand-mid`, `--brand-light`, `--brand-border`, `--brand-border-strong`, `--on-brand`, `--track`, `--hero-start`, `--hero-end`, `--gradient-brand`, the glass surfaces and `--backdrop`) follow the same indigo concept and are defined in `_tokens.scss`.

- **Font:** `--font-sans` is `"Inter", system-ui, -apple-system, "Segoe UI", sans-serif`. Base size 15px, line-height 1.5. Weights 400, 600, 700 and 800 are imported from `@fontsource/inter` in `main.scss`, so the font comes from the bundle and not from the user's machine
- **Type scale:** `--text-xs` to `--text-3xl` for 13, 14, 15, 16, 18, 20, 24 and 30px, and `--text-4xl` (44px) for the landing page headline
- **Radii:** `--radius-sm` 9px (inputs, buttons), `--radius-md` 12px, `--radius-lg` 16px (cards), `--radius-pill` 99px
- **Shadows:** `--shadow-card` `0 12px 32px #1a18381f`, `--shadow-task` `0 1px 2px #1a18381a, 0 2px 6px #1a183814` (a task card on the board: small, because a column's task list scrolls and clips what is outside it), `--shadow-popover` `0 25px 65px #1a183822`, `--shadow-button` `0 7px 16px #5a45b52b`
- **Spacing:** a 4px-based scale, `--space-1` (4px) to `--space-8` (32px)
- **Breakpoints:** Sass variables `$bp-sm` (430px) and `$bp-md` (700px) in `_breakpoints.scss`, kept apart from `_tokens.scss` so a component can use them without copying the `:root` block into its own CSS. A `breakpoint-down($bp)` mixin is in `_mixins.scss`
- **Base styles:** `main.scss` holds a minimal reset and the `body`, heading and link styles. `body` uses `--font-sans`, `--ink` and `--bg`
- **Templates:** `signin.html`, `signup.html` and `error.html` use the same indigo palette and the same variable names as the tokens (`--brand`, `--brand-hover`, `--muted-strong`, `--focus-ring`). See "Colour concept" below

## Colour concept

The app was green (the skeleton's palette). It is now **indigo**, chosen with the owner from several options, with every neutral tinted toward the same hue so the page reads as one palette.

- Brand `#5a45b5`, hover `#483699`, soft background `#e9e8f9`, page `#f5f5fc`, text `#222036`
- Brand tokens are named `--brand*`, not `--green*`, so a later palette change touches values only
- Error red and success green are semantic and stay as they were. A red or green-looking brand was ruled out because it would blur with those states
- Contrast (WCAG): white on `--brand` 7.1:1, `--brand` as link text 7.1:1 on white and 6.6:1 on `--bg`, `--muted-strong` 6.5:1 on white and 5.4:1 on `--soft`, `--on-brand` on `--brand` 6.1:1 and on `--brand-mid` 5.0:1. Everything used as text is at least 4.5:1
- The sign in, sign up and error templates in `frontend/design/` carry the same palette

## Frontend changes

- `frontend/package.json` and `pnpm-lock.yaml`: add `sass` (dev) and `@fontsource/inter`
- `frontend/src/styles/_tokens.scss` (new): the tokens above
- `frontend/src/styles/_breakpoints.scss` (new): `$bp-sm` and `$bp-md`
- `frontend/src/styles/_mixins.scss` (new): `breakpoint-down` and a `focus-ring` mixin that uses `--focus-ring`
- `frontend/src/styles/main.scss` (new): `@use` of the two partials, the Inter imports, reset and base styles
- `frontend/src/main.tsx`: imports `./styles/main.scss` instead of `./index.css`
- `frontend/src/App.tsx`: the `./App.css` import is removed
- `frontend/src/index.css` and `frontend/src/App.css`: deleted
- `frontend/design/signin.html` and `frontend/design/signup.html`: `--muted` value
- Jest needs no change. `jest.config.js` already maps `.scss` imports to `jest.styleMock.cjs`

## Acceptance criteria

- `pnpm --filter frontend build` succeeds
- `pnpm --filter frontend test` and `pnpm --filter frontend lint` pass
- In the running app, `:root` has every token from the tables above, and `body` uses Inter at 15px
- The app shows no purple accent and no fixed 1126px layout from the old template styles
- Inter renders on a machine that does not have it installed
- `index.css` and `App.css` no longer exist and nothing imports them
- No template or stylesheet contains the old green palette or a token named `--green*`
- Each color, radius and shadow value appears once in `_tokens.scss` and nowhere else in `src/styles/`

## Tests

No new unit tests, because the change is configuration and stylesheets with no logic.

- Existing frontend tests pass unchanged, which shows `.scss` imports work under Jest
- `pnpm --filter frontend build` shows the SCSS compiles and the font files are bundled
- Manual check with `pnpm dev`: devtools shows the tokens on `:root`, the computed `font-family` of `body` is Inter, and the network tab loads the Inter font files from the app
- `grep -ri green frontend/src frontend/design` finds nothing (the app is indigo; only `--positive` is green, and it has no "green" in its name)

## Assumptions

- The token values come from the templates. Where the templates disagree, the value used by most pages wins (`--muted`)
- The one-off greys and greens in the templates (for example `#53615a`, `#6b776f`, `#dce8e0`) are not tokens yet. They are added when a page needs them
- The spacing scale uses 4px steps. Odd template values (10px, 15px, 19px) are rounded when a page is restyled
- The templates keep their own `:root` blocks. They are design references, not part of the app bundle
- The app has no dark mode, as in the templates

## Out of scope

- Restyling pages and components to match the templates (one ticket per page)
- Replacing the inline `color: "crimson"` error text in `NavBar`, `LoginPage`, `RegistrationPage`, `OverviewPage`, `TransactionsPage`, `ImportPage` and `InsightsPage` with `var(--red)`
- Dark mode
- Moving the HTML templates onto the shared tokens, or renaming `--canvas` and `--green-soft` in `transactions.html`
- CSS Modules and a class naming convention
- Tokens for the focus ring width and offset (3px and 2px in the templates)

## Dependencies

- None. The frontend build, Jest and lint setup are in place

## Decisions beyond the ticket

These are not in the original ticket:

- The colour concept is indigo, not green (see "Colour concept"). Brand tokens are named `--brand*`, not by colour, so the next palette change is a value change only
- Inter is bundled with `@fontsource/inter` and not only named in the font stack
- The old `index.css` and `App.css` are deleted and not kept next to the new styles

## Build order

One commit each, with `pnpm test` and `pnpm build` green after every step:

1. Install `sass` and `@fontsource/inter`
2. Add `src/styles/` with the tokens, mixins and base styles, wire `main.scss` into `main.tsx`, and delete `index.css` and `App.css`
3. Change `--muted` in `signin.html` and `signup.html`

## Dark theme

The same tokens with other values, set on `:root[data-theme="dark"]` in `_tokens.scss` (spec: `spec/dark-mode.md`). Deep indigo-tinted: the backgrounds and greys lean toward the light theme's hue, and the accent is a lighter indigo. Only colours and the four shadows change; spacing, radii and type are shared. `tokens.test.ts` reads the file and checks every pair below in both themes.

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--bg` | `#f5f5fc` | `#100e22` | the page |
| `--column-bg` | `#eeedf8` | `#181533` | a board column |
| `--surface` | `#ffffff` | `#201c42` | cards, bars, inputs |
| `--soft` | `#e9e8f9` | `#2a2552` | labels, hover fills |
| `--line` | `#e4e3f1` | `#322d5e` | borders |
| `--ink` | `#222036` | `#ece9fb` | text |
| `--muted-strong` | `#5d5b78` | `#b9b5d6` | secondary text |
| `--muted` | `#7b7996` | `#9d99bd` | placeholders |
| `--brand` | `#5a45b5` | `#a093f4` | accent: buttons, links |
| `--brand-hover` | `#483699` | `#bbb1f8` | accent on hover (lighter in dark) |
| `--brand-mid` | `#6a53c0` | `#b7acf8` | end of `--gradient-brand` |
| `--on-accent` (new) | `#ffffff` | `#14112b` | text and icons on `--brand` and `--gradient-brand` |
| `--on-brand` | `#eeecfb` | `#2b2557` | secondary text on the banner |
| `--positive` | `#27845b` | `#4fcf97` | the save tick |
| `--red-text` / `--red-soft` | `#8f3a33` / `#fbeeec` | `#f0a8a1` / `#3a1d2a` | error text on its box |

The other colour tokens (`--red`, `--red-border`, `--focus-ring`, `--backdrop`, `--brand-light`, `--brand-border`, `--brand-border-strong`, `--track`, the glass surfaces and the hero ends) have dark values too; see `_tokens.scss`. The dark shadows are black with transparency.

**Why `--on-accent`:** text on a brand-coloured background used `--surface`, which is white in the light theme and dark in the dark one. `--on-accent` is white in light and a dark indigo in dark, so the label on the lighter dark accent stays readable. No style may use `color: var(--surface)` any more (a test checks it).

**Rules the pairs meet (at least 4.5:1, in both themes):** `--ink` and `--muted-strong` on `--bg`, `--surface`, `--column-bg` and `--soft`; `--brand` on `--bg`, `--surface` and `--soft`; `--on-accent` on `--brand`, `--brand-hover` and `--brand-mid`; `--on-brand` on `--brand` and `--brand-mid` (the banner's second line over both ends of its gradient); `--red-text` on `--red-soft` and `--surface`; `--positive` on `--surface`. A card is lighter than its column by at least 1.08:1, and in the dark theme the page, the column and the card get lighter in that order.

**Light banner:** the banner's second line used to be 3.7:1 over the right end of the gradient. `--brand-mid` is now a little deeper and `--on-brand` a little lighter, so it is 5.0:1 there and 6.1:1 on the left end; only the banner uses these two tokens.

**The button** is a square moon or sun in the navigation bar; in the phone menu it is a full-width button with the words "Dark mode".
