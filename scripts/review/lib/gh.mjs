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

// The PR body split by its "## " headings, as { heading: text }, with HTML comments removed.
export function sections(body) {
  const out = {}
  const text = (body ?? '').replace(/<!--[\s\S]*?-->/g, '')
  for (const part of text.split(/^## /m).slice(1)) {
    const [heading, ...rest] = part.split('\n')
    out[heading.trim()] = rest.join('\n').trim()
  }
  return out
}
