import { chromium } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const data = async path => (await readFile(path)).toString('base64')
  const logo = await data('assets/logo.svg')
  const map = await data('assets/map.svg')
  const font = await data('vendor/dm-sans.woff2')
  await page.setContent(`<style>
    @font-face {font-family: DM; src:url(data:font/woff2;base64,${font})}
    body {margin:0;display:grid;place-items:center;height:100vh;color:#162344;font:30px DM}
    img {width:88vw}
    body.cover {background: url(data:image/svg+xml;base64,${map}) center / 100% 100%}
    .cover img {width:108px}
    section {text-align:center}
    h1 {font-size:80px;margin:22px 0 6px;font-weight:800;letter-spacing:-.06em}
    span {color:#354bcc}
    body:not(.cover) div {display:none}
  </style><section><img src="data:image/svg+xml;base64,${logo}">
  <div><h1>GeoJSON Viewer <span>Online</span></h1>Map and edit GeoJSON in your browser.</div></section>`)
  await page.setViewportSize({ width: 1024, height: 1024 })
  await page.locator('img').evaluate(image => image.decode())
  await page.screenshot({ path: 'assets/logo.png', omitBackground: true })
  for (const size of [180, 192, 512]) {
    await page.setViewportSize({ width: size, height: size })
    const name = size === 180 ? 'apple-touch' : 'icon'
    await page.screenshot({ path: 'icons/' + name + '-' + size + '.png' })
  }
  await page.setViewportSize({ width: 1200, height: 630 })
  await page.evaluate(async () => {
    document.body.classList.add('cover')
    await document.fonts.load('800 80px DM')
    await document.fonts.ready
  })
  await page.screenshot({ path: 'og.png' })
} finally {
  await browser.close()
}
