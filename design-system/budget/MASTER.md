# Budget — Design System (MASTER)

Global source of truth for how the app looks, feels and moves. All UI work in `src/web` follows this file.

- A page may override it with `design-system/budget/pages/<page>.md`. If that file exists, its rules win for that page only. Otherwise this file applies in full.
- Product behaviour lives in `docs/solution-design.md` and `docs/user-stories.md`. This file never changes behaviour, only presentation.
- Built with the `ui-ux-pro-max` skill (palette: "Personal Finance Tracker"; type: Inter; style: Minimalism & Swiss), then extended by hand for light mode, status colours, chart colours and components. Every colour pair below was contrast-checked; the ratios are recorded next to the tokens.

## 1. Principles

1. **One hand, one glance.** The app is used on a phone, often standing in a shop. The number that matters is the biggest thing on the screen. Primary actions sit in the bottom half.
2. **Money is data, not decoration.** Flat surfaces, thin borders, no gradients, no glass or blur, no drop shadows on cards. Colour is reserved for meaning.
3. **Red and green mean something.** Red is only "over budget" or destructive. Green is only "ahead of target" or success. Neither is ever used as a category colour or for branding.
4. **Colour never works alone.** Every status also has an icon and a word.
5. **Both themes are first-class.** Nothing is designed in one theme and "inverted" for the other. Components use semantic tokens only, never raw hex.
6. **Fast and calm.** Motion is short and explains where something came from. Nothing loops, bounces or animates on scroll.

## 2. Theming

- Three user settings: **System** (default), **Light**, **Dark**. Shown as a segmented control in Settings.
- The resolved theme is set as `data-theme="light"` or `data-theme="dark"` on `<html>`. Tokens are defined under `:root[data-theme="light"]` and `:root[data-theme="dark"]`.
- The preference (`system` | `light` | `dark`) is stored in `localStorage` under `budget.theme`. It is a per-device convenience, so it is not stored on the server.
- A small inline script in `index.html` sets `data-theme` before first paint to prevent a flash of the wrong theme. It must be covered by a CSP hash (design doc section 6).
- When the setting is System, listen to `prefers-color-scheme` changes and update live.
- Set `color-scheme: light` or `dark` on `<html>` so native controls and scrollbars match.
- Update `<meta name="theme-color">` on every theme change: `#F8FAFC` in light, `#0F172A` in dark, so the phone's status bar matches the app background.
- Theme changes apply instantly. Do not animate the colour swap.

## 3. Colour tokens

Components reference these CSS custom properties only.

### 3.1 Surfaces, text and brand

| Token | Light | Dark | Use |
|---|---|---|---|
| `--color-bg` | `#F8FAFC` | `#0F172A` | App background |
| `--color-surface` | `#FFFFFF` | `#192134` | Cards, sheets, tab bar |
| `--color-surface-2` | `#F1F5F9` | `#243049` | Pressed rows, keypad keys, progress track, skeletons |
| `--color-border` | `#E2E8F0` | `#2A3650` | Card edges and dividers (decorative) |
| `--color-border-strong` | `#64748B` | `#64748B` | Input and control outlines (3:1 or better against bg and surface) |
| `--color-text` | `#0F172A` | `#F8FAFC` | Primary text (17:1 / 15:1 on surface) |
| `--color-text-muted` | `#475569` | `#94A3B8` | Secondary text, labels (7.6:1 / 6.3:1 on surface) |
| `--color-text-subtle` | `#64748B` | `#8291A8` | Placeholders, hints. On `bg` and `surface` only, never on `surface-2` (4.8:1 / 5.0:1) |
| `--color-primary` | `#1E40AF` | `#60A5FA` | Primary button fill, links, active tab, normal progress fill, focus ring |
| `--color-on-primary` | `#FFFFFF` | `#0F172A` | Text and icons on primary (8.7:1 / 7.0:1) |
| `--color-primary-soft` | `#DBEAFE` | `#1E3A5F` | Selected chips, active tab pill. Text on it is `--color-text` |
| `--color-overlay` | `rgba(15,23,42,0.45)` | `rgba(0,0,0,0.60)` | Scrim behind sheets and dialogs |

### 3.2 Status

Each status has a text colour (for words and icons, 4.5:1 or better), a fill (for bars and dots, 3:1 or better) and a soft background (for badges).

