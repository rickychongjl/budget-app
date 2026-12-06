# Eval cases

Known-bad changes the AI reviewer must catch, plus a few clean ones it must not flag. Rerun them
when `REVIEW.md`, the review prompt or the model changes, and log the score in `../metrics.csv`.

One folder per case, named `NNN-short-name/`:

- `change.diff`: the bad diff, made against a commit on `main` (named in `expected.md`).
- `expected.md`: the base commit, the finding a reviewer should make (file, line, what is wrong),
  or `clean` for a case that should get no Important finding.

Add a case whenever a row in `../misses.md` was a judgement miss. Use made-up data only.
