#!/usr/bin/env node
// One row per merged PR in docs/review/pr-reviews.csv: what the first pass decided, how many rounds it took and
// what the smoke test found, read from the hidden records in the PR's comments.
//   node scripts/review/review-metrics.mjs [--since 2026-12-01] [--file docs/review/pr-reviews.csv]
// PRs already in the file are skipped, so it can run every week. Prints a short summary.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { REPO, ghApi } from './lib/gh.mjs'
import { parseMark } from './lib/smoke.mjs'
import { parseBlock } from './lib/verdict.mjs'

export const COLUMNS = ['pr', 'merged_on', 'tier', 'verdict', 'rounds', 'smoke', 'important_found', 'security_found', 'agents', 'title']

const cell = v => {
  const s = String(v ?? '')
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// pr: a pull from the REST API (number, merged_at, title, labels). comments: its issue comments, oldest first.
export function rowFor(pr, comments) {
  const rounds = comments.filter(c => c.body?.includes('## AI first pass')).map(c => parseBlock(c.body)).filter(Boolean)
  const smoke = comments.map(c => parseMark(c.body)).filter(Boolean).at(-1)
  const last = rounds.at(-1)
  const label = (pr.labels ?? []).map(l => l.name).find(n => n.startsWith('risk:'))
  return {
    pr: pr.number,
    merged_on: pr.merged_at.slice(0, 10),
    tier: last?.tier ?? label?.slice(5) ?? '',
    verdict: last?.verdict ?? 'no first pass',
    rounds: rounds.length,
    smoke: smoke ? smoke.result : 'none',
    important_found: rounds.reduce((n, r) => n + (r.important ?? 0), 0),
    security_found: rounds.reduce((n, r) => n + (r.security ?? 0), 0),
    agents: last ? Object.entries(last.agents ?? {}).map(([k, v]) => `${k} ${v}`).join('; ') : '',
    title: pr.title,
  }
}

export const toCsv = rows => rows.map(r => COLUMNS.map(c => cell(r[c])).join(',')).join('\n')

export function existingNumbers(text) {
  return new Set(text.split('\n').slice(1).map(l => Number(l.split(',')[0])).filter(Boolean))
}

export function summary(rows) {
  if (!rows.length) return 'No new merged PRs.'
  const byVerdict = {}
  for (const r of rows) byVerdict[r.verdict] = (byVerdict[r.verdict] ?? 0) + 1
  const rounds = rows.map(r => r.rounds).sort((a, b) => a - b)
  const median = rounds[Math.floor((rounds.length - 1) / 2)]
  return [`${rows.length} PRs added.`, `Verdicts: ${Object.entries(byVerdict).map(([v, n]) => `${v} ${n}`).join(', ')}.`,
    `Median rounds: ${median}. Smoke tested: ${rows.filter(r => r.smoke !== 'none').length}.`].join('\n')
}

export function collect({ since, file, api = ghApi, repo = REPO }) {
  const text = existsSync(file) ? readFileSync(file, 'utf8') : `${COLUMNS.join(',')}\n`
  const known = existingNumbers(text)
  const merged = api(`repos/${repo}/pulls?state=closed&sort=updated&direction=desc&per_page=100`, { paginate: true })
    .filter(p => p.merged_at && p.merged_at.slice(0, 10) >= since && !known.has(p.number))
    .sort((a, b) => a.merged_at.localeCompare(b.merged_at))
  const rows = merged.map(p => rowFor(p, api(`repos/${repo}/issues/${p.number}/comments?per_page=100`, { paginate: true })))
  if (rows.length) writeFileSync(file, `${text.replace(/\n*$/, '\n')}${toCsv(rows)}\n`)
  return rows
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({
    options: { since: { type: 'string', default: '2026-12-01' }, file: { type: 'string', default: 'docs/review/pr-reviews.csv' } },
  })
  console.log(summary(collect(values)))
}