| Status | Meaning | Token | Light | Dark |
|---|---|---|---|---|
| Negative | Debit over budget; destructive | `--color-negative` (text) | `#B91C1C` | `#F87171` |
| | | `--color-negative-fill` | `#DC2626` | `#F87171` |
| | | `--color-negative-soft` | `#FEE2E2` | `#3F1D24` |
| Positive | Credit ahead of target; success | `--color-positive` (text) | `#047857` | `#34D399` |
| | | `--color-positive-fill` | `#059669` | `#34D399` |
| | | `--color-positive-soft` | `#D1FAE5` | `#12352F` |
| Warning | Debit at 80% or more of its limit | `--color-warning` (text) | `#B45309` | `#FBBF24` |
| | | `--color-warning-fill` | `#B45309` | `#FBBF24` |
| | | `--color-warning-soft` | `#FEF3C7` | `#3B2F14` |
| Favourite | A pinned category's star (not a status) | `--color-favourite` | `#D97706` | `#FBBF24` |

Text on a soft background uses the matching status text colour. Text on a destructive button fill (`--color-negative-fill`) is `#FFFFFF` in light (4.8:1) and `#0F172A` in dark (6.5:1): use `--color-on-negative`.

### 3.3 Status rules for categories

| Category type | Condition | Status | Bar fill | Icon (Lucide) | Word |
|---|---|---|---|---|---|
| Debit | under 80% of budget | Normal | `--color-primary` | none | "$X left" |
| Debit, spent over the cycle, current cycle only | under 80%, and past the today line | Ahead of pace | `--color-primary` | `gauge` | "$X ahead of pace", in `--color-text-muted` |
| Debit | 80% to 100% | Warning | `--color-warning-fill` | `triangle-alert` | "$X left" |
| Debit | over 100% | Negative | `--color-negative-fill` | `circle-alert` | "Over by $X" |
| Debit commitment ("In one go") | unpaid or part-paid | Normal | `--color-primary` | none | "$X still due" |
| Debit commitment | paid in full (100%) | Positive | `--color-positive-fill` | `check` | "Paid" |
| Debit commitment | over 100% | Negative | `--color-negative-fill` | `circle-alert` | "Over by $X" |
| Credit | under 100% of expected | Normal | `--color-primary` | none | "$X to go" |
| Credit | exactly 100% | Positive | `--color-positive-fill` | `check` | "Received" |
| Credit | over 100% | Positive | `--color-positive-fill` | `trending-up` | "Ahead by $X" |

The thresholds are presentation only. Whether a category is over or ahead comes from the API rollup; the front end does not recompute it.

**Ahead of pace** is a nudge, not an alarm, so it keeps the Normal bar and muted text; Over and Warning win over it. The today line sits at budget × day ÷ cycle length (the end of today), and $X is what has been spent beyond it. It needs a today, so a past or upcoming cycle never shows it. It applies only to a spending category marked as spent "Over the cycle" (`spreadEvenly`, the default); a bill marked "In one go" would otherwise read as ahead of pace from the day it is paid.

**Commitments** are spending categories marked "In one go" (`spreadEvenly` false): bills such as rent, rates or insurance. They are paid rather than spent down, so they never say "$X left", never show the 80% warning and never show Ahead of pace. Paid is a success, so it takes the Positive fill and `check`. Like the 80% threshold, the front end works it out, because it depends on today and a cached answer may be yesterday's.

### 3.4 Category and chart palette

Eight slots. No red and no green, because those are status colours. All are 4.4:1 or better against their theme's surface.

| Slot | Light | Dark | Line style in charts |
|---|---|---|---|
| `blue` | `#2563EB` | `#60A5FA` | solid |
| `orange` | `#C2410C` | `#FB923C` | dashed |
| `violet` | `#7C3AED` | `#A78BFA` | dotted |
| `cyan` | `#0E7490` | `#22D3EE` | dash-dot |
| `pink` | `#DB2777` | `#F472B6` | solid |
| `teal` | `#0F766E` | `#2DD4BF` | dashed |
| `ochre` | `#A16207` | `#FACC15` | dotted |
| `slate` | `#475569` | `#CBD5E1` | dash-dot |

