#!/usr/bin/env node
// Turns Playwright's .webm recordings into a GIF that shows inline in a PR comment and an MP4 for full quality.
//   node scripts/review/convert-media.mjs <folder>
// Writes run.gif and run.mp4 (run-2.*, run-3.* for more recordings) into the folder. Needs ffmpeg on the PATH;
// the smoke container has it.
import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'

export function findRecordings(dir) {
  const found = []
  const walk = d => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(d, e.name))
      else if (e.name.endsWith('.webm')) found.push(join(d, e.name))
    }
  }
  walk(dir)
  return found.sort()
}

// Small enough to load inline: 8 frames a second, 360 wide, one palette per clip.
export const gifArgs = (input, output) => ['-y', '-loglevel', 'error', '-i', input, '-vf',
  'fps=8,scale=360:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse', output]

// H.264 at veryfast: a smoke clip is short, and slower presets only make the wait longer.
export const mp4Args = (input, output) => ['-y', '-loglevel', 'error', '-i', input, '-c:v', 'libx264', '-preset', 'veryfast',
  '-crf', '28', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-movflags', '+faststart', output]

export function convert(dir, { ffmpeg = 'ffmpeg' } = {}) {
  const outputs = []
  findRecordings(dir).forEach((input, i) => {
    const name = i === 0 ? 'run' : `run-${i + 1}`
    const gif = join(dir, `${name}.gif`)
    const mp4 = join(dir, `${name}.mp4`)
    execFileSync(ffmpeg, gifArgs(input, gif), { stdio: 'inherit' })
    execFileSync(ffmpeg, mp4Args(input, mp4), { stdio: 'inherit' })
    outputs.push({ input, gif, mp4 })
  })
  return outputs
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2]
  if (!dir) {
    console.error('Usage: node scripts/review/convert-media.mjs <folder>')
    process.exit(2)
  }
  const outputs = convert(dir)
  console.log(outputs.length ? outputs.map(o => `${o.input} -> ${o.gif}, ${o.mp4}`).join('\n') : `No recordings in ${dir}.`)
}
