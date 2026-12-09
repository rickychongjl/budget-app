import { sections } from './gh.mjs'
import { matches } from './glob.mjs'
import { smokeCheck } from './smoke.mjs'

export const MAX_LINES = 400

// Files whose size says nothing about how hard a change is to review (REVIEW.md, "Always check").
const NOT_COUNTED = ['**/package-lock.json', '**/*.lock', 'src/Budget.Infrastructure/Migrations/*.Designer.cs', '**/*ModelSnapshot.cs']

const OK_CONCLUSIONS = new Set(['success', 'neutral', 'skipped'])

const check = (name, status, reason) => ({ name, status, reason })

export function draftCheck(pr) {
  return pr.draft
    ? check('draft', 'fail', 'The PR is a draft. Mark it ready for review first.')
    : check('draft', 'pass', 'Ready for review.')
}

// checkRuns: the check-runs list for the head SHA. status: the combined commit status (older status API).
export function ciCheck(checkRuns, status) {
  const running = checkRuns.filter(r => r.status !== 'completed').map(r => r.name)
  const failed = checkRuns.filter(r => r.status === 'completed' && !OK_CONCLUSIONS.has(r.conclusion)).map(r => `${r.name} (${r.conclusion})`)
  const legacy = status?.total_count > 0 ? status.state : null

  if (failed.length || legacy === 'failure' || legacy === 'error') {
    return check('ci', 'fail', `CI failed: ${[...failed, ...(legacy === 'failure' || legacy === 'error' ? [`commit status ${legacy}`] : [])].join(', ')}.`)
  }
  if (running.length || legacy === 'pending') {
    return check('ci', 'fail', `Wait for CI: ${running.length ? running.join(', ') : 'commit status pending'} still running.`)
  }
  if (checkRuns.length === 0 && !legacy) return check('ci', 'fail', 'No CI checks on the head commit yet.')
  return check('ci', 'pass', `${checkRuns.length} checks passed.`)
}

export function taskCheck(body) {
  const task = sections(body).Task ?? ''
  if (/BGT-\d+|app\.notion\.com|notion\.so/.test(task)) return check('task', 'pass', 'Task linked.')
  if (/no task/i.test(task)) return check('task', 'pass', 'No task, with a reason.')
  return check('task', 'fail', 'The Task section has no task link and no "No task:" reason.')
}

export function evidenceCheck(body) {
  const evidence = sections(body).Evidence ?? ''
  const ticked = (evidence.match(/^\s*- \[x\]/gim) ?? []).length
  if (ticked > 0) return check('evidence', 'pass', `${ticked} evidence item${ticked === 1 ? '' : 's'} ticked.`)
  if (/not run|not applicable/i.test(evidence)) return check('evidence', 'warn', 'Nothing ticked; reasons given for what was not run.')
  return check('evidence', 'fail', 'No evidence: nothing ticked and no reason given. No evidence, no review.')
}

export function sizeCheck(files) {
  const counted = files.filter(f => !NOT_COUNTED.some(g => matches(g, f.filename)))
  const lines = counted.reduce((n, f) => n + f.additions + f.deletions, 0)
  return lines > MAX_LINES
    ? check('size', 'warn', `${lines} changed lines (over ${MAX_LINES}, not counting lockfiles and generated files). Could it be split?`)
    : check('size', 'pass', `${lines} changed lines.`)
}

// comments: the PR's issue comments, where the smoke test's record lives (scripts/review/publish-evidence.mjs).
export function evaluate({ pr, checkRuns, status, files, comments = [] }) {
  const checks = [draftCheck(pr), ciCheck(checkRuns, status), smokeCheck(comments, pr.head.sha), taskCheck(pr.body),
    evidenceCheck(pr.body), sizeCheck(files)]
  return { pass: !checks.some(c => c.status === 'fail'), pr: pr.number, sha: pr.head.sha, checks }
}