- Exposed as `--cat-blue`, `--cat-orange`, and so on.
- **A category's `Colour` is stored as the slot name (`"blue"`), never as a hex value.** That is what lets one stored value render correctly in both themes. New categories take the next unused slot; after eight, slots repeat and the icon tells them apart.
- Category colour is used for the category's icon chip and for its line in the trend chart. It is never used for the progress bar, which always shows status (3.3).

## 4. Typography

- **Family:** Inter (variable), self-hosted with `@fontsource-variable/inter`. Do not load fonts from Google's CDN: the CSP allows `self` only and the app must work offline. Fallback stack: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`.
- **Every amount uses** `font-variant-numeric: tabular-nums` (utility class `.num`), so columns of money line up and figures do not jitter as they change.
- Sizes are in `rem` so the user's text-size setting is respected. Never disable pinch zoom.

| Token | Size / line height | Weight | Use |
|---|---|---|---|
| `--text-display` | 2rem / 2.5rem | 700, tracking -0.02em | The one hero amount per screen (spent this cycle, keypad amount) |
| `--text-title` | 1.375rem / 1.75rem | 600 | Screen titles |
| `--text-heading` | 1.0625rem / 1.5rem | 600 | Card and section headings, row titles |
| `--text-body` | 1rem / 1.5rem | 400 | Default text, inputs (16px stops iOS zooming on focus) |
| `--text-label` | 0.875rem / 1.25rem | 500 | Buttons, secondary row text, chart axes |
| `--text-caption` | 0.75rem / 1rem | 500 | Tab labels, badges, timestamps. Nothing is smaller than this |

One display-size number per screen. Headings are sentence case. No all-caps except the optional caption above a section.

## 5. Spacing, shape and elevation

- **Spacing scale (4px base):** `--space-1` 4, `--space-2` 8, `--space-3` 12, `--space-4` 16, `--space-5` 20, `--space-6` 24, `--space-8` 32, `--space-12` 48.
- Screen side gutter: 16. Gap between cards: 12. Card padding: 16. Gap between sections: 24.
- **Radius:** `--radius-sm` 8 (inputs, chips, keypad keys), `--radius-md` 12 (cards, buttons), `--radius-lg` 20 (top corners of sheets), `--radius-full` (pills, progress bars, icon chips).
- **Elevation:** cards have a 1px `--color-border` and no shadow. Only things that float get a shadow: sheets, dialogs, toasts and a screen being swiped back use `--shadow-float` (`0 8px 32px rgba(15,23,42,0.16)` light, `0 8px 32px rgba(0,0,0,0.5)` dark).
- **Z-order:** content 0, tab bar 10, toast 20, scrim 30, sheet and dialog 40.

## 6. Layout

- Mobile first. Designed for 360 to 430px wide. From 600px up, the content column is capped at 480px and centred on `--color-bg`; nothing else changes. There is no separate desktop layout.
- Viewport: `width=device-width, initial-scale=1, viewport-fit=cover`. Never `user-scalable=no` or `maximum-scale`.
- Full-height screens use `100dvh`, not `100vh`.
- **Safe areas:** the top bar adds `env(safe-area-inset-top)`; the tab bar and any sticky bottom button add `env(safe-area-inset-bottom)`. Scrollable content gets bottom padding of tab bar height plus the inset so the last row is never hidden.
- Set `scroll-padding-top` and `scroll-padding-bottom` on the scroll container to the heights of the top bar and tab bar, so a focused element is never hidden behind them.
- Landscape is supported, not locked out: the same centred column, and sheets scroll internally when the screen is short. The manifest does not set `orientation`.
- No horizontal scrolling anywhere. Long category names truncate with an ellipsis on one line; amounts never truncate.
- **Launch images.** The installed app opens on the mark at `--mark-lg` centred on `--color-bg`, in the theme the phone is in (`public/splash/`, made by `scripts/splash.mjs`), so there is no blank or wrong-theme flash before the first screen.
- Set `overscroll-behavior-y: contain` on the app shell so pull-down does not trigger the browser's refresh in standalone mode.
- Reserve space for anything that loads (skeletons of the final size) so the layout does not jump.

## 7. Motion

CSS transitions only. No animation library.

