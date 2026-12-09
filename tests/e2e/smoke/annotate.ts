import type { Locator, Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Where smoke screenshots go: scripts/review/run-smoke.mjs collects this folder (gitignored).
export const outDir = process.env.SMOKE_OUT ?? fileURLToPath(new URL('./out', import.meta.url))

// A step's screenshot for the smoke test template: the target outlined and the step captioned at the bottom, so a
// reviewer sees what was checked without reading the spec. The overlay is removed straight after.
// Fixed colours on purpose: it must read the same on every screen and in light and dark.
export async function snap(page: Page, step: number, caption: string, target?: Locator) {
  const box = target ? await target.boundingBox() : null
  await page.evaluate(
    ({ step, caption, box }) => {
      const layer = document.createElement('div')
      layer.id = '__smoke-annotation'
      layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647'
      if (box) {
        const ring = document.createElement('div')
        ring.style.cssText = `position:fixed;left:${box.x - 4}px;top:${box.y - 4}px;width:${box.width + 8}px;height:${box.height + 8}px;border:3px solid #e8590c;border-radius:8px`
        layer.append(ring)
      }
      const label = document.createElement('div')
      label.textContent = `${step}. ${caption}`
      label.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;padding:8px 12px;background:rgba(17,17,17,.88);color:#fff;font:600 14px/1.35 system-ui,sans-serif;border-radius:8px'
      layer.append(label)
      document.body.append(layer)
    },
    { step, caption, box },
  )
  mkdirSync(outDir, { recursive: true })
  await page.screenshot({ path: `${outDir}/step-${step}.png` })
  await page.evaluate(() => document.getElementById('__smoke-annotation')?.remove())
}
