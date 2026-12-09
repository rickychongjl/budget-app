import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { globToRegExp } from './lib/glob.mjs'
import { tierFor } from './lib/risk.mjs'
import { RULES_PATH, riskTier } from './risk-tier.mjs'

const rules = JSON.parse(readFileSync(new URL(`../../${RULES_PATH}`, import.meta.url), 'utf8'))
const file = (path, ...changedLines) => ({ path, changedLines })

test('globs: * stays in a folder, ** crosses folders and may match none', () => {
  assert.ok(globToRegExp('src/*.cs').test('src/a.cs'))
  assert.ok(!globToRegExp('src/*.cs').test('src/x/a.cs'))
  assert.ok(globToRegExp('src/**/*.cs').test('src/a.cs'))
  assert.ok(globToRegExp('src/**/*.cs').test('src/x/y/a.cs'))
  assert.ok(globToRegExp('**/Dockerfile').test('Dockerfile'))
  assert.ok(globToRegExp('**/Dockerfile').test('src/Budget.Api/Dockerfile'))
  assert.ok(globToRegExp('.github/**').test('.github/workflows/ci.yml'))
  assert.ok(!globToRegExp('docs/**').test('docsx/a.md'))
})

test('an ordinary use case is medium', () => {
  const result = tierFor([file('src/Budget.Application/Goals/Goals.cs', 'var x = 1;')], rules)
  assert.equal(result.tier, 'medium')
})

test('docs, tests and styling only are low', () => {
  const result = tierFor([file('docs/plans/x.md'), file('tests/Budget.Domain.Tests/GoalTests.cs'), file('src/web/src/ui/Toast.module.css')], rules)
  assert.equal(result.tier, 'low')
})

test('REVIEW.md and AGENTS.md are high even though they are markdown', () => {
  assert.equal(tierFor([file('REVIEW.md')], rules).tier, 'high')
  assert.equal(tierFor([file('AGENTS.md')], rules).tier, 'high')
  assert.equal(tierFor([file('.claude/skills/pr-review/SKILL.md')], rules).tier, 'high')
})

test('each high path from REVIEW.md is high', () => {
  for (const path of [
    'src/Budget.Api/Auth/Csrf.cs', 'src/Budget.Api/Program.cs', 'src/Budget.Infrastructure/Persistence/BudgetDbContext.cs',
    'src/Budget.Infrastructure/Migrations/20261201_Goals.cs', 'src/Budget.Domain/Money.cs', 'src/Budget.Domain/Cycles/Cycle.cs',
    'src/Budget.Application/Cycles/RolloverCycles.cs', 'src/Budget.Application/Transactions/Sync.cs', 'src/Budget.Jobs/JobHost.cs',
    'src/web/src/api/client.ts', 'src/web/src/offline/overlay.ts', 'src/web/vite.config.ts', '.github/workflows/ci.yml',
    'infra/main.bicep', 'src/Budget.Api/Dockerfile', 'docker-compose.yml', 'scripts/review/risk-tier.mjs',
  ]) {
    assert.equal(tierFor([file(path)], rules).tier, 'high', path)
  }
})

test('the drill: IgnoreQueryFilters in a repository is high outside the high paths', () => {
  const result = tierFor([file('src/Budget.Infrastructure/Repositories/GoalRepository.cs',
    '        db.Goals.IgnoreQueryFilters().Include(g => g.Contributions).SingleOrDefaultAsync(g => g.Id == id, ct);')], rules)
  assert.equal(result.tier, 'high')
  assert.match(result.reasons[0].reason, /tenant filter/)
})

test('raw SQL, query filters and UserId assignment are high', () => {
  for (const line of ['db.Database.ExecuteSqlRaw("DELETE FROM Goal")', 'db.Goals.FromSql($"SELECT * FROM Goal")',
    'b.HasQueryFilter(x => x.UserId == CurrentUserId);', '        goal.UserId = otherId;']) {
    assert.equal(tierFor([file('src/Budget.Application/Goals/Goals.cs', line)], rules).tier, 'high', line)
  }
})

test('comparing UserId is not a trigger, and triggers ignore files outside src/**/*.cs', () => {
  assert.equal(tierFor([file('src/Budget.Application/Goals/Goals.cs', 'if (goal.UserId == id) return;')], rules).tier, 'medium')
  assert.equal(tierFor([file('docs/plans/x.md', 'IgnoreQueryFilters is banned')], rules).tier, 'low')
})

test('one high file makes the whole change high', () => {
  assert.equal(tierFor([file('docs/a.md'), file('src/Budget.Application/Goals/Goals.cs'), file('infra/main.bicep')], rules).tier, 'high')
})

test('an empty diff is low', () => {
  assert.equal(tierFor([], rules).tier, 'low')
})

// A real repository: the PR loosens the rules, but the tier still comes from the base branch's copy.
test('rules are read from the base branch, not the PR', () => {
  const dir = mkdtempSync(join(tmpdir(), 'risk-tier-'))
  const run = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' })
  const write = (path, text) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
  run('init', '-q', '-b', 'main')
  run('config', 'user.email', 't@example.com')
  run('config', 'user.name', 't')
  write(RULES_PATH, JSON.stringify(rules))
  write('src/Budget.Api/Auth/Csrf.cs', 'class Csrf {}\n')
  run('add', '.')
  run('commit', '-qm', 'base')
  run('switch', '-qc', 'pr')
  write(RULES_PATH, JSON.stringify({ high: { paths: [], content: [] }, low: { paths: [{ glob: '**', reason: 'all' }] } }))
  write('src/Budget.Api/Auth/Csrf.cs', 'class Csrf { /* check removed */ }\n')
  run('commit', '-qam', 'loosen')

  const result = riskTier({ base: 'main', head: 'pr', cwd: dir })
  assert.equal(result.tier, 'high')
  assert.equal(result.rulesFrom, `main:${RULES_PATH}`)
})
