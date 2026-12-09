# Review instructions

Rules for the AI first pass on every pull request (the `/pr-review` skill in `.claude/skills/`). Project context and the full rule set are in
`AGENTS.md`; this file says what a review should flag, how hard, and how to set the risk tier.
The review reads this file from `main`, never from the pull request, so a PR cannot loosen its own
review. Change it in its own PR and merge that first.

## Risk tier

Set exactly one tier from the paths the diff touches. If a change could fit two, use the higher.

Some changes are `risk:high` wherever they live: a diff that adds `IgnoreQueryFilters` or raw SQL
(`FromSql*`, `ExecuteSql*`, `SqlQuery*`), or that changes how `UserId` is filtered, stamped or
checked. A repository or use case outside `Persistence/` can still leak another user's data.

These rules are kept in `docs/review/risk-rules.json`, and `node scripts/review/risk-tier.mjs`
applies them to a branch, reading the file from `main`. The script gives the minimum tier; a review
may raise it, never lower it. The table below is the readable summary: change both together.

| Tier | Paths and kinds of change | Human review |
|---|---|---|
| `risk:high` | `src/Budget.Api/Auth/`, `src/Budget.Api/RateLimiting/`, `src/Budget.Api/Hosting/`, `src/Budget.Api/Program.cs`; `src/Budget.Infrastructure/Persistence/` (DbContext, query filters, tenant stamping); `src/Budget.Infrastructure/Migrations/`; `src/Budget.Domain/` money and cycle rules (`Money.cs`, `Cycles/`, `Transactions/`); `RolloverCycles`, `Sync`, billing and subscriptions in `src/Budget.Application/`; `src/Budget.Jobs/`; `src/web/src/api/client.ts`, `src/web/src/offline/`, `src/web/src/pwa/`, `vite.config.ts`; `.github/`, `infra/`, any `Dockerfile`, `docker-compose.yml`; `REVIEW.md`, `AGENTS.md`, `.claude/skills/` | Ricky reads every line, plus a security pass (`/security-review`) |
| `risk:medium` | Other endpoints, use cases, repositories and web features; new dependencies | Ricky checks intent against the task and reads the tests |
| `risk:low` | Copy, styling that only uses existing tokens, docs, tests only, dev-only tooling | CI green, AI review, a quick glance |

Ask the question from `docs/review/README.md`: who outside this PR would notice if this were
wrong? If the answer is a user's data, money, another device's offline queue or production, use
`risk:high`.

## What Important means here

Reserve Important for findings that would break behaviour, leak or corrupt data, or block a
rollback. In this repo that includes, at minimum:

- **Tenant isolation:** a query, endpoint or job that can read or write another user's rows;
  `IgnoreQueryFilters` anywhere outside `reset-demo` and the seed; a new table without `UserId`;
  an update that can change `UserId`.
- **Migrations** that are not backward compatible with the previous app version (a drop, rename
  or non-null column without a default in the same release as the code that stops using it).
- **Money and cycles:** amounts that are not `decimal(18,2)`; a sign used for direction instead of
  the category `Type`; `DateTime.Now` or `DateTime.UtcNow` instead of `TimeProvider`; a cycle
  `EndDate` that is not `StartDate + 29`; a past cycle's categories, budgets, start date or opening
  balance becoming writable; a transaction's `CycleId` recomputed from `OccurredOn`.
- **Rollover logic** duplicated outside `RolloverCycles`.
- **Dependency direction:** a reference that points outward (Application to EF Core or
  Infrastructure, Domain to anything).
- **Repositories** that expose `IQueryable` or a generic `IRepository<T>`.
- **Offline sync:** a write that must work offline calling its endpoint instead of `enqueue`;
  `ClientId` idempotency broken; rollup maths in the web app outside `offline/overlay.ts`, or
  `overlay.ts` drifting from `CycleRollup.Line`; `/api/cycles/*` or `/api/reports/*` added to the
  service worker cache.
- **Auth and secrets:** tokens in `localStorage`, `fetch` outside `api/client.ts`, a secret or
  connection string committed, a CSRF check removed.
- **Tests weakened to pass:** an assertion changed to match new output without a stated reason,
  a test deleted or skipped, coverage on Domain or Application dropping under 90%.

Treat any clear break of a rule in `AGENTS.md` as Important.

## Always check

- **Read test changes first.** Say whether each changed assertion follows from the task or just
  matches the new code.
- New behaviour has a test in the lowest tier that can express it (`AGENTS.md`, TDD loop).
- A new or changed endpoint has an API integration test, including that user A cannot touch user B.
- UI changes use semantic tokens only, keep 44px touch targets and work in light and dark.
- Web rules live in pure `.ts` modules with no React or DOM, so they port to the native iOS app.
  A new UI pattern is added to `docs/ios-native-mapping.md`.
- The PR description states the task, the risk tier and the evidence (commands run and their
  result). If evidence is missing, say so first.
- The PR does one thing. Over about 400 changed lines (lockfiles, migration designer files and
  snapshots excluded), say whether it could have been split.

## Security checklist

The security pass (`.claude/agents/security-review.md`) answers every row for each PR it reviews:
"checked, no issue", "finding" with `file:line` and how it is exploited, or "not applicable" and
why. It runs on every `risk:high` PR, and on `risk:medium` when the diff touches an endpoint,
request input or something the web app renders. A finding is Important and makes the PR `risk:high`.

| Category | What it means here | Already guarded by |
|---|---|---|
| Access control and IDOR | Reaching another user's rows by changing an ID in a URL or body | Tenant query filter and write guard, `TenantIsolationTests`, `ArchitectureTests` |
| Mass assignment | A client setting fields it should not, such as `UserId`, `IsDemo` or a cycle's dates | Request records, `EnforceTenant` |
| Injection | Raw SQL, or input built into a query, a header or a file path | EF parameters, the `risk:high` content triggers |
| XSS | User text (category, goal and transaction names, notes) rendered as HTML | React escaping; any `dangerouslySetInnerHTML` or raw HTML |
| CSRF | A state-changing request that works from another site with the user's cookie | `Auth/Csrf.cs`, `CsrfTests` |
| Auth and session | Sign-in, cookie flags, the demo session, sign-out | `Auth/`, `GoogleSignInTests`, `DemoSessionTests` |
| Abuse | A new write without rate limits or demo caps | `RateLimiting/`, `DemoCaps` |
| Data exposure | Data in error responses, logs, exports or the PWA cache | Problem details, `ExportTests`, the service worker cache list |
| Dependencies | A new or upgraded package with known vulnerabilities | Dependabot |

Every new or changed `/api` route needs a real cross-user attack in `TenantIsolationTests`, not
only an entry in its list of routes that take no IDs.

## Evidence before claims

A finding about behaviour needs a `file:line` citation in the source, not an inference from a
name. If you cannot confirm a finding from the code, leave it out or mark it as a question.

## Cap the nits

Report at most five Nits per review. Style, naming and refactoring suggestions are Nit at most.

## Do not report

- Anything CI already enforces: build warnings, `oxlint`, type errors, CodeQL alerts, failing tests.
- `src/Budget.Infrastructure/Migrations/*.Designer.cs` and `*ModelSnapshot.cs` (generated).
- `package-lock.json` and other lockfiles.
- Rasterised PNG icons under `src/web/public/` (generated from `favicon.svg`).
