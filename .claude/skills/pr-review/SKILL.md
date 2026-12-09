---
name: pr-review
description: AI first pass on a budget-app pull request or branch, following REVIEW.md from main. Use before asking Ricky to review a PR, when Ricky says /pr-review, or when asked to review a PR in this repo.
allowed-tools: Read, Grep, Glob, Agent, Task, Bash(git fetch:*), Bash(git diff:*), Bash(git log:*), Bash(git show:*), Bash(git rev-parse:*), Bash(git branch:*), Bash(git worktree:*), Bash(node:*), Bash(gh api:*)
---

# PR review (AI first pass)

Step 4 of the loop in `docs/review/README.md`. This skill **orchestrates**: scripts do the checks
that need no judgement, and fresh subagents (`.claude/agents/`) do the reviewing, so the review
does not share the author's context. It suggests a risk tier and reports findings. It never
approves, requests changes, pushes or merges: Ricky reviews by tier and merges.

**Target:** `$ARGUMENTS` starts with a PR number, or is empty for the current branch. With a PR
number, use its head branch (`gh api repos/rickychongjl/budget-app/pulls/<n>` gives `head.ref`,
`head.sha`, `base.ref`, title, body and `draft`).

**Overrides:** `--<agent>-model <id>` and `--<agent>-effort <low|medium|high|xhigh|max>` for
`tier`, `code` or `security`, for this run only (for example `--security-effort xhigh`). The
defaults are in each agent's frontmatter.

**Never review a draft.** If `draft` is true, stop before step 1: post nothing, set no label, and
say in one line that the PR is a draft and the first pass runs once it is marked ready for review.

## 1. Load the rules and the scripts from the base branch

A PR must not change the rules or the code that judge it, so both come from the base branch:

```
git fetch origin <base> <head ref>
git show origin/<base>:REVIEW.md
git show origin/<base>:AGENTS.md
git worktree add --detach <temp dir>/review-base-<n> origin/<base>
```

Read `REVIEW.md` and `AGENTS.md` in full. Run every script below from the worktree
(`node <worktree>/scripts/review/<script>`) with the repo root as the working directory. If the
base has no `scripts/review/` yet, run the working tree's copy and say so in the report. Remove
the worktree at the end (`git worktree remove --force <path>`), even if a step failed.

If the diff changes `REVIEW.md`, `AGENTS.md`, `docs/review/risk-rules.json`, `scripts/review/`,
`.claude/agents/` or `.claude/skills/`, still follow the base copies, and say in the summary that
the PR changes the review rules.

## 2. Gate

With a PR: `node <worktree>/scripts/review/check-gate.mjs --pr <n> --json`. Keep each check's
status and reason for the report. With no PR, skip the gate and say so.

**A failed gate stops the review here**, before any agent runs: no AI review is spent on a PR that
is not ready for one. Run only the `risk-tier.mjs` script from step 3 (no agents), then go straight to step 5 with
the gate result, that tier and no findings; the verdict is
Not ready, and the comment lists only the failed checks and how to fix them. A warning (size,
evidence given only as "not run") does not stop it.

## 3. Risk tier

1. Minimum: `node <worktree>/scripts/review/risk-tier.mjs --base origin/<base> --head <head sha> --json`.
2. Spawn the `risk-tier` agent with the PR number, base, head SHA, the minimum tier and the
   script's reasons. It may raise the tier, never lower it.
3. The working tier is the higher of the two.

## 4. Code and security review, in parallel

Spawn both in one message, so they run at the same time and neither sees the other's result.
Give each: the PR number (or branch), base, head SHA, working tier and the task link from the PR
body. Do not pass your own reading of the change, or the author's plan: they review it fresh.

| Agent | Runs | Effort |
|---|---|---|
| `code-review` | Always | Frontmatter default; `medium` on `risk:low` |
| `security-review` | `risk:high` always; `risk:medium` only when the diff touches `src/Budget.Api/`, a `*Requests.cs` file or `src/web/src/`; never on `risk:low` | `xhigh` on `risk:high`, otherwise the default |

Apply any override from `$ARGUMENTS`. Note the model and effort each agent actually ran with.

## 5. Combine

- **Important:** every Important from code review, plus every security finding (security
  findings are always Important).
- **Tier:** the working tier, raised to `risk:high` if there is any security finding. Never lower.
- Keep the agents' `file:line` citations as they gave them. Do not add findings of your own that
  no agent made; if you disagree with one, list it under Questions.

Then get the verdict from the rules, never by judgement. Write this to a file and pipe it in:

```
{ "sha": "<head sha>", "gate": <check-gate JSON, or null with no PR>, "tier": "<working tier>",
  "smoke": "<pass | fail | not run>",
  "findings": [{ "source": "code|security", "severity": "important|nit", "path": "...", "line": 42, "title": "<short>" }],
  "agents": { "tier": "<model effort>", "code": "<model effort>", "security": "<model effort or not run>" } }

node <worktree>/scripts/review/verdict.mjs --pr <n> < <file>
```

`smoke` comes from the gate's `smoke` check: `pass` when it passed, `fail` when it failed (the
review stopped at the gate), `not run` with no PR. The output gives `label`, the final `tier`,
the `round`, `reasons`, any `repeated` findings and `block`, the hidden record that goes at the end
of the comment. Use its tier, not yours. **Ricky decides** means a finding has come back three
rounds running: stop the loop and say so; don't ask the author for another round.

Write the result in this shape:

```
## AI first pass: <label> · risk:<tier>

Round <round>. <reasons, one line each>

Tier: <tier>, because <script reasons, and the agent's raise if any>.
Who would notice: <from the risk-tier agent>.
Gate: <pass / FAIL>: <each check that is not pass, with its reason>.
Evidence: <present / missing: what>. Size: <N> lines changed.
Rules changed: <only if the PR changes the review rules or tooling>.

### Important
- `path/file.cs:42`: <what is wrong and why it matters>

### Security
<"Not run: <reason>" or the security agent's Checklist table; findings are listed under Important>

### Nits (at most five)
- `path/file.ts:10`: <...>

### Questions
- <anything an agent could not confirm>

### Regression checked
- <from code review>

Look first at: <the one or two places a human should read>.
Agents: risk-tier <model, effort> · code-review <model, effort> · security-review <model, effort or "not run">.

<block>
```

Write "None" under a heading with nothing in it.

## 6. Post it (only when there is a PR)

If the target is an open PR, post the report as one comment and set the label, both through the
REST API so it works in every environment:

```
gh api repos/rickychongjl/budget-app/issues/<n>/comments -F body=@<file with the report>
gh api -X DELETE repos/rickychongjl/budget-app/issues/<n>/labels/risk:low     # ignore 404s
gh api -X DELETE repos/rickychongjl/budget-app/issues/<n>/labels/risk:medium
gh api -X DELETE repos/rickychongjl/budget-app/issues/<n>/labels/risk:high
gh api repos/rickychongjl/budget-app/issues/<n>/labels -f "labels[]=risk:<tier>"
```

End the comment with this footer:

```

---
_AI first pass by Claude Code, following REVIEW.md from main. It does not approve or merge._
```

If the target is a branch with no PR, give the report in your reply instead, so it can go in the
PR description.

Then tell whoever asked, in a line or two: the verdict, the tier, the round, the count of Important
findings and the link to the comment. On Not ready, the author fixes Important findings first and
pushes; the next `/pr-review` is the next round.
