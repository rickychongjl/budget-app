# AGENTS.md

Budget PWA: personal monthly budget tracker, built to production standard as a portfolio piece.
.NET 10 / ASP.NET Core / EF Core / SQL Server, React 19 + Vite + TypeScript, Azure Container Apps, Bicep, GitHub Actions.
Full spec: `docs/solution-design.md` (source of truth; read the relevant section before non-trivial work).

## Architecture

Monolith: one ASP.NET Core app serves `/api/*`, `/auth/*` and the React SPA (`wwwroot`, fallback to `index.html`). One container image, same-origin.

| Project | Responsibility |
|---|---|
| `src/Budget.Domain` | Entities, value objects, rules (cycle maths, rollups, carry-forward, money) |
| `src/Budget.Application` | Use cases, DTOs, **repository interfaces**, FluentValidation, demo caps |
| `src/Budget.Infrastructure` | EF Core `DbContext`, repository impls, migrations, global query filters |
| `src/Budget.Api` | Host: Minimal API endpoints grouped by feature, auth, rate limiting, Data Protection, Dockerfile |
| `src/Budget.Jobs` | Console host: `migrate`, `rollover`, `reset-demo`. Thin: each entry point calls an Application use case |
| `src/web` | React PWA; knows the API only via HTTP |

### Dependency direction (strictly inward)

```
Domain  <-  Application  <-  Infrastructure  <-  Api
                                   ^
                                 Jobs
```

- Domain references nothing.
- Application references Domain only. It must never reference EF Core or Infrastructure.
- Infrastructure references Application. Api references Application + Infrastructure. Jobs references Infrastructure.
- Never add a reference that points outward.

### Repository pattern scope

- One narrow interface per aggregate: `ICycleRepository`, `ICategoryRepository`, `ITransactionRepository`, `IUserRepository`. Declared in Application, implemented in Infrastructure.
- Intent-revealing methods (`GetForCycleAsync(userId, cycle)`).
- Never expose `IQueryable`. No generic `IRepository<T>`.
- `IUnitOfWork.SaveChangesAsync` wraps `DbContext.SaveChangesAsync`.
- Use-case tests run against in-memory fakes, not EF.

### Domain and data rules

