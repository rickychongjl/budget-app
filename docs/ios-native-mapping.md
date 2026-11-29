# iOS native mapping

The PWA is the app in daily use. A native iOS client (SwiftUI) is planned once there is a Mac to build it on, and it will
be a rewrite of `src/web`, not a wrapper. This file is the bridge: for every pattern the PWA uses, it names the native
equivalent, so the rewrite is a translation rather than a redesign. Keep it up to date when a pattern is added or changed.

Screens, components and their transitions are drawn in the storybook artifact
(<https://claude.ai/artifact/D5axtxP335tJWYsKcLjxo7>). The rules for how things look stay in
`design-system/budget/MASTER.md`; this file says how each rule is met natively.

## Rules for PWA work now

These keep the PWA a clean foundation for the rewrite.

1. **Rules live in pure modules, not components.** Anything a native client has to compute the same way (status words,
   pace, totals, navigation depth, chart series) goes in a `.ts` file with no React and no DOM, tested on its own. The
   component only formats and draws. Existing examples: `features/home/categoryStatus.ts`, `features/home/overview.ts`,
   `features/cycles/trend.ts`, `format/money.ts`, `format/dates.ts`, `offline/overlay.ts`, `navigation/routes.ts`.
2. **Tokens are the only source of a value.** Colours, type, spacing, radius and motion live in `theme/tokens.css`. Script
   reads them from there (`motion/motion.ts`, `theme/cssColour.ts`) rather than repeating them. The native app gets one
   table to copy.
3. **Use a pattern iOS already has.** Push and pop, sheets, tab bar behaviour, Edit mode, grouped lists, confirmation
   dialogs. A web-only invention has nothing to map to and gets designed twice.
4. **The server decides.** Anything that needs the server's answer (past-cycle edits, plan limits, rollover) stays on the
   server. Both clients ask the same API.

## Architecture

| PWA | Native | Notes |
|---|---|---|
| `api/client.ts` (fetch, CSRF token, `ProblemError` / `NetworkError`) | `APIClient` with `URLSession` and `async`/`await`, the same two error cases | The BFF cookie suits a browser. The native app needs a token sign-in (Asana N2) and Sign in with Apple (L1b). |
| `api/types.ts` | `Codable` structs | Field for field. |
| TanStack Query + `useCachedQuery` (Dexie copy of each answer) | An `@Observable` store per feature, with answers cached in SwiftData or GRDB | Same "show cached, then refresh" behaviour. |
| `offline/outbox.ts` + `POST /api/sync` | A persisted outbox table drained by a sync actor (and `BGAppRefreshTask`) | `ClientId` idempotency is unchanged. |
| `offline/overlay.ts` (rollup maths for queued rows) | A Swift port of the same function | Must stay in step with `CycleRollup.Line`, the same as today. |
| `localStorage` conveniences (theme, favourites, last category, chip use counts) | `@AppStorage` | Per device, as now. |
| React Router routes | `TabView` with one `NavigationStack` per tab; `navigation/routes.ts` places become `NavigationPath` values | See Navigation. |

## Tokens

| Token family (`tokens.css`) | Native |
|---|---|
| `--color-*`, `--cat-*` (light and dark values) | Colour assets with Any/Dark appearances in the asset catalogue, named the same (`colorPrimary`, `catBlue`). A category's stored slot name maps straight to an asset. |
| `--text-display` … `--text-caption` | Inter bundled in the app, with a `Font` extension per role, scaled by `@ScaledMetric` / Dynamic Type. |
| `--space-*`, `--radius-*` | A `Spacing` and `Radius` enum of `CGFloat`. |
| `--shadow-float` | `.shadow` on sheets and the Add button only. |
| `--dur-press` / `--dur-fast` / `--dur-base` / `--dur-exit` | `Animation.easeOut(duration:)` with the same values. |
| `--dur-nav` + `--ease-spring` (critically damped spring) | `Animation.smooth(duration: 0.35)`; native push and sheets already move like this. |
| `prefers-reduced-motion` | `@Environment(\.accessibilityReduceMotion)` |
| `data-theme` System / Light / Dark | `.preferredColorScheme(nil / .light / .dark)` |

## Navigation and motion

| PWA | Native |
|---|---|
| Tab bar (`shell/AppShell.tsx`): Home, Activity, Add, Cycles, Settings | `TabView`. Add is not a tab: a floating button over the tab bar (or a toolbar `+`) that presents the Add sheet. |
| Push and pop (`navigation/transition.ts`, View Transitions, `PushLink`, `useAppNavigate`) | `NavigationLink` and `navigationDestination`. The slide, the edge back-swipe and the title animation come for free. |
| Large title on tab roots (`shell/Screen.tsx`, IntersectionObserver) | Free: `.navigationTitle` with `.navigationBarTitleDisplayMode(.large)` on roots and `.inline` on pushed screens. |
| Back button in `Screen` | The system back button. |
| Edge swipe back (`shell/useEdgeSwipe.ts`, rules in `navigation/edgeSwipe.ts`) | Free: `NavigationStack`'s interactive pop, with the previous screen drawn underneath. Drop the PWA code. |
| Tap the tab you are on: scroll to top, or pop to root (`navigation/routes.ts` `tabTapAction`) | The system's own `TabView` behaviour. |
| Per-screen scroll memory (`shell/useScrollMemory.ts`) | Free: each `NavigationStack` keeps its views alive. |
| Sheet (`ui/Sheet.tsx`), exit held back by `motion/useExit.ts` | `.sheet(isPresented:)` with `.presentationDetents([.large])` and `.presentationDragIndicator(.visible)`. Dismissal animation and drag are built in. |
| Dialog (`ui/Dialog.tsx`) for confirmations | `.confirmationDialog` for destructive choices, `.alert` for yes/no. |
| Toast with Undo (`ui/Toast.tsx`) | A small overlay view with a timer. There is no system toast; keep it above the tab bar. |
| iOS launch images (`public/splash/`, `scripts/splash.mjs`) | `UILaunchScreen` in Info.plist: the mark on the background colour asset, which follows dark mode by itself. |
| Connectivity banner | A slim view under the navigation bar, driven by `NWPathMonitor`. |
| `navigator.vibrate` (does nothing on iOS) | `.sensoryFeedback(.success, trigger:)` on save, `.impact` on keypad presses, `.warning` on destructive confirms. |

## Screens

| Screen (route) | Native view | Notes |
|---|---|---|
| Home (`/`) | `HomeView` in the Home tab's stack | Overview numbers from a port of `overview.ts`; rows from `categoryStatus.ts`. Category row → `navigationDestination` to Activity filtered. |
| Add / Edit transaction (sheet) | `TransactionSheet` | Keep the app's own keypad (no system keyboard), the chips and More list. |
| Activity (`/activity`, `?cycle=&category=`) | `ActivityView(cycle:category:)` | `List` with `Section` per day; the day heading becomes a sticky section header for free. |
| Cycles (`/cycles`) | `CyclesView` | Swift Charts replaces Recharts; keep the summary sentence and table view (`trend.ts` rules). |
| Cycle detail (`/cycles/:id`) | `CycleDetailView` | |
| Settings (`/settings`) | `Form` (inset grouped) | `ui/ListGroup` is a `Section` with a header and footer; `ListRow` with a value is a `LabeledContent`, and one that opens a sheet is a `Button` that sets the sheet's state. Start date and Profile are edited in sheets, as in the PWA. |
| Categories (`/settings/categories`) | `List` with `EditButton`, `.onMove`, `.onDelete` | Edit mode is the native home of reorder and remove. |
| Category sheet | `.sheet` with a `Form` | |
| Onboarding (`/onboarding?step=`) | A `.fullScreenCover` holding a `NavigationStack` of step views | `features/onboarding/steps.ts` is the step order, resume rule and captions; port it. Starter suggestions are `features/categories/starters.ts`. |
| Landing, Sign in, Pricing, Privacy, Terms | Sign in becomes Sign in with Apple plus Google; Landing and Pricing stay on the web. | |

## What only the native app can do

Real haptics, a Home Screen widget (Asana F1, WidgetKit, reading the same API), Live Activities, Shortcuts / App Intents
("Add $12 to Coffee"), and notifications without the Add-to-Home-Screen step (F3). Plan the API with these in mind; the
PWA does not need to fake them.
