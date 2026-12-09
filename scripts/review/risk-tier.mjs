#!/usr/bin/env node
// The minimum risk tier for a branch, from docs/review/risk-rules.json on the base branch.
//   node scripts/review/risk-tier.mjs [--base origin/main] [--head HEAD] [--json]
// Reviews may raise the tier this prints, never lower it. See REVIEW.md, "Risk tier".
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { changedFiles, showFile } from './lib/git.mjs'
import { tierFor } from './lib/risk.mjs'

export const RULES_PATH = 'docs/review/risk-rules.json'

// Rules come from the base so a PR cannot loosen its own tier. Only when the base has no rules file yet (the PR
// that adds it) is the PR's own copy used, and the result says so.
export function loadRules(base, cwd) {
  const fromBase = showFile(base, RULES_PATH, cwd)
  if (fromBase !== null) return { rules: JSON.parse(fromBase), source: `${base}:${RULES_PATH}` }
  return {
    rules: JSON.parse(readFileSync(new URL(`../../${RULES_PATH}`, import.meta.url), 'utf8')),
    source: `working tree (${base} has no ${RULES_PATH} yet)`,
  }
}

export function riskTier({ base = 'origin/main', head = 'HEAD', cwd = process.cwd() } = {}) {
  const { rules, source } = loadRules(base, cwd)
  const files = changedFiles(base, head, cwd)
  return { ...tierFor(files, rules), base, head, rulesFrom: source, filesChanged: files.length }
}

function print(result) {
  const lines = [`risk:${result.tier}`, `Rules from ${result.rulesFrom}; ${result.filesChanged} files changed.`]
  const shown = result.reasons.filter(r => r.tier === result.tier)
  for (const r of shown.slice(0, 20)) lines.push(`- ${r.path}: ${r.reason}${r.line ? ` (\`${r.line}\`)` : ''}`)
  if (shown.length > 20) lines.push(`- and ${shown.length - 20} more`)
  console.log(lines.join('\n'))
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({
    options: { base: { type: 'string', default: 'origin/main' }, head: { type: 'string', default: 'HEAD' }, json: { type: 'boolean' } },
  })
  const result = riskTier(values)
  if (values.json) console.log(JSON.stringify(result, null, 2))
  else print(result)
}
