import { higher } from './risk.mjs'

export const VERDICTS = {
  'not-ready': 'Not ready',
  'ricky-decides': 'Ricky decides',
  full: 'Full human review',
  light: 'Light human review',
  glance: 'Glance and merge',
}

export const MAX_ROUNDS = 3

const isImportant = f => f.source === 'security' || f.severity === 'important'
// Line numbers move between rounds, so a finding is the same finding if its file and title match.
export const findingKey = f => `${f.path ?? ''}::${(f.title ?? '').trim().toLowerCase()}`

// input: { gate: { pass, checks } | null, tier, smoke: 'pass' | 'fail' | 'not run',
//          findings: [{ source: 'code' | 'security', severity: 'important' | 'nit', path, line, title }],
//          previous: [review-data blocks from earlier first passes on this PR, oldest first] }
export function decide({ gate = null, tier, smoke = 'not run', findings = [], previous = [] }) {
  const security = findings.filter(f => f.source === 'security')
  const important = findings.filter(isImportant)
  const finalTier = security.length ? higher(tier, 'high') : tier
  const round = previous.length + 1
  const reasons = []

  const earlier = previous.map(p => new Set((p.findings ?? []).map(findingKey)))
  const repeated = important.filter(f => earlier.filter(keys => keys.has(findingKey(f))).length >= MAX_ROUNDS - 1)

  let verdict
  if (repeated.length) {
    verdict = 'ricky-decides'
    reasons.push(`${repeated.length} finding${repeated.length === 1 ? ' has' : 's have'} come back in ${MAX_ROUNDS} rounds: Ricky decides instead of another round.`)
  } else if (gate && !gate.pass) {
    verdict = 'not-ready'
    for (const c of gate.checks.filter(c => c.status === 'fail')) reasons.push(`Gate: ${c.name}: ${c.reason}`)
  } else if (smoke === 'fail') {
    verdict = 'not-ready'
    reasons.push('The smoke test failed: the PR does not yet do what its task asks.')
  } else if (important.length) {
    verdict = 'not-ready'
    reasons.push(`${important.length} Important finding${important.length === 1 ? '' : 's'} to fix.`)
  } else {
    verdict = { high: 'full', medium: 'light', low: 'glance' }[finalTier]
    reasons.push({
      high: 'High risk: Ricky reads every line, however clean the review.',
      medium: 'Check intent against the task and read the tests.',
      low: 'CI green, no findings: a quick look before merging.',
    }[finalTier])
  }

  if (security.length && tier !== 'high') reasons.push('A security finding raised the tier to high.')
  if (smoke === 'not run') reasons.push('No smoke test result yet.')

  return {
    verdict,
    label: VERDICTS[verdict],
    tier: finalTier,
    round,
    reasons,
    repeated,
    counts: { important: important.length, security: security.length, nits: findings.filter(f => !isImportant(f)).length },
  }
}

const MARK = 'review-data'

// The machine-readable record at the end of each first-pass comment, read back for the round count and metrics.
export function renderBlock(data) {
  return `<!-- ${MARK} ${JSON.stringify({ v: 1, ...data })} -->`
}

export function parseBlock(body) {
  const m = (body ?? '').match(new RegExp(`<!-- ${MARK} (\\{[\\s\\S]*?\\}) -->`))
  if (!m) return null
  try {
    return JSON.parse(m[1])
  } catch {
    return null
  }
}

// The block for this round, from the decision and what the caller adds (sha, smoke, gate, agents).
export function blockFor(decision, { sha, smoke, gate, agents = {}, findings = [] }) {
  return renderBlock({
    sha,
    round: decision.round,
    tier: decision.tier,
    verdict: decision.verdict,
    gate: gate ? gate.pass : null,
    smoke,
    important: decision.counts.important,
    security: decision.counts.security,
    nits: decision.counts.nits,
    findings: findings.filter(isImportant).map(f => ({ path: f.path, title: f.title })),
    agents,
  })
}
