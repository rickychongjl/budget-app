// Rasterises the iOS launch images (public/splash/*.png) from public/favicon.svg: the app mark at --mark-lg (96pt) on
// --color-bg, light and dark, for each iPhone size. iOS shows a blank screen at launch without them. Run by hand when
// the mark or the background changes, then commit the PNGs:  node scripts/splash.mjs
// Uses Playwright's Chromium (installed for tests/e2e); index.html's <link rel="apple-touch-startup-image"> tags are
// printed at the end to paste in.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
let playwright
try {
  playwright = require('playwright')
} catch {
  playwright = createRequire(new URL('../../../tests/e2e/package.json', import.meta.url))('playwright')
}

// [width, height, scale] in points: every iPhone screen in use, portrait.
const DEVICES = [
  [440, 956, 3],
  [430, 932, 3],
  [428, 926, 3],
  [414, 896, 2],
  [402, 874, 3],
  [393, 852, 3],
  [390, 844, 3],
  [375, 812, 3],
  [375, 667, 2],
]
const THEMES = { light: '#F8FAFC', dark: '#0F172A' } // --color-bg
const MARK = 96 // --mark-lg
const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8')

const browser = await playwright.chromium.launch()
const links = []
for (const [width, height, scale] of DEVICES) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale })
  for (const [theme, bg] of Object.entries(THEMES)) {
    const name = `splash/${theme}-${width * scale}x${height * scale}.png`
    await page.setContent(
      `<body style="margin:0;height:100vh;display:grid;place-items:center;background:${bg}">` +
        `<div style="width:${MARK}px;height:${MARK}px;border-radius:22%;overflow:hidden">${svg.replace('<svg', `<svg style="width:100%;height:100%;display:block"`)}</div></body>`,
    )
    await page.screenshot({ path: new URL(`../public/${name}`, import.meta.url).pathname })
    links.push(
      `<link rel="apple-touch-startup-image" media="(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${scale}) and (prefers-color-scheme: ${theme})" href="/${name}" />`,
    )
  }
  await page.close()
}
await browser.close()
console.log(links.join('\n'))
