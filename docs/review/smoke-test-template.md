# Smoke test template

The smoke test proves a draft PR does what its task asks, on the running app, before review
starts. The `smoke-test` agent fills this in from the task's acceptance criteria, never from the
author's plan, and publishes it with the screenshots and recordings. Copy everything below the line.

Scope by risk tier:

| Tier | What to check |
|---|---|
| `risk:low` | The changed behaviour, with one screenshot |
| `risk:medium` | Every acceptance criterion |
| `risk:high` | Every criterion, the edge cases that apply (past cycle, offline, empty state, dark mode, small screen) and a second-user check for tenant data |

Use the demo user's seeded data only, so no screenshot holds real data. A step that can't be
checked goes under "Not tested, and why"; a failed step is reported, never fixed by the smoke test.

---

## Smoke test: BGT-<n>

Commit: `<head sha>` · Tier: `risk:<tier>` · Stack: docker compose, demo seed · Browser: <iPhone 15 (WebKit)>
Agent: <model, effort> · Run: <date and time>

| # | Acceptance criterion | Steps | Expected | Result | Evidence |
|---|---|---|---|---|---|
| 1 | <from the task> | <what was done> | <what should happen> | Pass / Fail | `step-1.png` |

### Edge cases (medium and high)

| # | Case | Expected | Result | Evidence |
|---|---|---|---|---|

### Second user can't see it (high, tenant data)

<How a second user was checked, and the result.>

### Not tested, and why

- <step>: <reason>

### Recording

`run.gif` (inline) · `run.mp4` (full quality) · `smoke.spec.ts` (rerun with `node scripts/review/run-smoke.mjs`)
