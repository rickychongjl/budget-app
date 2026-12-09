#!/usr/bin/env node
// Publishes a smoke run to the orphan `evidence` branch and posts or updates the PR's one "Smoke test" comment.
//   node scripts/review/publish-evidence.mjs --pr <n> [--sha <head sha>] [--dir tests/e2e/smoke/out] [--specs tests/e2e/smoke/runs]
//   node scripts/review/publish-evidence.mjs --prune        removes folders for closed PRs
// The run folder needs smoke.md (the filled docs/review/smoke-test-template.md); screenshots, GIFs, MP4s and the
// specs go with it to pr-<n>/<sha>/. Nothing on the evidence branch is ever merged into main.
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { REPO, ghApi } from './lib/gh.mjs'
import { parseMark, readReport, renderComment } from './lib/smoke.mjs'

const BRANCH = 'evidence'
const README = `# Smoke test evidence

Screenshots, recordings, reports and specs from each PR's smoke test, one folder per commit:
\`pr-<n>/<sha>/\`, with \`pr-<n>/latest\` naming the newest. Written by scripts/review/publish-evidence.mjs on main.
This branch shares no history with main and is never merged.
`
const MEDIA = /^(smoke\.md|step-\d+\.png|.+\.gif|.+\.mp4)$/

function gitIn(cwd) {
  return (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

// A worktree on the evidence branch, or on a new orphan branch when it doesn't exist yet. Returns [path, cleanup].
function evidenceWorktree(cwd, remote) {
  const git = gitIn(cwd)
  try {
    git('fetch', remote, `+refs/heads/${BRANCH}:refs/remotes/${remote}/${BRANCH}`)
  } catch {
    // No evidence branch yet.
  }
  const path = mkdtempSync(join(tmpdir(), 'evidence-'))
  let local = null
  try {
    git('rev-parse', '--verify', `refs/remotes/${remote}/${BRANCH}`)
    git('worktree', 'add', '--detach', path, `${remote}/${BRANCH}`)
  } catch {
    local = `evidence-new-${process.pid}`
    git('worktree', 'add', '--detach', path)
    const wt = gitIn(path)
    wt('checkout', '--orphan', local)
    wt('rm', '-rfq', '--ignore-unmatch', '.')
  }
  const cleanup = () => {
    git('worktree', 'remove', '--force', path)
    if (local) git('branch', '-D', local)
  }
  return [path, cleanup]
}

function commitAndPush(path, remote, message) {
  const wt = gitIn(path)
  wt('add', '-A')
  const who = (() => {
    try {
      wt('config', 'user.email')
      return []
    } catch {
      return ['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com']
    }
  })()
  wt(...who, 'commit', '-q', '-m', message)
  wt('push', '-q', remote, `HEAD:refs/heads/${BRANCH}`)
  return wt('rev-parse', 'HEAD')
}

export function publish({ pr, sha, dir, specs, cwd = process.cwd(), api = ghApi, repo = REPO, remote = 'origin' }) {
  const reportPath = join(dir, 'smoke.md')
  if (!existsSync(reportPath)) throw new Error(`${reportPath} is missing: fill in docs/review/smoke-test-template.md first.`)
  const report = readFileSync(reportPath, 'utf8')
  const summary = readReport(report)

  const fromDir = readdirSync(dir).filter(f => MEDIA.test(f)).map(f => [join(dir, f), f])
  const fromSpecs = specs && existsSync(specs) ? readdirSync(specs).filter(f => f.endsWith('.spec.ts')).map(f => [join(specs, f), f]) : []
  const files = [...fromDir, ...fromSpecs]

  const [path, cleanup] = evidenceWorktree(cwd, remote)
  let commit
  try {
    const folder = join(path, `pr-${pr}`, sha)
    mkdirSync(folder, { recursive: true })
    if (!existsSync(join(path, 'README.md'))) writeFileSync(join(path, 'README.md'), README)
    for (const [from, name] of files) copyFileSync(from, join(folder, name))
    writeFileSync(join(path, `pr-${pr}`, 'latest'), `${sha}\n`)
    commit = commitAndPush(path, remote, `Smoke evidence for PR #${pr} at ${sha.slice(0, 7)}`)
  } finally {
    cleanup()
  }

  const at = `${repo}/${commit}/pr-${pr}/${sha}`
  const body = renderComment({
    report,
    summary,
    sha,
    files: files.map(([, name]) => name),
    rawBase: `https://raw.githubusercontent.com/${at}`,
    blobBase: `https://github.com/${repo}/blob/${commit}/pr-${pr}/${sha}`,
    treeUrl: `https://github.com/${repo}/tree/${commit}/pr-${pr}/${sha}`,
  })
  const bodyFile = join(mkdtempSync(join(tmpdir(), 'smoke-comment-')), 'body.md')
  writeFileSync(bodyFile, body)

  const existing = api(`repos/${repo}/issues/${pr}/comments?per_page=100`, { paginate: true }).find(c => parseMark(c.body))
  const comment = existing
    ? api(`repos/${repo}/issues/comments/${existing.id}`, { method: 'PATCH', files: { body: bodyFile } })
    : api(`repos/${repo}/issues/${pr}/comments`, { method: 'POST', files: { body: bodyFile } })
  return { ...summary, sha, commit, files: files.map(([, n]) => n), comment: comment?.html_url, updated: !!existing }
}

// Removes the folders of PRs that are closed (merged or not). Old comments keep working: their links are pinned to
// the commit that published them.
export function prune({ cwd = process.cwd(), api = ghApi, repo = REPO, remote = 'origin' } = {}) {
  const [path, cleanup] = evidenceWorktree(cwd, remote)
  try {
    const closed = readdirSync(path)
      .map(d => d.match(/^pr-(\d+)$/)?.[1])
      .filter(Boolean)
      .filter(n => api(`repos/${repo}/pulls/${n}`).state === 'closed')
    if (!closed.length) return { removed: [] }
    gitIn(path)('rm', '-rq', ...closed.map(n => `pr-${n}`))
    const commit = commitAndPush(path, remote, `Prune smoke evidence for closed PRs: ${closed.map(n => `#${n}`).join(', ')}`)
    return { removed: closed.map(Number), commit }
  } finally {
    cleanup()
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({
    options: {
      pr: { type: 'string' },
      sha: { type: 'string' },
      dir: { type: 'string', default: 'tests/e2e/smoke/out' },
      specs: { type: 'string', default: 'tests/e2e/smoke/runs' },
      prune: { type: 'boolean' },
    },
  })
  if (values.prune) {
    console.log(JSON.stringify(prune(), null, 2))
  } else if (!values.pr) {
    console.error('Usage: node scripts/review/publish-evidence.mjs --pr <n> [--sha <sha>] [--dir <run folder>] [--specs <spec folder>] | --prune')
    process.exit(2)
  } else {
    const sha = values.sha ?? ghApi(`repos/${REPO}/pulls/${values.pr}`).head.sha
    console.log(JSON.stringify(publish({ pr: values.pr, sha, dir: values.dir, specs: values.specs }), null, 2))
  }
}
