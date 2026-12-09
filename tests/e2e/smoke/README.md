# Smoke tests

One-off Playwright specs that prove a draft PR does what its task asks (`docs/review/smoke-test-template.md`).
They are written per PR into `runs/` and published to the `evidence` branch with their screenshots
and recordings. `runs/` and `out/` are gitignored: smoke specs are never merged. A spec worth keeping
is promoted into `../specs/` in its own PR.

Run one from the repo root, with Docker running:

```
node scripts/review/run-smoke.mjs
```

That starts the compose stack, resets the demo user, runs the `smoke` Playwright project in the
`smoke` container (Playwright and ffmpeg) and converts each recording to `run.gif` and `run.mp4`.
Results land in `tests/e2e/smoke/out/`.

A spec looks like this:

```ts
import { expect, test } from '@playwright/test'
import { snap } from '../annotate'

test('BGT-3: create a goal with a target date', async ({ page }) => {
  await page.goto('/goals')
  const add = page.getByRole('button', { name: 'Add goal' })
  await snap(page, 1, 'Goals screen with the add button', add)
  // ...
  await expect(page.getByText('On track')).toBeVisible()
  await snap(page, 2, 'New goal shows On track', page.getByText('On track'))
})
```