| Token | Value | Use |
|---|---|---|
| `--dur-press` | 100ms | Press feedback |
| `--dur-fast` | 150ms | Colour, opacity, small state changes |
| `--dur-base` | 250ms | Sheet and dialog enter, progress bar fill |
| `--dur-exit` | 180ms | Sheet and dialog exit (exits are faster than enters) |
| `--ease-out` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | Entering |
| `--ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | Leaving |
| `--dur-nav` | 350ms | Screen push and pop |
| `--ease-spring` | `linear(...)`, a sampled critically damped spring | Screen push and pop, sheet enter. No overshoot |

- Animate `transform` and `opacity` only. Progress bars animate `transform: scaleX()`, never `width`.
- Press feedback: `scale(0.98)` plus the `surface-2` background. There is no hover-only behaviour anywhere.
- Under `prefers-reduced-motion: reduce`: no transforms, sheets and dialogs appear with a 100ms fade, progress bars render at their final value.
- Haptics (`navigator.vibrate(10)`) where supported: on saving a transaction and on confirming a destructive action. Never on plain navigation. iOS Safari supports none, so every haptic moment also has a visible one (section 9, Add-transaction sheet).
- **Screen transitions.** Drilling in (a category row, a cycle row, the Categories card) is a push: the new screen slides in from the trailing edge over the old one, which drifts a quarter of the way out, over `--dur-nav` with `--ease-spring`. Back is the same played backwards (a pop). Switching tabs and changing a filter never slide. Only the routed screen moves; the tab bar holds still. Built with the View Transitions API (`navigation/transition.ts`); without it, and under reduced motion, the screen just changes.
- **Exits.** Sheets, dialogs and toasts leave the way they came over `--dur-exit` with `--ease-in`: a sheet sinks, a dialog shrinks and fades, a toast drops and fades.
- The large title on a tab's root screen collapses into the top bar as the screen scrolls (section 9, App shell). It is the one motion tied to scrolling, because it is driven by the scroll and settles with it, as iOS does.

## 8. Icons

- Lucide (`lucide-react`), outline style only, stroke width 2 everywhere. Two sizes: `--icon-md` 24px (default) and `--icon-sm` 20px (inside buttons and badges). No other sizes, no filled variants. One exception: a pinned category's star fills with `--color-favourite` (outline and muted when not pinned), as iOS fills `star`.
- Icons that carry meaning (status icons, icon-only buttons) need 3:1 or better against their background. Align icons to the text's centre line with an 8px gap.
- Sign-in provider buttons follow the provider's own branding, unmodified: their mark, their wording and their colours. They are the only third-party brand assets in the app. Today that is **"Continue with Google"**, with Google's four-colour "G" and Google's light and dark button colours (fill, stroke, text) as `--brand-google-*` tokens, the one place a non-semantic colour is allowed; **"Sign in with Apple"** follows Apple's guidelines when it is added (L1b). Microsoft sign-in has been removed. The button keeps our height (48), radius and focus ring; the label is Inter 600 rather than Google's Roboto Medium, because the app self-hosts one typeface. When a provider is offered, its button comes first and "Try the demo" is the secondary button under it.
- The app mark (`BrandMark`, drawn from `public/favicon.svg`, the same file the PWA icons are rasterised from) is the one full-colour, non-Lucide icon of our own. It appears in three places only: before the title in every screen's top bar (`--icon-md`), as the Home tab's icon (`--icon-md`), and above the name on the sign-in screen (`--mark-lg`). It is always decorative (`alt=""`), because a name or title beside it says the same thing.
- A category's `Icon` is stored as the Lucide icon name (`"utensils"`), shown inside a 40px round chip: slot colour at 15% opacity as the background, slot colour for the icon.
- No emoji as icons. Decorative icons are `aria-hidden="true"`. An icon-only button always has an `aria-label`.

## 9. Components

Every interactive element is at least 44x44px (48px preferred) with at least 8px between neighbouring targets, and shows a visible `:focus-visible` ring: `outline: 2px solid var(--color-primary); outline-offset: 2px`.

**States, for every control.** Pressed (section 7), focused (the ring above), selected and disabled must each be distinguishable in both themes. Disabled: the native `disabled` attribute (or `aria-disabled` with the action blocked), 40% opacity, no press feedback. Selected state is announced, not only drawn: the active tab has `aria-current="page"`, segmented controls are a `radiogroup`, and a toggle — the category pin — uses `aria-pressed`. Use real `<button>`, `<a>` and `<input>` elements; never a clickable `<div>`. Focus order follows visual order.

**Gestures.** One gesture per region. A sheet is dragged by its handle and header only, so dragging never fights the sheet's own scrolling. No swipe actions on list rows (edit and delete are reached by tapping the row), which also keeps the phone's edge back-swipe free. Every drag has a button alternative.

**Edge swipe back.** On a pushed screen in the installed app, a swipe from the leading 24px drags the screen right with the finger, carrying `--shadow-float` on its leading edge while it is lifted. Released past a third of the width, or on a flick, it finishes the pop from where the finger let go (`--dur-base`); otherwise it springs back. It is installed-only, because in a Safari tab the browser's own edge swipe already goes back. Unlike iOS, the screen underneath is not drawn until the pop starts; the background shows through while dragging. The back button stays.

**App shell.** Top bar (56px plus top inset): the app mark then the screen title on the left, at most one action on the right. Scrolling content. Bottom tab bar. A tab's root screen (Home, Activity, Cycles, Settings) opens with a large title in `--text-display` under a bar that holds only the mark; as the content scrolls, the large title scrolls away and the screen title fades into the bar, with a hairline `--color-border` under the bar once content is beneath it. Pushed screens use the compact bar from the start.

**Bottom tab bar.** Five tabs, the most it may hold: Home, Activity, Add, Cycles, Settings. Height 56px plus bottom inset, `--color-surface`, 1px top border. Each tab except Add is an icon with a caption label that is always visible. Home's icon is the app mark (section 8), not `house`; Activity's is `receipt-text`. The tab's label stays "Home", but the Home screen's title in the top bar is the app's name, "Tightarse", in every state (loading, error, empty). Active tab: `--color-primary` icon and label on a `--color-primary-soft` pill. Add sits in the middle as a raised 56px circle, filled `--color-primary` with a `--color-on-primary` `plus`, standing 16px proud of the bar; it is the one control with `--shadow-float` (cards stay flat). It has no caption, so its accessible name is "Add transaction". It opens the add-transaction sheet over the current screen rather than navigating, and is never marked current. Each tab keeps its own scroll position and history; the back gesture is predictable. Tapping the tab you are already on scrolls its root to the top, or from a pushed screen pops back to the root.

**Card.** `--color-surface`, 1px border, `--radius-md`, 16 padding. A tappable card shows a trailing `chevron-right`. Rows inside a list where every row is tappable (category rows, Activity rows) carry no chevron: it would be on every line and say nothing.

**Cycle header (Home).** Caption "1 Sep to 30 Sep · day 12 of 30", then a Spending / Income segmented control (Spending first and selected on open). The control picks what the overview below it and the category list show, one type at a time. The overview is built from tokens, never a chart library:
- Spending: the hero in `--text-display` is total spent, with "spent of $X budgeted" muted under it; one full-width progress bar of spent against budgeted, with the today line, and its status word and icon under it (the cycle's totals take the category rules in 3.3, without ahead of pace); then stat tiles: Left to spend, Days left (today included), Per day left (left ÷ days left, never below zero).
- Income: the hero is total received, with "received of $X expected"; the bar is received against expected, with no today line; tiles: Still to come, and Received (income categories received in full, "1 of 2").
- Stat tiles: a caption label over a `--text-heading` value in `.num`, `--color-surface`, 1px border, `--radius-md`, three across at 360px and wrapping at large text sizes.

**Category row.** Icon chip, name (`--text-heading`, truncates), amount "spent / budget" right-aligned in `.num`. Beneath: a progress bar 8px tall, `--radius-full`, track `--color-surface-2`, fill per 3.3, capped at 100% wide. Beneath that: the status word, with its icon when not Normal. The bar has `role="progressbar"` with `aria-valuetext` such as "Food: $420 of $400, over by $20". In the current cycle only (Home, and cycle detail when the cycle is Current and Confirmed), every bar also carries a today line: a 2px upright in `--color-text`, 4px proud of the track above and below, placed at day ÷ cycle length (the end of today). It is decorative (`aria-hidden`), since the cycle header says "day 12 of 30" in words, and it is never red. Past and upcoming cycles have no line. Debit and credit categories are listed in separate sections headed "Spending" and "Income"; on Home only the one picked in the cycle header is shown.

A category row is a link to Activity filtered to that category in that cycle.

**Activity.** The current cycle's transactions (or, from a category row, that row's cycle), grouped by day, newest first. Each day has a heading, "Today", "Yesterday", then "Sat 21 Nov", with that day's total right-aligned in `.num`. Above the list: the cycle's date range as a caption, a Spending / Income segmented control, then a chip row ("All" plus each category of that type). The filter is kept in the URL, so a category row links straight to it and Back returns to the same view. A row is the category's icon chip, its name, the note (muted, truncates) and the amount; tapping it opens the edit sheet. Reached from a category row it has a Back button; from the tab it does not.

**Categories (Settings).** Two modes, as an iOS list has. View: each row is the category's chip, name and budget (a tap opens its sheet) and a favourite star toggle (`aria-pressed`). Edit, from Edit / Done as the top bar's one action: each row gains a remove button (`circle-minus` in `--color-negative`, confirmed by a dialog), the move up / move down buttons and the drag handle, and drops its chip to leave the name room; the star is hidden. The category sheet opens with a live preview of the row (chip, name, budget) above its fields and holds no favourite or remove controls.

**Settings.** An inset grouped list, as iOS Settings is (`ui/ListGroup`). Each group has a muted `--text-label` header over one `--color-surface` card with 1px border and `--radius-md`; its rows are at least 52px tall and split by `--color-border` hairlines, and a muted caption footnote may sit under the card. A row reads its value on the right in `--color-text-muted` (truncating), and a row that opens something carries a `chevron-right`. Changing a value opens a sheet (Start date, Profile) so the list itself never holds a form; actions (Export my data, Sign out) are plain rows with a leading icon, and Delete account is a row in `--color-negative`. Groups: Appearance, Budget, Plan, Current cycle, Profile, Account.

**Onboarding.** A focused flow: the tab bar is hidden from start to finish, as a full-screen cover hides it natively, and every step has a Back button. One step per screen, each its own history entry (`?step=`), pushed forward and popped back: "About you" (a new account only, captioned "Before you start"), then "Step 1 of 3" dates and opening balance, "Step 2 of 3" categories, "Step 3 of 3" confirm. The caption sits above the step's heading in muted `--text-caption`. Each step ends in one full-width primary button. Coming back to a draft opens on the categories with the dates one Back away. The categories step offers suggestions (Rent, Groceries, Eating out, Transport, Bills, Phone and internet, Fun, Salary) as `--color-surface-2` pills with the category icon and a trailing `plus`; one the cycle already has is not offered, and a tap opens the category sheet filled in except for the budget. The confirm step reads the cycle back as a grouped list (dates, opening balance, categories, spending budget, expected income) above Confirm budget.

**Status badge.** Pill, caption size, soft background with matching status text colour, icon plus word. Used in the cycle list (Current, Past, Upcoming, Draft) and on cycle detail.

**Buttons.** Height 48, `--radius-md`, `--text-label` at 600. Primary (filled `--color-primary`), secondary (1px `--color-border-strong`, transparent), ghost (text only), destructive (filled `--color-negative-fill`). One primary button per screen. A sticky bottom primary button is full width. While a request is pending the button is disabled and shows a spinner in place of its icon, keeping its width.

**Inputs.** Always a visible label above; a placeholder is never the label. Height 48, 1px `--color-border-strong`, `--radius-sm`, 16px text. Errors appear directly under the field in `--color-negative` with an icon, linked by `aria-describedby`; focus moves to the first invalid field on submit, and the inline errors stay until fixed. A form with several fields (onboarding) also shows a linked error summary at the top when more than one field fails, and focuses that instead. Use the right keyboard: `inputmode="decimal"` for money, `type="date"` for dates, `type="search"` for search.

**Add-transaction sheet.** A bottom sheet that opens with the amount focused.
- The amount is shown in `--text-display` with the currency symbol. A Spending / Income segmented control sits above it.
- The app's own numeric keypad: a 3 by 4 grid of digits, decimal point and backspace. Keys are at least 56px tall, `--color-surface-2`, `--radius-sm`, separated by 8px. The keypad, not the system keyboard, is used here so the layout does not jump.
- Order, top to bottom: Spending / Income, amount, category chips, keypad, date, note, then the sticky Save. A spend on a usual category is amount, one tap, Save, with nothing to scroll at 360px.
- Category chips: at most six categories of the chosen type, as one radio group of pills (44px tall, `--color-surface-2`, no border: the category's icon in its slot colour, then the name, which truncates). Order: pinned favourites (in the order they were pinned), then the most used on this device, then the cycle's own order to fill. A pin is per device and is set from the star on the category's row on Categories (filled `--color-favourite` when pinned); the use count is per device too. Selected is the `--color-primary-soft` tint plus a tick that stands in place of the icon, so the pill keeps its width and nothing rewraps; the focus ring is on the pill. A category picked from More, or the one being edited, is shown as the selected chip even when it is not among the six.
- A last pill, More, appears only when some categories are not chips. It opens a search field and the full list under the chips: favourites, then the last-used category, then the rest. Pinned rows carry a small star, and the grouping is a caption reading "Favourites" rather than a heading, because every row belongs to one radio group. Rows are category rows without the bar. Picking one closes the list. The list is capped at about four rows and scrolls inside its own box.
- The date is a row of chips, Today, Yesterday and Pick…, with Today selected. Pick… opens the system date picker and its chip then shows the chosen date. The note is optional and always shown, full width under the date: never behind a button.
- Every keypad press gives the amount a brief pulse (scale 1.04 over `--dur-press`), the visible stand-in for the key click iOS gives native keyboards.
- Save is a sticky primary button, disabled until there is an amount and a category. On save: haptic, a tick replaces the button's label for `--dur-base`, the sheet closes, the toast says "Saved" with an Undo action, and on Home the category's row is tinted `--color-primary-soft` for one second while its bar eases to the new length.
- Saving into a past cycle shows the closing-balance prompt (see Dialog).

**Bottom sheet.** `--color-surface`, `--radius-lg` on the top corners, a 36x4px drag handle, scrim behind. Maximum height 90dvh with internal scrolling. Closes by dragging down, tapping the scrim, the Escape key, or a visible Close button (a drag is never the only way). Focus is trapped while open and returns to the element that opened it.

**Dialog.** Centred, maximum width 320, for confirmations only. Title, one or two sentences, two buttons with the safe choice on the left. Required uses:
- Moving the cycle start date: "This also moves every upcoming cycle. Past cycles stay as they are."
- Editing a past cycle's transactions: "You changed a past cycle. Update its closing balance too?" with "Update balance" and "Not now".
- Any delete that cannot be undone (a category, the account). Deleting a transaction is not confirmed: it happens at once and the toast says "Deleted" with Undo.

**Toast.** Sits above the tab bar, `--shadow-float`, disappears after 4 seconds, one at a time, announced with `aria-live="polite"`. An error toast stays until dismissed.

**Connectivity banner.** A slim bar under the top bar. Offline: "Offline. Changes will sync when you're back online." With queued changes: "3 changes waiting to sync." Uses `--color-surface-2` and muted text. It is information, not an error.

**Cycle list row.** Date range as the heading, a status badge, then spent against budgeted and the amount accrued (positive in `--color-positive`, negative in `--color-negative`, each with a + or − sign), and a chevron.

**Segmented control.** Used for the theme, Spending / Income, and the chart filter. `--color-surface-2` track with the selected segment on `--color-surface`. At most four segments. For the category chart filter, which can have more options, use a horizontally scrolling chip row inside its own container instead; the page itself still never scrolls sideways.

**Empty states.** An icon, one sentence, one action. First login: "No budget yet. Set up your first cycle." There is no illustration set.

**Skeletons.** `--color-surface-2` blocks of the final size with a slow opacity pulse (none under reduced motion). Cached data is shown immediately, so skeletons appear only on a true first load.

## 10. Charts

Recharts, drawn as SVG.

- **Home and cycle detail do not use a chart library.** The category rows with progress bars are the visualisation. They are more readable on a phone than a pie or bar chart and carry the status rules. Home's cycle overview is the same progress bar plus stat tiles, drawn from tokens.
- **Trend (Cycles page):** a line chart across cycles. Filters: Total spending, one category, or Money accrued. One series at a time by default, in `--color-primary` for total and accrued, or the category's slot colour for a category.
  - If several categories are ever shown together, the limit is four, each with its slot colour **and** its line style from 3.4, labelled at the line end rather than in a separate legend.
  - Accrued can go below zero: draw a zero baseline in `--color-border-strong`. The line stays one colour; positive and negative are shown in the tooltip and the table with + and − signs.
  - With fewer than three cycles, show the values as stat cards instead of a line.
- Height 220px. X axis: cycle start date as "1 Sep". Y axis: at most four ticks, compact currency ("$1.2k"). Grid lines in `--color-border`, horizontal only. Axis text is `--text-caption` in `--color-text-muted`.
- Points are 4px dots with a 44px invisible hit area. Tapping a point shows a tooltip (`--color-surface`, 1px border) with the cycle dates and the exact amount. There is no hover-only interaction.
- Chart colours are read from the CSS variables at render time so a theme change redraws correctly.
- Accessibility: every chart has a one-sentence text summary above it ("Spending fell 8% over the last 6 cycles") and a "View as table" toggle showing the same data. The SVG has `role="img"` and an `aria-label`.

## 11. Number and date formatting

- Money goes through `Intl.NumberFormat("en-AU", { style: "currency", currency })` with the user's `Currency`. Always two decimals in lists and forms; compact form on chart axes only.
- A negative amount uses a true minus sign, "−$20.00", never brackets and never colour alone. Income in mixed lists is prefixed with "+".
- Dates read "1 Sep" inside the current year and "1 Sep 2025" otherwise. Cycle ranges read "1 Sep to 30 Sep".
- Amounts are right-aligned in lists.

## 12. Accessibility baseline

- Text contrast 4.5:1 or better; graphics and control outlines 3:1 or better, in both themes. New colours must be checked before they are added to this file.
- Status is always colour plus icon plus word.
- Everything works with a keyboard: logical tab order, a visible focus ring, Escape closes sheets and dialogs.
- Touch targets 44px or larger, 8px apart.
- Inputs have visible labels; errors are next to the field and announced.
- `prefers-reduced-motion` is respected everywhere.
- The page reflows at 200% text size without loss of content.
- `lang="en-AU"` on `<html>`.

## 13. Avoid

- Glassmorphism, backdrop blur, gradients, neon, drop shadows on cards.
- Red or green for anything other than the statuses in 3.2.
- Raw hex values, or Tailwind palette classes such as `text-gray-500`, inside components. Use tokens.
- Storing a hex value as a category's colour.
- Pie and donut charts. The user stories ask for per-category status and a trend line; neither is a proportion.
- Hover-only behaviour, tooltips that need hover, `cursor: pointer` as the only affordance.
- Placeholder-only labels. Errors shown only at the top of a form.
- Animating `width`, `height`, `top` or `left`. Scroll-triggered animation, except the collapsing large title (section 7). Any animation library.
- Web fonts from a CDN.
- Disabling zoom. Text under 12px.
- More than one primary button per screen. More than five bottom tabs.

## 14. Before a UI change is done

- [ ] Checked in light and dark, including the toggle itself and the System setting.
- [ ] Checked at 360px and 430px wide, in landscape, and in standalone mode on a phone with a notch (safe areas).
- [ ] Checked at the largest system text size and at 200% zoom: nothing clipped or overlapping.
- [ ] Pressed, focused, selected and disabled states are all distinguishable in both themes, and pressing never shifts the layout.
- [ ] Selected and expanded states are announced (`aria-current`, `aria-pressed`, `aria-expanded`); decorative icons are `aria-hidden`; icon-only buttons have a name.
- [ ] Focused elements are not hidden behind the top bar, tab bar or a sheet.
- [ ] Any drag or swipe has a button alternative, and no gesture conflicts with scrolling or the back-swipe.
- [ ] Scrim checked against the real screen behind it in both themes.
- [ ] Only tokens used: no raw hex, no ad hoc spacing or radius values.
- [ ] Amounts use `.num` and the shared money formatter.
- [ ] Every status shows colour, icon and word.
- [ ] Targets are 44px or larger; the focus ring is visible; sheets trap and return focus.
- [ ] Inputs have visible labels and the right `inputmode`.
- [ ] Works offline: cached data renders and the connectivity banner appears.
- [ ] Loading reserves space; nothing jumps.
- [ ] Reduced motion checked.
- [ ] Charts have a text summary and a table view.
