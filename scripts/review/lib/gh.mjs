import { execFileSync } from 'node:child_process'

export const REPO = 'rickychongjl/budget-app'

// GitHub REST through the signed-in gh CLI. Scripts take this as a parameter, so tests pass a fake.
// fields are sent as strings (-f); files as the contents of a file (-F key=@path), for long bodies.
export function ghApi(path, { paginate = false, method, fields = {}, files = {} } = {}) {
  const args = ['api', path]
  if (paginate) args.push('--paginate', '--slurp')
  if (method) args.push('-X', method)
  for (const [k, v] of Object.entries(fields)) args.push('-f', `${k}=${v}`)
  for (const [k, v] of Object.entries(files)) args.push('-F', `${k}=@${v}`)
  const out = execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  const json = out.trim() ? JSON.parse(out) : null
  // --slurp wraps each page in an array; flatten list pages back into one list.
  return paginate && Array.isArray(json) ? json.flat() : json
}

// HTML comments (the PR template's hints) cut out by position, so no partial "<!--" can survive a pass. An
// unclosed one runs to the end. The text is only parsed, never rendered.
export function withoutComments(text) {
  let out = ''
  let at = 0
  for (;;) {
    const open = text.indexOf('<!--', at)
    if (open === -1) return out + text.slice(at)
    out += text.slice(at, open)
    const close = text.indexOf('-->', open + 4)
    if (close === -1) return out
    at = close + 3
  }
}

// The PR body split by its "## " headings, as { heading: text }, with HTML comments removed.
export function sections(body) {
  const out = {}
  const text = withoutComments(body ?? '')
  for (const part of text.split(/^## /m).slice(1)) {
    const [heading, ...rest] = part.split('\n')
    out[heading.trim()] = rest.join('\n').trim()
  }
  return out
}
