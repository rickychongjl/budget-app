---
name: smoke-test
description: Smoke test a budget-app draft PR against its task's acceptance criteria, in a fresh agent, and publish the screenshots, recording and report to the PR. Use after /implement-task opens a draft, when Ricky says /smoke-test, or when the gate says smoke evidence is missing or stale.
---

# Smoke test a draft PR

Proves a PR does what its task asks, on the running app, before review starts. This skill gathers
the inputs and hands them to the `smoke-test` agent (`.claude/agents/smoke-test.md`), which starts
fresh: it tests the task, not the author's idea of it. The evidence is tied to the commit, so a
push afterwards needs a new run (or the `smoke` workflow, which reruns the published spec).

`$ARGUMENTS` is a PR number, with optional `--model <id>` and `--effort <level>` overrides for
this run. Marking the PR ready stays with Ricky.

## 1. Check, and stop if one fails

Report every failure at once, with how to fix it.

1. **The PR exists and is open:** `gh api repos/rickychongjl/budget-app/pulls/<n>` gives `state`,
   `draft`, `head.ref`, `head.sha` and the body.
2. **The working tree is the PR's head commit and clean:** `git rev-parse HEAD` equals `head.sha`
   and `git status --porcelain` is empty. The smoke test runs the code on disk, so anything else
   would test the wrong thing. Never stash, reset or check out over someone's changes; say what to do.
3. **Docker is running:** `docker info` answers. `.env` exists with `MSSQL_SA_PASSWORD`
   (copy `.env.example`).
4. **The Notion connector is connected,** for the task.

## 2. Gather the inputs, and only these

- **Task:** from the PR body's Task section, the Task ID (`BGT-<n>`). Fetch the task page with
  `notion-fetch` and take its **Overview** and **Expected behavior** sections, word for word. Do
  not pass the plan comment, the PR's "What changed and why" or anything from the session that
  wrote the code. A PR with "No task:" uses the PR title and that reason, and says so.
- **Tier:** `node scripts/review/risk-tier.mjs --base origin/main --head <head sha>`, or the
  higher `risk:*` label already on the PR.
- **Commit:** `head.sha`.

## 3. Run the agent

Spawn `smoke-test` with: the PR number, head SHA, tier, task ID and link, and the task text from
step 2. Apply any `--model` or `--effort` override. Note the model and effort it ran with; it
writes them in the report.

## 4. Report

In a few lines: the Smoke test comment's link, the result (checked, failed, not tested) and the
commit it covers. If anything failed, say which criterion and that it goes back to the author to
fix (the smoke test never fixes). If it passed, say the PR can be marked ready.
