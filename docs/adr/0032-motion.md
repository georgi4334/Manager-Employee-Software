# ADR 0032: Motion

Status: accepted

## Context

The app should feel like a phone app: panels glide, menus pop, tabs slide, a new notification
announces itself. It must stay fast on cheap phones, accessible, and testable.

## Decision

- **CSS only, no animation library.** Transitions and keyframes use `transform` and `opacity`
  (GPU friendly, no layout). Curves and durations are tokens in `styles/tokens.css`:
  `--ease-ios` (the iOS sheet curve), `--ease-spring` (a soft overshoot for pops),
  `--ease-standard` (One UI ease-out), `--dur-fast/base/sheet/exit`. Closing is always quicker
  than opening.
- **Enter and exit** use `usePresence(open, exitMs)` (`shared/lib/motion.ts`): the element mounts
  as `data-state="closed"`, becomes `open` two frames later, and stays mounted for the exit.
  The classes `motion-fade`, `motion-sheet-right`, `motion-sheet-up`, `motion-pop`, `motion-toast`
  (in `globals.css`) react to `data-state`. Used by the profile drawer, the phone "More" sheet, the
  theme menu, the date/time picker and the notification toast.
- **One-shot entrances** are keyframes: `motion-route` (a new page, keyed by pathname so tabs and
  filters of one page do not replay it), `motion-enter` (tab content, alerts, details content),
  `motion-stagger` (menu items), `motion-bell-ring` and `motion-badge-pop` (bell and badge).
- **Figures count up, bars grow** on the dashboard and analytics: when the page opens (or a figure changes, e.g. a
  new period) every number in a figure counts from 0 to its value (`useCountUp`/`CountUp`, `shared/lib/count-up.ts`:
  each run of digits, so `12 h`, `40 %`, `1:30` keep their shape; ease-out cubic over `--dur-count` 1.1 s), and bars,
  meters and sparklines grow from nothing with `motion-grow-x` / `motion-grow-y` (scale only, `--ease-count`, the same
  duration; keyed by value so a change replays). Screen readers get the final value only (the moving digits are
  `aria-hidden`). Without motion the final value shows at once.
- **Tabs** are `TabList`/`TabPanel` (`shared/ui/tabs.tsx`): a highlight that slides under the
  selected tab; new tab content fades up. Pages must not hand-write tab bars.
- **Notifications:** `NotificationToast` slides in when the unread count grows while the app is
  open (never on the first answer, never on the inbox page) and leaves after six seconds. It says
  only how many are new, never what.
- **Reduced motion:** `prefers-reduced-motion: reduce` switches every animation off in CSS and
  `usePresence` unmounts at once. Unit tests run without motion (`motionEnabled()` is false for
  `MODE=test`); the Playwright specs run with `reducedMotion: 'reduce'` so axe never scans a page
  mid-transition. `e2e/tests/07-motion.spec.ts` turns motion on and checks that the drawer, the
  sheet and the tab highlight really move.

## Consequences

A new popup, drawer or menu uses `usePresence` and a `motion-*` class instead of `{open && …}`
with nothing. Do not animate width, height, top or left.

## Amendment (2026-12-22): measured layout changes

- Where something must travel between two layouts (the dashboard grid while arranging, ADR 0044), the movement is
  measured in JS and played with `element.animate` (FLIP). The rules stay: transform and opacity only, durations and
  curves from the tokens, nothing with reduced motion. Everything else stays CSS.

## Update: page entrance leaves nothing behind

`.motion-route` (the page glide in `AppShell`) used `animation-fill-mode: both`, which keeps the last keyframe's `transform`
applied after the animation. A transformed element is the containing block of its `position: fixed` descendants, so the
inbox bulk bar and the dashboard undo toast sat at the bottom of the page instead of the screen. It now uses `backwards`
(same picture, nothing kept after the end); `app/route-motion.test.ts` checks the rule. Animations on wrappers around page
content must never keep a transform or filter once they end.

## Amendment (2026-12-27): dragging

- `useDrag` (`shared/lib/use-drag.ts`) is the one way to drag, without a library: mouse only, never touch or pen (both
  scroll with the same gesture); whatever can be dragged also has buttons or a list that do the same. A press becomes a drag after 6px;
  links, buttons and fields inside the handle keep working; the link that covers a card (`data-drag-through`, ADR 0053) opens when it is pressed and drags when it is moved. Escape, a lost pointer, a missed release, a new press or leaving the window cancels.
- The element stays in the page as an empty place; an inert, `aria-hidden` copy (`.drag-copy`, on `body`) follows the pointer.
  A new target is previewed after the pointer rested on it for 100 ms, and containers that slide under a resting pointer
  change nothing, so the layout never flickers. The page scrolls near the top and bottom edge. At the end the copy glides
  into the place (250 ms).
- The others move with `useFlipMotion` (`shared/lib/flip-motion.ts`, elements with `data-flip`; it was the dashboard's
  `useGridMotion`). A change during the motion continues from where the cards are. While something is dragged the glass
  cards inside do not blur (`.is-dragging`), otherwise every step would draw every blur again.
