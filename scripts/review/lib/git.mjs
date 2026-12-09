import { execFileSync } from 'node:child_process'

const git = (args, cwd) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] })

// A file's content on a commit, or null when the commit does not have it.
export function showFile(ref, path, cwd) {
  try {
    return git(['show', `${ref}:${path}`], cwd)
  } catch {
    return null
  }
}

// Files changed between the merge base of base and head, and head, as [{ path, changedLines }].
// A rename counts under both its old and new path, so moving a file out of a high path is still high.
export function changedFiles(base, head, cwd) {
  const range = `${base}...${head}`
  const files = new Map()
  const add = path => {
    if (!files.has(path)) files.set(path, { path, changedLines: [] })
    return files.get(path)
  }

  for (const row of git(['diff', '--name-status', '-M', range], cwd).split('\n').filter(Boolean)) {
    const [, ...paths] = row.split('\t')
    paths.forEach(add)
  }

  let current = null
  for (const line of git(['diff', '-U0', '--no-color', '-M', range], cwd).split('\n')) {
    if (line.startsWith('+++ ') || line.startsWith('--- ')) {
      const path = line.slice(4).replace(/^[ab]\//, '')
      if (path !== '/dev/null') current = add(path)
    } else if (current && /^[+-]/.test(line)) {
      current.changedLines.push(line.slice(1))
    }
  }
  return [...files.values()]
}
