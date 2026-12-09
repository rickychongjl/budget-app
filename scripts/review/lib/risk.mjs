import { matches } from './glob.mjs'

export const TIERS = ['low', 'medium', 'high']
export const higher = (a, b) => (TIERS.indexOf(a) >= TIERS.indexOf(b) ? a : b)

// The minimum tier for a change. `files` is [{ path, changedLines: [string] }], where changedLines are the added and
// removed lines without their +/- marker. Returns { tier, reasons: [{ tier, reason, path, line? }] }.
export function tierFor(files, rules) {
  const reasons = []

  for (const file of files) {
    for (const rule of rules.high.paths) {
      if (matches(rule.glob, file.path)) {
        reasons.push({ tier: 'high', reason: rule.reason, path: file.path })
        break
      }
    }
    for (const trigger of rules.high.content ?? []) {
      if (!matches(trigger.files, file.path)) continue
      const re = new RegExp(trigger.pattern)
      const line = file.changedLines.find(l => re.test(l))
      if (line !== undefined) {
        reasons.push({ tier: 'high', reason: trigger.reason, path: file.path, line: line.trim() })
      }
    }
  }

  if (reasons.length > 0) return { tier: 'high', reasons }

  const notLow = files.filter(f => !rules.low.paths.some(r => matches(r.glob, f.path)))
  if (notLow.length === 0) {
    return { tier: 'low', reasons: files.map(f => ({ tier: 'low', reason: 'only low paths', path: f.path })) }
  }
  return {
    tier: 'medium',
    reasons: notLow.map(f => ({ tier: 'medium', reason: 'not on the high or low list', path: f.path })),
  }
}
