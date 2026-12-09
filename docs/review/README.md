# Code review workflow

How changes get reviewed in this repo, adapted from Ricky's
[Code review for AI-assisted development](https://claude.ai/artifact/DW1jK66vCBSK31tKgsMiXJ).
Human review time is spent by risk, the AI reviewer gets the repo's rules, and every miss becomes
a check. Ricky merges every change and owns it; AI review never merges.

## The loop

1. **Define the task** in Notion with `/create-task`. `/implement-task BGT-<n>` then writes the plan
   `task-template.md` asks for (goal, scope, acceptance criteria, risk tier) before any code.
2. **Write and verify:** build, tests and lint pass locally (commands in `AGENTS.md`).
3. **Open a small PR with evidence:** the PR template asks for the task link, tier and test output.
4. **CI and the AI first pass:** CI must be green. `/implement-task` opens PRs as drafts; once a
   PR is marked ready for review, the agent that wrote the change (or Ricky) runs
   `/pr-review <PR number>` (never on a draft), which follows `REVIEW.md` from `main`, posts its findings as a PR
   comment and sets a `risk:*` label (see "AI first pass" below).
5. **Ricky reviews by tier** (`REVIEW.md`): a glance for low, intent and tests for medium, every
   line plus `/security-review` for high. Then Ricky merges.
6. **Capture misses:** a revert, a bug found later or a repeated comment gets the `review-miss`
   label and a row in `misses.md`.
7. **Weekly (about 15 minutes):** run the commands below, group what they find, and confirm it.
8. **Add checks:** turn each miss into the strongest check that would have caught it.

## AI first pass

The reviewer is the repo skill `.claude/skills/pr-review/SKILL.md`, run from a Claude Code session
with `/pr-review <PR number>` (or with no number for the current branch). It orchestrates:

| Step | Runs as | Default |
|---|---|---|
| Gate: draft, CI, smoke evidence, task, evidence, size | `scripts/review/check-gate.mjs` | Script |
| Minimum tier from `docs/review/risk-rules.json` | `scripts/review/risk-tier.mjs` | Script |
| Raise the tier where the paths don't show the risk | `.claude/agents/risk-tier.md` | Opus 5.5, high |
| Code review: rules, architecture, regression | `.claude/agents/code-review.md` | Opus 5.5, high (medium on low tier) |
| Security review: the checklist in `REVIEW.md` | `.claude/agents/security-review.md` | Opus 5.5, high (xhigh on high tier) |
| Verdict from the results | `scripts/review/verdict.mjs` | Rules |

Each agent starts fresh, without the author's context. Override one run with
`--<tier|code|security>-model` and `--<tier|code|security>-effort`. The rules, `REVIEW.md`,
`AGENTS.md` and the scripts all come from the base branch, so a PR cannot change what it is
reviewed by. It needs no secret and costs nothing in CI, but it runs only when someone asks: `AGENTS.md`
tells agents to run it before handing a PR to Ricky.

If reviews start getting skipped, move to a GitHub Action on every PR (needs a
`CLAUDE_CODE_OAUTH_TOKEN` secret) or the managed Claude Code Review (Team or Enterprise plan).
Both read the same `REVIEW.md`.

### Smoke test evidence

Before a PR is marked ready, `/smoke-test <n>` runs its smoke test on the draft: a fresh agent
(`.claude/agents/smoke-test.md`, Opus 5.5 high) writes a spec from the task's acceptance criteria
(`tests/e2e/smoke/README.md`), runs it, fills in the template and publishes it with
`scripts/review/publish-evidence.mjs`: the report, screenshots,
recording and spec go to the orphan `evidence` branch at `pr-<n>/<sha>/`, and one "Smoke test"
comment on the PR shows them, updated on every run. The gate fails when there is no smoke evidence
for the head commit, or the run failed, so a push after the smoke test needs a new run.

- Rerun the published spec for a new commit: the `smoke` workflow (Actions, run manually with the
  PR number). A failing rerun marks every check failed until someone looks.
- Tidy up now and then: `node scripts/review/publish-evidence.mjs --prune` removes folders for
  closed PRs. Old comments keep working: their links are pinned to the commit that published them.

### Verdicts

The verdict is worked out by rules, so the same results always give the same answer. None of them
is "approved": Ricky still merges.

| Verdict | When |
|---|---|
| Not ready | The gate failed (the review stops there), the smoke test failed, or there is an Important finding |
| Ricky decides | A finding has been Important three rounds running: the loop stops and Ricky looks |
| Full human review | `risk:high`, no findings. Every line |
| Light human review | `risk:medium`, no findings. Intent and tests |
| Glance and merge | `risk:low`, no findings, CI green |

A security finding is always Important and raises the tier to high. Each first-pass comment ends
with a hidden `review-data` record (tier, verdict, round, counts, agents) that the next round and
the metrics read.

## Turning a miss into a check

| Why it was missed | Fix |
|---|---|
| Behaviour was wrong | Unit or integration test in the lowest tier that can express it |
| A pattern that must never happen | Analyzer, architecture test or CI script |
| Needs judgement | A line in `REVIEW.md` (its own PR, merged first) |
| The AI did not know how the app works | A rule in `AGENTS.md`, or a module skill under `.claude/skills/` |
| Requirement never written down | `task-template.md`, `docs/solution-design.md` or `docs/user-stories.md` |

Add an eval case under `eval-cases/` for judgement misses.

## Weekly commands

From the repo root, with `gh` signed in. Change the date each week.

```
git fetch origin
git log origin/main --since="7 days ago" -i --grep="revert" --format="%h %ad %s%n%b" --date=short
gh api "repos/rickychongjl/budget-app/pulls/comments?since=2026-11-29T00:00:00Z&per_page=100" --jq '.[] | {user: .user.login, path, body, url: .html_url}'
gh api "repos/rickychongjl/budget-app/issues?labels=review-miss&state=all&since=2026-11-29T00:00:00Z" --jq '.[] | {number, title, url: .html_url}'
```

The log misses quiet undos and fix-forwards, and the comments call returns inline comments only.

Then record what review decided for each PR merged since the last run (date of the oldest PR to
include; PRs already in the file are skipped):

```
node scripts/review/review-metrics.mjs --since 2026-11-29
```

It appends to `pr-reviews.csv`: tier, verdict, rounds, smoke result, Important and security
findings across rounds, and the agents' models and effort, read from the hidden records in each
PR's comments. Commit the file with the week's `misses.md` and `metrics.csv` changes. Compare
rounds and findings before and after changing a reviewer's model or effort.
Ask an agent to group comments that share a problem across two or more PRs, then confirm them.
Add a row to `metrics.csv` each week.

## Measuring it

`metrics.csv` holds one row a week. The first row is the baseline taken before this workflow
(PRs merged 2026-11-08 to 2026-12-06): 20 merged PRs, median 8 minutes from open to merge, median
647 changed lines, 1 PR with any review, no reverts. Compare after a two-week trial. Read speed and
quality together, and read four-week trends, since one person's weekly numbers are noisy.

## Files

| File | Holds |
|---|---|
| `/REVIEW.md` | Judgement rules and risk tiers for the AI reviewer, read from `main` |
| `/.claude/skills/create-task/`, `/.claude/skills/implement-task/` | Log a task in Notion; take one through to a draft PR |
| `/.claude/skills/open-pr/` | Open a PR against `main` with the template filled in, as a draft or ready; runs the first pass on a ready PR unless `--no-review` |
| `/.claude/skills/pr-review/` | The AI first pass |
| `/AGENTS.md` | How the app works and is verified |
| `/.github/CODEOWNERS` | High-risk paths |
| `/.github/pull_request_template.md` | The evidence every PR shows |
| `task-template.md` | What a task states before an agent starts |
| `misses.md` | Date, source, miss, cause, check |
| `eval-cases/` | Bad diffs and the finding expected |
| `metrics.csv` | Weekly numbers and the baseline |
| `pr-reviews.csv` | One row per merged PR: tier, verdict, rounds, smoke, findings, agents |

## Not set up yet

- Module skills (hub and spoke under `.claude/skills/`): add them when misses show the reviewer
  lacks context, starting with the areas that churn most (offline sync and cycles).
- A weekly GitHub Action that appends to `metrics.csv`, and an eval runner.
