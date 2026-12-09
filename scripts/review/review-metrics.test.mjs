import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { renderMark } from './lib/smoke.mjs'
import { renderBlock } from './lib/verdict.mjs'
import { COLUMNS, collect, existingNumbers, rowFor, summary, toCsv } from './review-metrics.mjs'

const pass = (round, over = {}) => ({
  body: `## AI first pass: x\n${renderBlock({ round, tier: 'medium', verdict: 'not-ready', important: 1, security: 0, agents: { code: 'claude-opus-5-5 high' }, ...over })}`,
})
const pr = (number, merged_at, labels = []) => ({ number, merged_at, title: `PR ${number}, with "quotes"`, labels })

test('a reviewed PR: last round decides tier and verdict; findings add up across rounds', () => {
  const row = rowFor(pr(9, '2026-12-08T03:00:00Z'), [
    pass(1),
    { body: 'human comment' },
    { body: renderMark({ sha: 'a', result: 'pass', checked: 3, failed: 0, notTested: 0 }) },
    pass(2, { verdict: 'light', important: 0, security: 0 }),
  ])
  assert.deepEqual(
    { ...row, title: undefined },
    { pr: 9, merged_on: '2026-12-08', tier: 'medium', verdict: 'light', rounds: 2, smoke: 'pass', important_found: 1, security_found: 0, agents: 'code claude-opus-5-5 high', title: undefined },
  )
})

test('a PR with no first pass is still recorded, with its risk label', () => {
  const row = rowFor(pr(3, '2026-12-02T00:00:00Z', [{ name: 'risk:low' }]), [])
  assert.equal(row.verdict, 'no first pass')
  assert.equal(row.tier, 'low')
  assert.equal(row.smoke, 'none')
})

test('CSV cells with commas or quotes are quoted', () => {
  const csv = toCsv([rowFor(pr(3, '2026-12-02T00:00:00Z'), [])])
  assert.ok(csv.endsWith('"PR 3, with ""quotes"""'))
  assert.equal(COLUMNS.length, csv.split(',').length - 1, 'one extra comma inside the quoted title')
})

test('collect adds new merged PRs since the date and skips ones already in the file', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'metrics-')), 'pr-reviews.csv')
  writeFileSync(file, `${COLUMNS.join(',')}\n5,2026-12-03,low,glance,1,pass,0,0,,old\n`)
  const api = path => {
    if (path.startsWith('repos/o/r/pulls?')) {
      return [pr(5, '2026-12-03T00:00:00Z'), pr(6, '2026-12-05T00:00:00Z'), pr(4, '2026-11-20T00:00:00Z'), { number: 7, merged_at: null }]
    }
    if (path === 'repos/o/r/issues/6/comments?per_page=100') return [pass(1, { verdict: 'full', tier: 'high', important: 0 })]
    throw new Error(path)
  }
  const rows = collect({ since: '2026-12-01', file, api, repo: 'o/r' })
  assert.deepEqual(rows.map(r => r.pr), [6])
  assert.deepEqual([...existingNumbers(readFileSync(file, 'utf8'))], [5, 6])
  assert.match(summary(rows), /1 PRs added\.\nVerdicts: full 1\./)
})
