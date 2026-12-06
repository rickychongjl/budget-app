# Task template

What a task must state before an agent starts. `/implement-task` writes it as its plan from the
Notion task, and asks about any part the task leaves open. Enough detail that two people would build
roughly the same thing, without prescribing the code. Low-risk tasks can be a line per heading;
high-risk ones need more.

**Goal:** the problem and who it is for, in a sentence or two.

**Scope:** what is in, what is out, and which parts it touches (API, Domain, web screen, sync, infra).

**Acceptance criteria:**
- testable conditions, including edge cases (past cycle, offline, empty state, dark mode)
- what must not change

**Business rules:** the ones that apply (cycle, money, tenant, offline rules in `AGENTS.md`), or a
link to the section of `docs/solution-design.md`.

**Risk tier:** low, medium or high, from the paths it will touch (`REVIEW.md`).

**How to verify:** tests to add and in which tier, flows to check by hand, demo data to use.

**Size:** one reviewable PR (aim for under about 400 changed lines). If not, split it into tasks.

**Open questions:** answered, or marked as blockers.

An agent that finds the task unclear stops and asks instead of guessing. A miss caused by an
unclear task goes in `misses.md` like any other, and the fix is a better template.