- Money is `decimal(18,2)` and positive; direction comes from the category `Type` (Debit | Credit, immutable). A negative amount is a reversal.
- Cycles are stored rows, fixed at 30 days inclusive (`EndDate = StartDate + 29`). Users never set an end date.
- Current cycle = earliest cycle with `EndDate >= today` (user's `TimeZone`; use `TimeProvider`, never `DateTime.Now`).
- Only the current cycle's `StartDate` can change. It must be after the previous cycle's end (no overlap, gaps allowed), and future cycles are re-dated to follow. Past cycles never move.
- A transaction belongs to a cycle by `CycleId`, set at creation and never recomputed from `OccurredOn`.
- Category name, icon, colour, order and budget are a per-cycle snapshot on `CycleCategory`. `Category` is only the stable identity and type.
- Past cycles: categories, budgets, start date and opening balance are read-only (`422`). Closing balance and transactions stay editable; a past-cycle transaction write is flagged so the UI prompts for a closing balance update.
- Rollover: one idempotent Application use case, `RolloverCycles`, creates the next cycle(s) until one covers today, copying `CycleCategory` rows; it skips users whose only cycle is `Draft`. Two triggers call it and nothing else may duplicate its logic: the hourly `budget-rollover` job (primary) and `GET /api/cycles/current` (fallback; logs a warning if it had to create a cycle). The unique index on `Cycle (UserId, StartDate)` makes a race harmless.
- Cross-user jobs (`rollover`) keep the tenant filter on: list `User` rows, then open a DI scope per user with `ICurrentUser` set.
- The first cycle is `Draft` until the user confirms it; transactions need a `Confirmed` cycle.
- **Tenant isolation:** every table except `User` has `UserId`. `BudgetDbContext` applies a global query filter on `UserId`, stamps it on insert, and rejects updates that change it. Never bypass with `IgnoreQueryFilters` outside `reset-demo` and the seed.
- Transactions carry a `ClientId` (idempotency key for offline sync); `(UserId, ClientId)` is unique.
- Migrations must be backward-compatible with the previous app version (expand, migrate, contract): the migration job runs before the new revision goes live.
- Errors are RFC 9457 `application/problem+json`. Validation lives in Application.
- A real user is created by their first sign-in, and only there: `Login` maps a validated provider token to a `User`, provisioning one when the subject is unknown (a concurrent duplicate loses on the unique `ExternalId` index and re-reads). `User.ExternalId` is provider-qualified, `google:<sub>` (Apple will be `apple:<sub>`); the same person through two providers is two accounts. The provider's `email_verified` must be true. `Email` comes from the token on every sign-in and is never logged. `migrate` ensures only the demo row. `Auth:AdoptLegacyUserEmail` lets the owner's first Google sign-in take over the one pre-Google row (a bare Entra oid) instead of making a new account (`LegacyAccountAdoption`). A refused sign-in issues no session and redirects to `/signin?error=<code>`, because the callback is a top-level navigation. `GET /auth/options` tells the SPA which sign-ins exist (`["demo", "google"]`).
- Every non-GET under `/api` and the `/auth` POSTs is antiforgery-checked (`RequireCsrfToken`): the client gets a token from the JSON body of `GET /auth/csrf`, keeps it in memory (again after signing in or out) and sends it as `X-XSRF-TOKEN`. A new route group for writes must opt in. Outside Development antiforgery needs the request to be https.
- No PII in logs.

## UI work

Before any change under `src/web` that affects how something looks, moves or is interacted with:

1. Read `design-system/budget/MASTER.md`.
2. If `design-system/budget/pages/<page>.md` exists for the screen, its rules override MASTER for that screen.
3. Run MASTER section 14 ("Before a UI change is done") before calling the work finished.

Hard rules (details in MASTER):

- Semantic tokens only (`--color-*`, `--cat-*`, `--space-*`, `--radius-*`, `--text-*`). No raw hex or ad hoc values in components.
- Light and dark are both first-class, toggled by `data-theme` on `<html>` (System / Light / Dark).
- Red means over budget or destructive, green means ahead of target or success. Nothing else. Status is always colour plus icon plus word.
- A category's `Colour` is a palette slot name (`"blue"`) and its `Icon` is a Lucide icon name. Never hex.
- Amounts use tabular numerals and the shared money formatter.
- Touch targets 44px or larger, safe-area insets, no hover-only behaviour, `prefers-reduced-motion` respected.
- Inter is self-hosted. No CDN fonts (CSP and offline). No animation library, no glass or blur, no pie charts.
- Do not change MASTER to fit a component. If a rule is wrong, raise it.

### Web app rules (`src/web`, full reasoning in `docs/plans/m6-web.md`)

- `api/client.ts` is the only caller of `fetch`. It holds the antiforgery token in memory and retries once on `csrf.invalid`. Errors are `ProblemError` (the server refused; switch on `code`) or `NetworkError` (no answer; keep and retry).
- **What a screen shows is `overlay(server snapshot, outbox)`.** Reads go through `useCachedQuery` (TanStack Query, with each answer also kept whole in Dexie). A write that must work offline (transaction create, edit, delete; category edit and reorder) never calls its own endpoint: it goes through `enqueue`, and `drain()` posts the queue to `/api/sync`. `offline/overlay.ts` is the only place the front end does rollup maths, and only for rows the server has not counted; it must stay in step with `CycleRollup.Line`.
- A write that needs the server to decide something (onboarding, category add and remove, start date, balances, profile) calls its endpoint directly, is disabled offline, and says "needs a connection" on screen.
- Whether a write landed in a past cycle is the server's call (`requiresClosingBalanceReview`); never work it out from dates. "Today" is `todayIn(me.timeZone)`, never the device's date. Dates are `YYYY-MM-DD` strings and are never passed to `new Date(string)`.
- A CSS grid whose child truncates needs `grid-template-columns: minmax(0, 1fr)`, or one long name makes the page scroll sideways. A hidden radio that takes the tap must fill its box with no border on the box, or the target drops under 44px.
- `GET /api/reports/cycles` is `CycleSummary[]`, the same record as one cycle. The Cycles page reads only that: the chart and the list are drawn from one answer, and `overlaySummary` maps over it so a queued transaction moves both. Do not add a slimmer report DTO.
- Chart rules live in `features/cycles/trend.ts` and are tested there, not in a component: what is plotted, the summary sentence and the axis ticks. Recharts is loaded with `React.lazy` and must stay out of the entry chunk. Colours are read from the tokens at render time (`theme/cssColour.ts`) and re-read when `data-theme` changes; a chart never holds a hex.
- No two files in a folder may differ only by case (`Keypad.tsx` and `keypad.ts`): Windows resolves them to the same file and the import breaks there but not on CI. The same trap applies across extensions: `Trend.tsx` beside `trend.ts` resolves to one file, so the chart components are `TrendChart`, `TrendSection`, `TrendFilter`.
- `tokens.test.ts` fails on a raw colour outside `tokens.css`, and on a token missing from one theme.
- `/kit` (dev server only, dropped from the production build) shows every `ui/` component in every state.
- **PWA** (`vite-plugin-pwa`, all of it in `vite.config.ts` and `src/pwa/`): the service worker precaches the app shell and caches exactly one API answer, `GET /api/me`, network-first, because `SessionGate` needs it before anything can render offline; sign-out clears it. Never add `/api/cycles/*` or `/api/reports/*` to the worker: a worker-served answer lands in Dexie with a fresh timestamp and the overlay drops queued rows as already counted. `/api`, `/auth` and `/health` are on the navigation denylist, so the worker never answers them with `index.html`. A new build is offered (`UpdatePrompt`, a sticky toast with Update), never applied unasked. `InstallHint` sits on Home until dismissed or installed; it is the only place the browser is asked about installing. The mark is `public/favicon.svg`; the PNGs beside it are rasterised from it (headless Edge), so change the SVG and regenerate them together.

### Native iOS foundation

The PWA is the app in daily use; a native SwiftUI rewrite of `src/web` follows once there is a Mac. Build web work so it ports: rules in pure `.ts` modules with no React or DOM (the component only formats and draws), values only from `tokens.css`, and iOS's own patterns (push and pop, sheets, Edit mode, grouped lists) rather than web-only inventions. `docs/ios-native-mapping.md` maps every pattern to its SwiftUI equivalent; update it when you add or change one.

## TDD loop

Failing test, minimal code, refactor. Write the test first, watch it fail for the right reason, then implement.

| Tier | Project | Notes |
|---|---|---|
| Domain unit | `tests/Budget.Domain.Tests` | xUnit + FluentAssertions. Cycle maths, rollups, carry-forward. Always first. |
| Application unit | `tests/Budget.Application.Tests` | xUnit + NSubstitute + in-memory fakes. Use cases, validation, demo caps. |
| Infrastructure integration | `tests/Budget.Infrastructure.Tests` | Testcontainers, `mcr.microsoft.com/mssql/server:2022-latest`. Repositories, query filters, migrations apply from empty. |
| API integration | `tests/Budget.Api.Tests` | `WebApplicationFactory` + Testcontainers. Auth, cookies, **tenant isolation (user A cannot touch user B via any endpoint)**, rate limits, problem-details shape. |
| Web unit | `src/web` | Vitest + React Testing Library + MSW + `fake-indexeddb`. An undeclared request fails the test. jsdom has no `showModal` or `matchMedia` (stand-ins in `src/test/setup.ts`), so focus trap, Escape and focus return on sheets and dialogs are not covered here. jsdom lays out no SVG either, so a chart is checked for its name, its table and its cards, never its pixels. Workers are capped at four: one jsdom per core plus Recharts runs the heap out of memory, and files that die that way are reported as passing. |
| E2E | `tests/e2e` | Playwright, iPhone 15 profile (WebKit), local on demand against `docker compose`, as the one shared demo user: one worker, no retries, and the spec files are numbered because each may build on what the one before left; onboarding is last because it starts by emptying the demo (`reset-demo --empty`) and puts the fixture back after. One spec per story in `docs/user-stories.md`; `support.ts` derives every number from `fixtures/demo-seed.json`. Service-worker specs (`*.sw.spec.ts`) run in Chromium, the only browser whose worker Playwright can see. The suite needs `RATE_LIMIT_PERMIT` raised (the config sets it when it starts the stack). |

Any red test fails the PR. Coverage on Domain and Application must stay at or above 90%.

## Commands

Run from the repo root unless stated.

```
# Build (CI uses warnings as errors)
dotnet restore
dotnet build -warnaserror

# Test (Docker must be running; Testcontainers starts SQL Server)
dotnet test
dotnet test tests/Budget.Domain.Tests        # fast inner loop, no Docker; fails under 90% line coverage (coverlet.msbuild, set in the csproj)

# Migrations (dotnet-ef is pinned in dotnet-tools.json; needs no database)
dotnet tool restore
dotnet ef migrations add <Name> --project src/Budget.Infrastructure

# Web (in src/web)
npm ci
npm run lint                                  # oxlint; warnings fail
npm run test
npm run build                                 # tsc -b, then vite build
npm run dev                                   # Vite; proxies /api and /auth to http://localhost:8080 (API_TARGET=... to point elsewhere). /kit shows the UI kit

# Local stack
docker compose up -d --build                  # sql, then migrate (runs once), then api + the built SPA on http://localhost:8080; needs .env (see .env.example)
docker compose down

# Jobs (same image; migrate also seeds the demo from tests/e2e/fixtures/demo-seed.json when it is empty)
docker compose run --rm --entrypoint "dotnet jobs/Budget.Jobs.dll reset-demo" migrate
docker compose run --rm --entrypoint "dotnet jobs/Budget.Jobs.dll reset-demo --empty" migrate   # the demo as a first sign-in finds it (onboarding specs)
docker compose run --rm --entrypoint "dotnet jobs/Budget.Jobs.dll rollover" migrate

# E2E (in tests/e2e; setup and reasoning in docs/playwright_setup.md)
npm ci && npx playwright install webkit chromium   # once per machine
npm test                                           # starts docker compose if :8080 does not answer, resets the demo, runs one worker
npm run test:ui                                    # the same tests in Playwright's UI mode (re-running there does not reset the demo)

# Infra (Azure; needs az login. Secrets come from env vars named in infra/parameters/prod.bicepparam; runbook in docs/plans/m9-infra.md)
az bicep build -f infra/main.bicep --stdout > $null                                                    # compile and lint, no Azure
az deployment group what-if -g bgt-prod-rg -f infra/main.bicep -p infra/parameters/prod.bicepparam    # the review step, always first
az deployment group create  -g bgt-prod-rg -f infra/main.bicep -p infra/parameters/prod.bicepparam
```

Planned convenience targets (`make`/`just` or npm scripts; not yet created, check before assuming they exist): `up`, `test`, `migrate`, `rollover`, `reset-demo`. `test:e2e` is `npm test` in `tests/e2e`. No scheduler runs locally; rollover happens through the request-time fallback.

### Deploy and the edge (`infra/`, `.github/workflows/deploy.yml`, `src/Budget.Api/Hosting/Edge.cs`; reasoning in `docs/plans/m9-infra.md`)

- `infra/main.bicep` composes one module per resource area; names are `bgt-<env>-<resource>`, tags `project`/`env`/`owner`. `prod.bicepparam` is committed; secrets and the alert email are `readEnvironmentVariable(...)`. `what-if` before every `create`. A role assignment's name is `guid(scope, principal, role)` so a redeploy finds it rather than duplicating it.
- `deploy.yml` on push to `main`: `ci.yml` (called, so main is tested once) → one image to GHCR (`:sha` and `:latest`; the package is public, so no pull secret) → the `migrate` job on that image, polled to completion → the app and the two scheduled jobs moved to the tag. It is skipped until the `AZURE_*` repository variables exist. Rollback is `az containerapp update --image` with the previous tag.
- The custom domain is two parameters (`customDomain`, then `customDomainCertificateId` after `az containerapp hostname bind`) and `restrictIngressToCloudflare` closes the origin once the domain is proxied. Cloudflare's ranges live in `main.bicep`.
- `Edge` runs right after the exception handler: `X-Forwarded-Proto` makes the request https (Secure cookies, antiforgery, the OpenID Connect `redirect_uri`, HSTS all depend on it); the client address is `CF-Connecting-IP`, so the rate limiter is per phone behind Cloudflare and one shared bucket without it; CSP is `default-src 'self'` with inline styles allowed. A new origin or inline script needs the CSP changed and the `HostTests` expectation with it. App Insights is on when `APPLICATIONINSIGHTS_CONNECTION_STRING` is set.

Local auth: use the demo session (`GET /auth/csrf`, then `POST /auth/demo` with the token). There is deliberately no dev-login endpoint. Google sign-in works locally on `https://localhost:5001` (and on `http://localhost:8080` in Chrome) once `Google:ClientId` and `Google:ClientSecret` are in user-secrets, or `.env` for compose (one-time setup: `docs/google_sign_in_setup.md`); without both, `/auth/login` is `404` and the app is demo-only. Providers are a list (`OidcSignIn.All` in `src/Budget.Api/Auth/`): Apple is a second entry, not a rework.

## Decisions not to re-litigate

These are settled (see design doc section 16). Do not propose alternatives or refactor toward them unless asked.

1. **Monolith**, not a decoupled SPA. Same-origin cookie auth, one deployable.
2. **Azure Container Apps** over App Service. Migrations run as a Container Apps Job.
3. **BFF cookie auth**: server does OIDC, cookie is `HttpOnly`/`Secure`/`SameSite=Strict`. Tokens never reach the browser. No SPA token handling, no localStorage tokens.
4. **Sign in with Google** (Apple to follow), each provider connected directly with the ASP.NET OpenID Connect handler, not ASP.NET Identity, Entra External ID or any identity directory. Open sign-up: the first sign-in creates the account. No passwords, no email sign-up. (Revised 15 Nov 2026 from Entra single-tenant plus an `oid` allowlist; Microsoft sign-in is removed.)
5. **Provisioned Azure SQL Basic**, not serverless.
6. **Narrow repositories**, no generic `IRepository<T>`, no `IQueryable` leakage.
7. **React** (not Vue).
8. **Playwright runs locally** by default; CI run is optional `workflow_dispatch`.
9. **GHCR** over ACR.
10. **Stored fixed 30-day cycles**, not date-derived monthly cycles. No `CycleStartDay`, no `"yyyy-MM"` keys, no user-set end dates.
11. **`CycleId` on transactions**, not cycle-by-date lookup.
12. **Per-cycle category snapshot** (`CycleCategory`), not global category attributes.
13. **Rollover by an hourly Container Apps Job plus a request-time fallback**, both calling `RolloverCycles`. Not an in-process timer, Azure Functions, a GitHub Actions schedule or SQL jobs. Hourly and idempotent, so no daylight-saving logic.
14. **Demo user is a normal `User` row** (`IsDemo = true`) through every real code path, with abuse caps in Application and a nightly reset job. Do not special-case it around tenant isolation.

Also fixed: offline-first PWA (Dexie + `POST /api/sync`, replays idempotent via `ClientId`); Data Protection key ring in Blob Storage with managed identity (no connection strings); secrets never in the repo; pipeline auth via OIDC federated credential; infra as Bicep with `what-if` as the review step.

## Conventions

- Match surrounding code style; keep comments sparse and explain why, not what.
- Namespaces are `Budget.*` (working name; do not rename unprompted).
- Group files into folders; do not leave types loose in a project root. A new file goes in the folder it belongs to, and a new aggregate gets its own folder.
  - `Budget.Domain`: one folder per aggregate (`Cycles/`, `Categories/`, `Transactions/`, `Users/`). Only types shared by every aggregate (`Money`, `DomainException`) stay in the root.
  - `Budget.Application`: one folder per feature (`Users/`, `Cycles/`, `Categories/`, `Transactions/`), each holding that feature's use-case class, DTOs, validators and repository interface, plus `Errors/` for the exceptions the Api maps to status codes. Only `IUnitOfWork` and `DependencyInjection` stay in the root.
  - `Budget.Infrastructure`: by role (`Persistence/` for the `DbContext` and its factory, `Repositories/`, `Migrations/`).
  - Folders are for navigation only: the namespace stays the project's (`Budget.Domain`, `Budget.Infrastructure`), so moving a file never touches a `using`. `Migrations` keeps EF's generated namespace.
- Azure naming `bgt-<env>-<resource>`; tags `project=budget`, `env=prod`, `owner=ricky`.
- Health: `/health` is liveness and must not touch the DB; `/health/ready` pings the DB and is for dashboards only.
- New behaviour needs a test in the lowest tier that can express it.

## Review workflow

Full loop in `docs/review/README.md`; the reviewer's rules and risk tiers are in `REVIEW.md`.

- Work from a task that states goal, scope, acceptance criteria and risk tier
  (`docs/review/task-template.md`). If it is unclear, stop and ask rather than guess.
- Tasks live in the Notion "Budget app tasks" database: `/create-task` logs one, and
  `/implement-task BGT-<n>` (`.claude/skills/implement-task/`) reads it, plans, asks, builds it
  and opens a **draft** PR, moving Status to In Progress and then Review. It does not run
  `/pr-review`: Ricky marks the PR ready first.
- After opening the draft, run `/smoke-test <PR number>` (`.claude/skills/smoke-test/`): a fresh
  agent checks the task's acceptance criteria on the running app and publishes screenshots, a
  recording and a report to the PR. The review gate needs smoke evidence for the head commit, so
  a push afterwards needs a new run (or the `smoke` workflow, which reruns the published spec).
- One task, one small PR (aim for under about 400 changed lines). Split larger work.
- Open every PR with `/open-pr` (`.claude/skills/open-pr/`), draft or ready: it fills in the PR
  template, opens against `main` and assigns Ricky, so PRs look the same whoever opens them. On a
  ready PR it runs `/pr-review` straight after, unless passed `--no-review`.
- Before opening a PR, run the build, tests and lint for what you touched, and give that output
  to `/open-pr` for the template's Evidence section. No evidence, no review.
- Once a PR is ready for review (not a draft) and `/open-pr` has not already reviewed it (a draft
  Ricky marked ready, or one opened with `--no-review`), run `/pr-review <PR number>`
  (`.claude/skills/pr-review/`) before asking Ricky to review. It never runs on a draft. It posts
  findings and a `risk:*` label; fix the Important ones first.
- Never change an assertion to match new output without saying why in the PR.
- `REVIEW.md` changes go in their own PR, merged before the PR that relies on them.
- A PR that fixes something review missed gets the `review-miss` label and a row in
  `docs/review/misses.md`.

## Agent operation notes

Measured on this repo (Windows, a confined sandbox). They are written down because each failure
below arrives looking like a broken command rather than a permission wall.

- **Scope every search.** The glob and grep tools deliberately include ignored files, and
  `node_modules` is 27,355 of the 28,930 files under the repo root. Search `src/`, `tests/`,
  `docs/` or `design-system/` by path; a root-wide grep spends its budget in dependencies.
- **`dotnet build` needs its caches and IPC inside the repo.** Point `DOTNET_CLI_HOME` at
  `.cache/dotnet`, and pass `-nodeReuse:false -p:UseSharedCompilation=false -m:1` together with
  `DOTNET_CLI_DO_NOT_USE_MSBUILD_SERVER=1`. Without those the sandbox denies MSBuild's named
  pipes and the run ends in `Build FAILED` with 0 errors and no message.
- **Some commands need approval rather than a clever flag:** `dotnet test` (the VSTest host opens
  a handle on its parent process), `vitest` (Vite shells out for `realpathSync`, so `spawn`
  returns EPERM), and `docker`/`docker compose` (the Docker Desktop pipe). `npm run lint` and
  `npm run build` do run confined.
- **No worktrees inside the repo.** A tool worktree under `.claude/` is a whole second copy
  including `node_modules`; duplicate trees make a search return stale code that reads current.

## Working style

General habits — capping output, reading narrowly, bounding deliberation, delegating exploration — live in
the user-global `$DSH_HOME/AGENTS.md`, so they are not repeated here. What is specific to this repo is
above: scope a search because `node_modules` is 27,355 of 28,930 files, and expect `dotnet test`, `vitest`
and `docker` to need a wider sandbox while `dotnet build` and `npm run lint` do not.
