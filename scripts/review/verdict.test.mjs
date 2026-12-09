import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { blockFor, decide, parseBlock, renderBlock } from './lib/verdict.mjs'
import { previousRounds } from './verdict.mjs'

const pass = { pass: true, checks: [] }
const code = (title, path = 'src/a.cs', severity = 'important') => ({ source: 'code', severity, path, line: 1, title })
const sec = (title, path = 'src/a.cs') => ({ source: 'security', path, line: 1, title })

test('clean reviews: the tier decides how much human review', () => {
  assert.equal(decide({ gate: pass, tier: 'high', smoke: 'pass' }).verdict, 'full')
  assert.equal(decide({ gate: pass, tier: 'medium', smoke: 'pass' }).verdict, 'light')
  assert.equal(decide({ gate: pass, tier: 'low', smoke: 'pass' }).verdict, 'glance')
})

test('nits alone do not stop a PR', () => {
  const d = decide({ gate: pass, tier: 'low', smoke: 'pass', findings: [code('naming', 'a.ts', 'nit')] })
  assert.equal(d.verdict, 'glance')
  assert.equal(d.counts.nits, 1)
})

test('a failed gate is not ready, with the failed checks as reasons', () => {
  const gate = { pass: false, checks: [{ name: 'ci', status: 'fail', reason: 'CI failed: build.' }, { name: 'size', status: 'warn', reason: 'big' }] }
  const d = decide({ gate, tier: 'low', smoke: 'pass' })
  assert.equal(d.verdict, 'not-ready')
  assert.deepEqual(d.reasons.filter(r => r.startsWith('Gate')), ['Gate: ci: CI failed: build.'])
})

test('a failed smoke test is not ready', () => {
  assert.equal(decide({ gate: pass, tier: 'low', smoke: 'fail' }).verdict, 'not-ready')
})

test('an Important finding is not ready', () => {
  const d = decide({ gate: pass, tier: 'medium', smoke: 'pass', findings: [code('wrong cycle maths')] })
  assert.equal(d.verdict, 'not-ready')
  assert.equal(d.counts.important, 1)
})

test('a security finding is Important and raises the tier to high', () => {
  const d = decide({ gate: pass, tier: 'medium', smoke: 'pass', findings: [sec('IDOR on goals')] })
  assert.equal(d.verdict, 'not-ready')
  assert.equal(d.tier, 'high')
  assert.ok(d.reasons.some(r => /raised the tier to high/.test(r)))
})

test('no smoke result yet does not block, but is said', () => {
  const d = decide({ gate: pass, tier: 'medium' })
  assert.equal(d.verdict, 'light')
  assert.ok(d.reasons.includes('No smoke test result yet.'))
})

test('rounds count up from earlier first passes', () => {
  assert.equal(decide({ tier: 'low', previous: [{}, {}] }).round, 3)
})

test('the same finding Important in two earlier rounds goes to Ricky on the third', () => {
  const earlier = { findings: [{ path: 'src/a.cs', title: 'Wrong cycle maths' }] }
  const again = code('wrong cycle maths ')
  assert.equal(decide({ gate: pass, tier: 'medium', findings: [again], previous: [earlier] }).verdict, 'not-ready')
  const d = decide({ gate: pass, tier: 'medium', findings: [again], previous: [earlier, earlier] })
  assert.equal(d.verdict, 'ricky-decides')
  assert.equal(d.repeated.length, 1)
})

test('a different finding in round three is just not ready', () => {
  const earlier = { findings: [{ path: 'src/a.cs', title: 'Wrong cycle maths' }] }
  assert.equal(decide({ gate: pass, tier: 'medium', findings: [code('new thing')], previous: [earlier, earlier] }).verdict, 'not-ready')
})

test('the hidden block round-trips through a comment', () => {
  const d = decide({ gate: pass, tier: 'medium', smoke: 'pass', findings: [code('x'), code('y', 'b.ts', 'nit')] })
  const block = blockFor(d, { sha: 'abc', smoke: 'pass', gate: pass, agents: { code: 'claude-opus-5-5 high' }, findings: [code('x'), code('y', 'b.ts', 'nit')] })
  const parsed = parseBlock(`## AI first pass: Not ready\n\nbody\n\n${block}`)
  assert.equal(parsed.verdict, 'not-ready')
  assert.equal(parsed.round, 1)
  assert.deepEqual(parsed.findings, [{ path: 'src/a.cs', title: 'x' }])
  assert.equal(parsed.agents.code, 'claude-opus-5-5 high')
  assert.equal(parseBlock('no block here'), null)
  assert.match(renderBlock({ a: 1 }), /^<!-- review-data \{"v":1,"a":1\} -->$/)
})

test('previous rounds come only from first-pass comments with a block', () => {
  const api = () => [
    { body: `## AI first pass: Not ready\n${renderBlock({ round: 1 })}` },
    { body: 'A human comment' },
    { body: '## AI first pass: risk:low (old format, no block)' },
    { body: `## AI first pass: Light human review\n${renderBlock({ round: 2 })}` },
  ]
  assert.deepEqual(previousRounds(5, { api, repo: 'o/r' }).map(b => b.round), [1, 2])
})

test('the CLI reads JSON on stdin and prints the decision and block', () => {
  const out = execFileSync('node', [fileURLToPath(new URL('./verdict.mjs', import.meta.url))], {
    input: JSON.stringify({ sha: 'abc', gate: pass, tier: 'low', smoke: 'pass', findings: [] }),
    encoding: 'utf8',
  })
  const result = JSON.parse(out)
  assert.equal(result.verdict, 'glance')
  assert.match(result.block, /^<!-- review-data /)
})
