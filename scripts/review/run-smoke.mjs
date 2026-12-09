#!/usr/bin/env node
// Runs the smoke specs in tests/e2e/smoke/runs/ against the compose stack, in the smoke container.
//   node scripts/review/run-smoke.mjs [--down]
// 1. starts the stack (sql, migrate, api), 2. resets the demo user to its fixture, 3. runs the smoke Playwright
// project and converts the recordings. Results: tests/e2e/smoke/out/. --down stops the stack afterwards.
// Needs Docker and a .env with MSSQL_SA_PASSWORD (copy .env.example). Exits with the Playwright run's code.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../..', import.meta.url))
const runs = `${root}tests/e2e/smoke/runs`
const out = `${root}tests/e2e/smoke/out`
const env = { ...process.env, RATE_LIMIT_PERMIT: process.env.RATE_LIMIT_PERMIT ?? '2000' }
const compose = (...args) => execFileSync('docker', ['compose', ...args], { cwd: root, stdio: 'inherit', env })

if (!existsSync(runs) || !readdirSync(runs).some(f => f.endsWith('.spec.ts'))) {
  console.error('No smoke specs in tests/e2e/smoke/runs/. Write one first (tests/e2e/smoke/README.md).')
  process.exit(2)
}

rmSync(out, { recursive: true, force: true })
compose('up', '-d', '--build', '--wait', 'api')
compose('run', '--rm', '--entrypoint', 'dotnet jobs/Budget.Jobs.dll reset-demo', 'migrate')
const run = spawnSync('docker', ['compose', '--profile', 'smoke', 'run', '--rm', '--build', 'smoke'], { cwd: root, stdio: 'inherit', env })
if (process.argv.includes('--down')) compose('down')

console.log(`\nSmoke results: ${out}`)
process.exit(run.status ?? 1)
