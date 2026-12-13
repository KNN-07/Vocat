// Render the same local fonts, wordmark and illustrations used by Vocat.
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const publicDir = new URL('../public/', import.meta.url)
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.goto(new URL('./social.html', import.meta.url).href)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: 'public/social-preview.png' })

  const cat = await readFile(new URL('cat.svg', publicDir), 'utf8')
  await page.setContent('<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>' + cat)
  const sizes = [16, 32, 48]
  const icons = []
  for (const size of sizes) {
    await page.setViewportSize({ width: size, height: size })
    const png = await page.screenshot({ omitBackground: true })
    icons.push(png)
    if (size !== 48) await writeFile(new URL('favicon-' + size + '.png', publicDir), png)
  }

  // ICO directory followed by a PNG for each supported resolution.
  const header = Buffer.alloc(6 + sizes.length * 16)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(sizes.length, 4)
  let offset = header.length
  sizes.forEach((size, i) => {
    const entry = 6 + i * 16
    header[entry] = header[entry + 1] = size
    header.writeUInt16LE(1, entry + 4)
    header.writeUInt16LE(32, entry + 6)
    header.writeUInt32LE(icons[i].length, entry + 8)
    header.writeUInt32LE(offset, entry + 12)
    offset += icons[i].length
  })
  await writeFile(new URL('favicon.ico', publicDir), Buffer.concat([header, ...icons]))
} finally {
  await browser.close()
}
