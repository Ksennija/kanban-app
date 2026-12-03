# Spec: Responsive design (GitHub issue #9)

## Context
The board was built for desktop. Dragging cards (#1) and columns (#7) works with a mouse. On a phone the board is hard to use: columns are a fixed 320px wide in a horizontal row, and the task edit and delete buttons only appear on mouse hover. The goal is a board that works well on phones, tablets and desktops without changing the desktop look.

## Current code (inspected)
- `index.html` already has `<meta name="viewport" content="width=device-width, initial-scale=1.0" />`.
- `Board.module.scss`: `.board` is `display: flex`, gap `24px`, padding `24px`, `overflow-x: auto`, `min-height: 100vh`.
- `Column.module.scss`: `.column` has `min-width: 320px`, padding `16px`, `max-height: calc(100vh - 120px)`. The title is the drag handle (`cursor: grab`). The add-task input has `font-size: 14px`, and the add button is small (`padding: 4px 8px`).
- `TaskCard.module.scss`: the edit and delete buttons have `opacity: 0` and only show on `.card:hover`, which never happens on touch. The card lifts with `translateY(-2px)` on hover.
- `_variables.scss` has colours, radius and spacing tokens but no breakpoints. `_mixins.scss` has `flex-center` and `scrollbar`.
- `src/App.css` (184 lines) and `src/index.css` are leftover Vite template styles. `App.tsx` renders only `<Board />`, so `App.css` is probably unused. To verify before deleting anything.
- dnd-kit (`@dnd-kit/dom`) activates a touch drag only after a 250 ms press (tolerance 5px). A normal swipe therefore scrolls instead of dragging.

## Design
Keep the horizontal row of columns, and make it swipeable on narrow screens.

| Width | Layout |
|---|---|
| Phone, below 640px | Each column is `85vw` wide (max 360px) and snaps into place; the next column peeks in at the edge to show there is more. Padding and gaps shrink to 12px. |
| Tablet, 640px to 1023px | Columns are 300px wide; the row scrolls sideways if needed. |
| Desktop, 1024px and up | Same as today: 320px columns, 24px padding and gaps. |

Breakpoints are Sass variables (`$bp-sm: 640px`, `$bp-lg: 1024px`) with a `respond-to` mixin in `_mixins.scss`, used mobile-first.

## User flow
1. On a phone the user sees one column almost full width, with a sliver of the next one. Swiping sideways moves to the next column and it snaps into place.
2. Each task shows its edit and delete buttons all the time, with tap targets of at least 44px.
3. To move a card or a column, the user presses and holds (about a quarter of a second), then drags. A quick swipe still scrolls the board.
4. Focusing the add-task input does not zoom the page.
5. On tablet and desktop the board looks and behaves as it does now, including the hover-only buttons when a mouse is used.

## Frontend changes
- **`_variables.scss`**: add the breakpoints. **`_mixins.scss`**: add `respond-to($bp)` (min-width media query).
- **`Board.module.scss`**: mobile-first padding and gap. On phone, `scroll-snap-type: x mandatory` and `-webkit-overflow-scrolling: touch`. `min-height: 100dvh` (with a `100vh` fallback).
- **`Column.module.scss`**: width `85vw` with `max-width: 360px` and `scroll-snap-align: start` on phone; `min-width: 300px` on tablet; `320px` on desktop. `max-height` uses `dvh` with a `vh` fallback. Input `font-size: 16px` on touch; the add button gets a 44px minimum hit area.
- **`TaskCard.module.scss`**: wrap the hover-only visibility in `@media (hover: hover)`, and keep the buttons visible when `hover: none`. Give the edit and delete buttons a 44px minimum hit area. Remove the hover lift on touch devices.
- **`Column.tsx`, `TaskCard.tsx`**: no logic changes expected. The drag handles stay as they are.
- **Leftover Vite styles**: check `App.css` and `index.css` for rules that affect layout (for example `#root` width, `text-align: center` or `body` display). Remove only what is unused and harmful.

## Data / store changes
None. This is a styling change. There is no backend or API, and the saved data shape is untouched.

## Error and edge cases
- A very narrow screen (320px): the column stays `85vw`, and the input and button must not overflow the column.
- Landscape phone (short height): `max-height` uses `dvh`, and the task list scrolls inside the column rather than the page.
- iOS Safari: the address bar changes the viewport height, so use `dvh` and keep `vh` as a fallback.
- Scroll snapping while dragging: snapping must not fight a drag in progress. To verify with a touch emulation; if it does, turn snapping off while dragging.
- Hybrid devices (touch and mouse): `hover: none` is evaluated per primary input, so buttons stay visible on a touch-first device.
- Dark mode and the browser zoom setting are not changed.

## Acceptance criteria
- At 360px width there is no horizontal scroll of the page. Only the board scrolls sideways, and a column snaps into view.
- Edit and delete are visible and tappable on a touch device, with hit areas of at least 44px.
- Inputs are 16px on touch, and focusing one does not zoom the page.
- Cards and columns can still be dragged on touch (press and hold), and swiping scrolls without starting a drag.
- At 1024px and wider the layout is visually unchanged from today.
- `npm run lint`, `npm run build` and `npm test` pass.

## Tests
- No unit tests: there is no new logic. Existing tests (30) must still pass.
- **Visual and interaction check in headless Chrome (device emulation, not committed):**
  - screenshots at 360x740, 768x1024 and 1280x800;
  - assert no horizontal page overflow at 360px;
  - assert the task buttons are visible with touch emulation;
  - a long-press drag of a card and of a column on a touch-emulated page, plus a swipe that must scroll and not drag.
- **Manual in `npm run dev`:** open it in the browser's device mode and, if possible, on a real phone on the same network (`npm run dev -- --host`).

## Assumptions
- Mobile-first CSS with two breakpoints is enough. No new libraries or CSS framework.
- The swipe-between-columns layout (rather than stacked columns or tabs) was chosen by the user.
- A 44px tap target is the target for touch controls. On desktop the buttons keep their current look.
- dnd-kit's built-in 250 ms touch delay is acceptable and needs no custom sensor setup.
- The desktop design is the reference and should not change.

## Out of scope
- Dark mode, theming and new visual design.
- New features (moving a card with a button instead of dragging, column tabs, and so on).
- Keyboard and screen-reader improvements beyond what exists.
- Offline support, PWA setup, or browser-specific hacks beyond iOS viewport height.
- Automated visual regression tests in the repo.
