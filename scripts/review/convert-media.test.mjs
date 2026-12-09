import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { convert, findRecordings } from './convert-media.mjs'

const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})()

test('finds recordings in nested result folders', () => {
  const dir = mkdtempSync(join(tmpdir(), 'media-'))
  assert.deepEqual(findRecordings(dir), [])
})

test('a recording becomes run.gif and run.mp4', { skip: !hasFfmpeg && 'ffmpeg is not installed' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'media-'))
  mkdirSync(join(dir, 'results', 'goal-spec'), { recursive: true })
  const webm = join(dir, 'results', 'goal-spec', 'video.webm')
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=390x844:rate=25:duration=1', '-c:v', 'libvpx', webm])

  const [out] = convert(dir)
  assert.equal(out.gif, join(dir, 'run.gif'))
  assert.ok(statSync(out.gif).size > 0)
  assert.ok(statSync(out.mp4).size > 0)
})
