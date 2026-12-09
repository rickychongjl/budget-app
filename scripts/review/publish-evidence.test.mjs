import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { parseMark, readReport, renderComment, renderMark, smokeCheck } from './lib/smoke.mjs'
import { prune, publish } from './publish-evidence.mjs'

const report = (...results) => `## Smoke test: BGT-3

| # | Acceptance criterion | Steps | Expected | Result | Evidence |
|---|---|---|---|---|---|
${results.map((r, i) => `| ${i + 1} | Criterion ${i + 1} | Do it | Works | ${r} | \`step-${i + 1}.png\` |`).join('\n')}

### Not tested, and why

- Offline: the stack has no network toggle in the container
`

test('the report: any Fail is a fail; no rows at all is a fail', () => {
  assert.deepEqual(readReport(report('Pass', 'Pass')), { result: 'pass', checked: 2, failed: 0, notTested: 1 })
  assert.equal(readReport(report('Pass', 'Fail')).result, 'fail')
  assert.equal(readReport(report()).result, 'fail')
})

test('the template placeholder in Not tested does not count', () => {
  assert.equal(readReport('| 1 | a | b | c | Pass | x |\n\n### Not tested, and why\n\n- <step>: <reason>\n').notTested, 0)
})

test('the comment shows the GIF and steps inline, in step order, and ends with the record', () => {
  const body = renderComment({
    report: report('Pass'), summary: readReport(report('Pass')), sha: 'abcdef1234',
    files: ['step-10.png', 'step-2.png', 'run.gif', 'run.mp4', 'smoke.spec.ts', 'smoke.md'],
    rawBase: 'https://raw/x', blobBase: 'https://blob/x', treeUrl: 'https://tree/x',
  })
  assert.match(body, /^## Smoke test: pass at `abcdef1`/)
  assert.match(body, /!\[run\.gif\]\(https:\/\/raw\/x\/run\.gif\)/)
  assert.ok(body.indexOf('step-2.png') < body.indexOf('step-10.png'))
  assert.match(body, /\[smoke\.spec\.ts\]\(https:\/\/blob\/x\/smoke\.spec\.ts\)/)
  assert.equal(parseMark(body).sha, 'abcdef1234')
})

test('gate: no record, a stale record or a failed run all fail', () => {
  const mark = data => ({ body: renderMark({ sha: 'new', result: 'pass', checked: 2, failed: 0, notTested: 0, ...data }) })
  assert.equal(smokeCheck([], 'new').status, 'fail')
  assert.match(smokeCheck([mark({ sha: 'oldsha1' })], 'new').reason, /not the head commit/)
  assert.equal(smokeCheck([mark({ result: 'fail', failed: 1 })], 'new').status, 'fail')
  assert.match(smokeCheck([mark({ result: 'fail', checked: 0 })], 'new').reason, /no Pass or Fail results/)
  assert.equal(smokeCheck([{ body: 'hi' }, mark({})], 'new').status, 'pass')
})

function setUp() {
  const root = mkdtempSync(join(tmpdir(), 'publish-'))
  const origin = join(root, 'origin.git')
  const work = join(root, 'work')
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin])
  execFileSync('git', ['clone', '-q', origin, work], { stdio: 'ignore' })
  const git = (...a) => execFileSync('git', a, { cwd: work, encoding: 'utf8' }).trim()
  git('config', 'user.email', 't@example.com')
  git('config', 'user.name', 't')
  writeFileSync(join(work, 'app.txt'), 'main branch file\n')
  git('add', '.')
  git('commit', '-qm', 'main')
  git('push', '-q', 'origin', 'main')
  const out = join(root, 'out')
  const specs = join(root, 'runs')
  mkdirSync(out)
  mkdirSync(specs)
  writeFileSync(join(out, 'smoke.md'), report('Pass'))
  writeFileSync(join(out, 'step-1.png'), 'png')
  writeFileSync(join(out, 'run.gif'), 'gif')
  writeFileSync(join(out, 'ignored.webm'), 'raw')
  writeFileSync(join(specs, 'goal.spec.ts'), 'test()')
  const calls = []
  let comments = []
  const api = (path, opts = {}) => {
    calls.push([path, opts.method ?? 'GET'])
    if (path.endsWith('/comments?per_page=100')) return comments
    if (opts.method === 'POST') {
      comments = [{ id: 1, body: readFileSync(opts.files.body, 'utf8') }]
      return { html_url: 'c1' }
    }
    if (opts.method === 'PATCH') return { html_url: 'c1' }
    if (/pulls\/5$/.test(path)) return { state: 'closed' }
    if (/pulls\/6$/.test(path)) return { state: 'open' }
    throw new Error(path)
  }
  return { origin, work, out, specs, api, calls, git }
}

test('publish: an orphan evidence branch, one comment, updated on the next run', () => {
  const { origin, work, out, specs, api, calls } = setUp()
  const first = publish({ pr: 5, sha: 'aaaa111', dir: out, specs, cwd: work, api, repo: 'o/r' })
  assert.equal(first.result, 'pass')
  assert.equal(first.updated, false)
  assert.deepEqual(first.files.sort(), ['goal.spec.ts', 'run.gif', 'smoke.md', 'step-1.png'])

  const tree = execFileSync('git', ['ls-tree', '-r', '--name-only', 'evidence'], { cwd: origin, encoding: 'utf8' }).split('\n').filter(Boolean)
  assert.deepEqual(tree.sort(), ['README.md', 'pr-5/aaaa111/goal.spec.ts', 'pr-5/aaaa111/run.gif', 'pr-5/aaaa111/smoke.md', 'pr-5/aaaa111/step-1.png', 'pr-5/latest'])
  assert.equal(execFileSync('git', ['rev-list', '--count', 'evidence'], { cwd: origin, encoding: 'utf8' }).trim(), '1', 'shares no history with main')

  const second = publish({ pr: 5, sha: 'bbbb222', dir: out, specs, cwd: work, api, repo: 'o/r' })
  assert.equal(second.updated, true)
  assert.ok(calls.some(([p, m]) => p === 'repos/o/r/issues/comments/1' && m === 'PATCH'))
  assert.equal(execFileSync('git', ['show', 'evidence:pr-5/latest'], { cwd: origin, encoding: 'utf8' }), 'bbbb222\n')
})

test('prune removes only closed PRs', () => {
  const { origin, work, out, specs, api } = setUp()
  publish({ pr: 5, sha: 'aaaa111', dir: out, specs, cwd: work, api, repo: 'o/r' })
  publish({ pr: 6, sha: 'cccc333', dir: out, specs, cwd: work, api, repo: 'o/r' })
  assert.deepEqual(prune({ cwd: work, api, repo: 'o/r' }).removed, [5])
  const tree = execFileSync('git', ['ls-tree', '--name-only', 'evidence'], { cwd: origin, encoding: 'utf8' }).split('\n').filter(Boolean)
  assert.deepEqual(tree.sort(), ['README.md', 'pr-6'])
})

test('publishing without a report refuses', () => {
  const { work, specs, api } = setUp()
  assert.throws(() => publish({ pr: 5, sha: 'a', dir: mkdtempSync(join(tmpdir(), 'empty-')), specs, cwd: work, api }), /smoke\.md is missing/)
})
