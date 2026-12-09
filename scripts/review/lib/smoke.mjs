// The smoke test's report and its PR comment (docs/review/smoke-test-template.md).

const MARK = 'smoke-evidence'

// Result rows are the template's table rows whose Result cell says Pass or Fail.
export function readReport(markdown) {
  const results = []
  for (const line of markdown.split('\n')) {
    if (!line.trim().startsWith('|')) continue
    const cells = line.split('|').slice(1, -1).map(c => c.trim())
    const result = cells.find(c => /^(pass|fail)$/i.test(c))
    if (result) results.push(result.toLowerCase())
  }
  const failed = results.filter(r => r === 'fail').length
  const notTested = (markdown.split(/^### Not tested, and why$/m)[1] ?? '')
    .split(/^### /m)[0]
    .split('\n')
    .filter(l => /^- \S/.test(l) && !/^- <step>/.test(l)).length
  return { result: results.length && !failed ? 'pass' : 'fail', checked: results.length, failed, notTested }
}

export function renderMark(data) {
  return `<!-- ${MARK} ${JSON.stringify(data)} -->`
}

export function parseMark(body) {
  const m = (body ?? '').match(new RegExp(`<!-- ${MARK} (\\{[\\s\\S]*?\\}) -->`))
  if (!m) return null
  try {
    return JSON.parse(m[1])
  } catch {
    return null
  }
}

// files: the published file names. rawBase, blobBase and treeUrl point at the run's folder, pinned to the evidence
// commit, so a later prune or run never breaks an old comment's images.
export function renderComment({ report, summary, sha, files, rawBase, blobBase, treeUrl }) {
  const shots = files.filter(f => /^step-\d+\.png$/.test(f)).sort((a, b) => parseInt(a.slice(5)) - parseInt(b.slice(5)))
  const gifs = files.filter(f => f.endsWith('.gif'))
  const mp4s = files.filter(f => f.endsWith('.mp4'))
  const specs = files.filter(f => f.endsWith('.spec.ts'))
  const lines = [
    `## Smoke test: ${summary.result === 'pass' ? 'pass' : 'FAIL'} at \`${sha.slice(0, 7)}\``,
    '',
    `${summary.checked} checked, ${summary.failed} failed, ${summary.notTested} not tested. Evidence for this commit only: a new push needs a new run.`,
    '',
    '<details><summary>Report</summary>',
    '',
    report.trim(),
    '',
    '</details>',
    '',
  ]
  if (gifs.length) lines.push('### Recording', '', ...gifs.map(g => `![${g}](${rawBase}/${g})`), '')
  if (shots.length) lines.push('### Steps', '', ...shots.map(s => `![${s}](${rawBase}/${s})`), '')
  const links = [...mp4s.map(m => `[${m}](${rawBase}/${m})`), ...specs.map(s => `[${s}](${blobBase}/${s})`)]
  if (links.length) lines.push(`Full quality and the spec: ${links.join(' · ')} · [all files](${treeUrl})`, '')
  lines.push(renderMark({ sha, ...summary }))
  return lines.join('\n')
}

// The gate's check: smoke evidence exists, is for the head commit, and passed.
export function smokeCheck(comments, headSha) {
  const marks = comments.map(c => parseMark(c.body)).filter(Boolean)
  const latest = marks.at(-1)
  const check = (status, reason) => ({ name: 'smoke', status, reason })
  if (!latest) return check('fail', 'No smoke test evidence. Run the smoke test on the draft (smoke-test skill).')
  if (latest.sha !== headSha) {
    return check('fail', `Smoke evidence is for ${latest.sha.slice(0, 7)}, not the head commit ${headSha.slice(0, 7)}. Rerun the smoke test.`)
  }
  if (latest.checked === 0) return check('fail', 'The smoke report has no Pass or Fail results: no criterion was checked.')
  if (latest.result !== 'pass') return check('fail', `The smoke test failed: ${latest.failed} of ${latest.checked} checks.`)
  return check('pass', `Smoke test passed at ${headSha.slice(0, 7)}: ${latest.checked} checked, ${latest.notTested} not tested.`)
}
