## Task

<!-- Link the Notion task with its ID, BGT-n (or say "no task" and why). One task, one PR. -->

## What changed and why

<!-- A sentence or two. What a reviewer should look at first. -->

## Risk tier

<!-- Pick one from REVIEW.md. If it could be two, pick the higher. The AI first pass also labels it. -->

- [ ] Low: copy, styling with existing tokens, docs, tests only
- [ ] Medium: an ordinary feature, endpoint or use case
- [ ] High: auth, tenant data, migrations, money or cycle rules, rollover, offline sync, PWA cache, CI, infra

## Evidence

<!-- No evidence, no review. Paste the commands you ran and the end of their output. -->

- [ ] `dotnet build -warnaserror`
- [ ] `dotnet test` (or the tiers that apply: ...)
- [ ] `npm run lint && npm run test && npm run build` in `src/web`
- [ ] Checked by hand: <!-- flow, screen, light and dark, offline -->

```
<output>
```

## Tests changed

<!-- Any assertion changed or test removed, and why. "None" is a fine answer. -->

## Review miss?

- [ ] This fixes something a review should have caught: add the `review-miss` label and a row in `docs/review/misses.md`
