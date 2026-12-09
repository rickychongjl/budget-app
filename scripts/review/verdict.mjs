#!/usr/bin/env node
// The first pass's verdict, by fixed rules (docs/review/README.md, "Verdicts").
//   node scripts/review/verdict.mjs [--pr <n>] < input.json
// input.json: { sha, gate, tier, smoke, findings: [...], agents: {...} } as lib/verdict.mjs describes.
// With --pr, earlier first passes on the PR are read from its comments to count the round.
// Prints JSON: the decision plus `block`, the hidden record to append to the comment.
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { REPO, ghApi } from './lib/gh.mjs'
import { blockFor, decide, parseBlock } from './lib/verdict.mjs'

export function previousRounds(number, { api = ghApi, repo = REPO } = {}) {
  return api(`repos/${repo}/issues/${number}/comments?per_page=100`, { paginate: true })
    .filter(c => c.body?.includes('## AI first pass'))
    .map(c => parseBlock(c.body))
    .filter(Boolean)
}

export function verdict(input, previous = []) {
  const decision = decide({ ...input, previous })
  return { ...decision, block: blockFor(decision, input) }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({ options: { pr: { type: 'string' } } })
  const input = JSON.parse(readFileSync(0, 'utf8'))
  const previous = values.pr ? previousRounds(values.pr) : []
  console.log(JSON.stringify(verdict(input, previous), null, 2))
}
