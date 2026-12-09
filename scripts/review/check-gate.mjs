#!/usr/bin/env node
// The cheap checks before any AI review: draft, CI and smoke evidence for the head commit, task, evidence, size.
//   node scripts/review/check-gate.mjs --pr <n> [--json]
// Exits 1 when a check fails. Needs gh signed in. See docs/review/README.md.
import { parseArgs } from 'node:util'
import { evaluate } from './lib/gate.mjs'
import { REPO, ghApi } from './lib/gh.mjs'

export function checkGate(number, { api = ghApi, repo = REPO } = {}) {
  const pr = api(`repos/${repo}/pulls/${number}`)
  const sha = pr.head.sha
  const checkRuns = api(`repos/${repo}/commits/${sha}/check-runs?per_page=100`).check_runs
  const status = api(`repos/${repo}/commits/${sha}/status`)
  const files = api(`repos/${repo}/pulls/${number}/files?per_page=100`, { paginate: true })
  const comments = api(`repos/${repo}/issues/${number}/comments?per_page=100`, { paginate: true })
  return evaluate({ pr, checkRuns, status, files, comments })
}

const icon = { pass: 'pass', warn: 'warn', fail: 'FAIL' }

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({ options: { pr: { type: 'string' }, json: { type: 'boolean' } } })
  if (!values.pr) {
    console.error('Usage: node scripts/review/check-gate.mjs --pr <n> [--json]')
    process.exit(2)
  }
  const result = checkGate(values.pr)
  if (values.json) console.log(JSON.stringify(result, null, 2))
  else {
    console.log(`Gate for PR #${result.pr} at ${result.sha.slice(0, 7)}: ${result.pass ? 'pass' : 'FAIL'}`)
    for (const c of result.checks) console.log(`- ${icon[c.status]} ${c.name}: ${c.reason}`)
  }
  process.exit(result.pass ? 0 : 1)
}
