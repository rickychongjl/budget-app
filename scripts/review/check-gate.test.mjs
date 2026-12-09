import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkGate } from './check-gate.mjs'
import { ciCheck, evaluate, evidenceCheck, sizeCheck, taskCheck } from './lib/gate.mjs'
import { sections, withoutComments } from './lib/gh.mjs'
import { renderMark } from './lib/smoke.mjs'

const body = ({ task = '[BGT-4: Risk rules](https://app.notion.com/p/abc)', evidence = '- [x] `dotnet test`' } = {}) => `## Task

<!-- Link the Notion task -->
${task}

## What changed and why

Something.

## Evidence

<!-- No evidence, no review. -->
${evidence}

## Tests changed

None.
`

const run = (name, status = 'completed', conclusion = 'success') => ({ name, status, conclusion })
const noStatus = { state: 'pending', total_count: 0 }
const pr = (over = {}) => ({ number: 7, draft: false, head: { sha: 'abc1234def' }, body: body(), ...over })
const smoked = [{ body: `## Smoke test: pass\n${renderMark({ sha: 'abc1234def', result: 'pass', checked: 3, failed: 0, notTested: 0 })}` }]

test('sections are split by heading, with hints removed', () => {
  const s = sections(body())
  assert.equal(s.Task, '[BGT-4: Risk rules](https://app.notion.com/p/abc)')
  assert.equal(s['Tests changed'], 'None.')
})

test('comments are cut out by position, nested or unclosed ones included', () => {
  assert.equal(withoutComments('a<!-- x -->b'), 'ab')
  assert.equal(withoutComments('a<!--<!-- x -->-->b'), 'a-->b')
  assert.equal(withoutComments('a<!-- never closed'), 'a')
  assert.equal(withoutComments('plain'), 'plain')
})

test('a ready PR with green CI, a task, evidence and a small diff passes', () => {
  const result = evaluate({ pr: pr(), checkRuns: [run('build'), run('web')], status: noStatus, files: [{ filename: 'a.cs', additions: 10, deletions: 2 }], comments: smoked })
  assert.equal(result.pass, true)
  assert.deepEqual(result.checks.map(c => c.status), ['pass', 'pass', 'pass', 'pass', 'pass', 'pass'])
})

test('a draft fails', () => {
  const result = evaluate({ pr: pr({ draft: true }), checkRuns: [run('build')], status: noStatus, files: [] })
  assert.equal(result.pass, false)
  assert.equal(result.checks[0].status, 'fail')
})

test('CI: running, failed and missing all fail; skipped and neutral are fine', () => {
  assert.match(ciCheck([run('build', 'in_progress', null)], noStatus).reason, /Wait for CI: build/)
  assert.match(ciCheck([run('build', 'completed', 'failure')], noStatus).reason, /CI failed: build \(failure\)/)
  assert.equal(ciCheck([], noStatus).status, 'fail')
  assert.equal(ciCheck([run('a', 'completed', 'skipped'), run('b', 'completed', 'neutral')], noStatus).status, 'pass')
  assert.equal(ciCheck([run('build')], { state: 'failure', total_count: 1 }).status, 'fail')
})

test('task: a BGT link or a "No task:" reason passes; empty fails', () => {
  assert.equal(taskCheck(body()).status, 'pass')
  assert.equal(taskCheck(body({ task: 'No task: follow-up from a drill.' })).status, 'pass')
  assert.equal(taskCheck(body({ task: '' })).status, 'fail')
})

test('evidence: ticked passes, reasons only warns, nothing fails', () => {
  assert.equal(evidenceCheck(body()).status, 'pass')
  assert.equal(evidenceCheck(body({ evidence: '- [ ] `dotnet test`: not run, no SDK' })).status, 'warn')
  assert.equal(evidenceCheck(body({ evidence: '- [ ] `dotnet test`' })).status, 'fail')
})

test('size warns over 400 lines, not counting lockfiles and generated migration files', () => {
  const big = [{ filename: 'src/web/package-lock.json', additions: 5000, deletions: 0 },
    { filename: 'src/Budget.Infrastructure/Migrations/20261201_Goals.Designer.cs', additions: 900, deletions: 0 },
    { filename: 'src/Budget.Infrastructure/Migrations/BudgetDbContextModelSnapshot.cs', additions: 300, deletions: 0 }]
  assert.equal(sizeCheck([...big, { filename: 'a.cs', additions: 100, deletions: 0 }]).status, 'pass')
  assert.equal(sizeCheck([{ filename: 'a.cs', additions: 300, deletions: 150 }]).status, 'warn')
})

test('checkGate asks GitHub for the head commit of the PR', () => {
  const calls = []
  const api = path => {
    calls.push(path)
    if (path.endsWith('/pulls/7')) return pr()
    if (path.includes('/check-runs')) return { check_runs: [run('build')] }
    if (path.endsWith('/status')) return noStatus
    if (path.includes('/files')) return []
    if (path.includes('/comments')) return smoked
    throw new Error(path)
  }
  const result = checkGate(7, { api, repo: 'o/r' })
  assert.equal(result.pass, true)
  assert.ok(calls.includes('repos/o/r/commits/abc1234def/check-runs?per_page=100'))
})
