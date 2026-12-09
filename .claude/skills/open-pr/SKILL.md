---
name: open-pr
description: Open a budget-app pull request against main the same way every time, as a draft or ready for review, with the PR template filled in and Ricky assigned, then run /pr-review on a ready PR unless told to skip it. Use when Ricky says /open-pr, when another skill such as /implement-task opens a PR, or when any session is about to open a PR in this repo.
---

# Open a pull request

Opens one pull request on `rickychongjl/budget-app` against `main` and returns its link. Every
skill or session that opens a PR in this repo goes through here, so the title, the template, the
tier and the evidence are the same each time. `/implement-task` step 7 calls it with draft set.

It opens the PR and, for a ready PR, runs the `/pr-review` first pass straight after, unless the
caller passes `--no-review`. It never marks a draft ready for review, never requests a review and
never merges. Waiting for CI and updating the Notion task are the caller's job.

## Inputs

`$ARGUMENTS`, or what the calling skill passes:

| Input | Default | Notes |
|---|---|---|
| Branch | the current branch | The head branch. Never `main`. |
| Title | none, required | From a task: `BGT-<n>: <task name>`. Otherwise a short sentence. |
| Draft | `false` (ready for review) | `/implement-task` always passes `true`. |
| Task | none | The Notion link and Task ID (`BGT-<n>`). With none, the body says "no task" and why; ask Ricky for the reason if nobody gave one. |
| What changed and why | from the commits | The goal, and anything changed from the task's plan. |
| Risk tier | from the diff | Set from the paths in `REVIEW.md` on `main`; if it could be two, the higher. |
| Evidence | none | The commands run and the end of their output, plus anything checked by hand or not run. |
| Notes | none | Answers Ricky gave, follow-ups offered, anything else the reviewer should know. |
| Review | on | Runs `/pr-review` after opening a ready PR (step 4). `--no-review` (or "no review") skips it. A draft is never reviewed, whatever this says. |

A missing title is the only reason to stop and ask before step 1. Everything else is worked out
from the branch or stated as missing in the body.

## 1. Check, and stop if one fails

Report every failure at once, in one short message that says what is wrong and how to fix it.

1. **GitHub is reachable:** `gh api repos/rickychongjl/budget-app` answers.
2. **The branch is pushed and ahead of `main`:** `git fetch origin main <branch>`. If the local
   branch has commits the remote lacks (`git status -sb` shows it ahead), push with
   `git push -u origin <branch>`; if the two have diverged, stop and say so, and never force-push.
   Then `git rev-list --count origin/main..origin/<branch>` must be more than 0.
3. **No open PR already uses the branch:**
   `gh api "repos/rickychongjl/budget-app/pulls?state=open&head=rickychongjl:<branch>"`. If one
   exists, do not open a second: return its link and number, say it already existed, and stop.

## 2. Fill in the template

Read `.github/pull_request_template.md` from `main` (`git show origin/main:.github/pull_request_template.md`)
and fill every heading in it, keeping the headings and their order. Replace each `<!-- ... -->`
hint with the answer; do not leave hints in the body.

- **Task:** the Notion link and the Task ID, or "No task:" and the reason.
- **What changed and why:** a sentence or two, and what a reviewer should look at first.
- **Risk tier:** tick exactly one box. Run `node scripts/review/risk-tier.mjs --base origin/main --head origin/<branch>`
  (it applies `docs/review/risk-rules.json` from `main`); if the caller's tier is lower than the
  script's, tick the higher one and say why in a line under the boxes, quoting the script's reasons.
- **Evidence:** tick a box only when its command ran and passed, and paste that command with the
  end of its output in the code block. A command that did not run, or could not run here (Docker,
  a sandbox refusal), stays unticked with a line saying "not run" and why. Never paste output you
  did not see.
- **Tests changed:** each changed assertion or removed test and why, or "None".
- **Review miss?:** tick only when the change fixes something a review should have caught.

Add the caller's notes under a `## Notes` heading at the end. Keep any lines the session's own
instructions require at the top or bottom of a PR body (attribution, a session link).

## 3. Open it

Write the title and the body to files outside the repo (so quotes in either cannot break the
command), then:

```
gh api repos/rickychongjl/budget-app/pulls \
  -F title=@<title file> -f head='<branch>' -f base=main \
  -F body=@<body file> -F draft=<true|false>
```

Write the title file without a trailing newline (`printf '%s' "$title"`).

Keep `number` and `html_url` from the answer.

Then assign Ricky in a separate call:

```
gh api repos/rickychongjl/budget-app/issues/<number>/assignees -X POST -f 'assignees[]=rickychongjl'
```

Do not request a review: GitHub refuses a review request to the PR's own author, and Ricky
authors these PRs. If assigning fails, say so in the report and carry on.

## 4. Run the first pass

- **Ready PR, review on:** run `/pr-review <number>` (`.claude/skills/pr-review/`) and follow it
  in full: it posts its findings as a PR comment and sets the `risk:*` label. The caller then
  fixes what it finds, Important ones first, as `AGENTS.md` says. If a permission check refuses to
  run it, ask Ricky once and say in the report that it has not run.
- **Ready PR, `--no-review`:** skip it, and say in the report that the first pass has not run, so
  whoever asks Ricky to review runs `/pr-review <number>` first, as `AGENTS.md` says.
- **Draft:** skip it; `/pr-review` refuses drafts. The first pass runs once Ricky marks it ready.

## 5. Report

Return to the caller, or reply to Ricky, in a few lines: the PR link and number, whether it is a
draft, the tier ticked, which evidence boxes are ticked and which were not run, and the first
pass's result (tier, count of Important findings, comment link) or why it did not run.
