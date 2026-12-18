import { test, expect } from './runners/test.mjs'
import { createRequire } from 'node:module'

const require = createRequire(new URL('./runners/package.json', import.meta.url))

// Only the compatibility runs install these versions. The normal suite
// exercises the exact published bundle, including the offline cache.
if (process.env.GEOJSON_RUNNER) {
  for (const series of ['1.7', '1.8', '1.9']) {
    const alias = 'leaflet-' + series
    const { version } = require(alias + '/package.json')
    test('Leaflet ' + version + ' renders the sample and replaces tile attribution', async ({ page }) => {
      // Even the oldest runner must bypass the offline copy of Leaflet.
      await page.addInitScript(() => { delete Navigator.prototype.serviceWorker })
      for (const file of ['leaflet.js', 'leaflet.css']) {
        const path = require.resolve(alias + '/dist/' + file)
        await page.route('**/vendor/' + file + '?v=*', route => route.fulfill({ path }))
      }
      await page.route('https://**/*', route => route.fulfill({
        contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
      }))
      await page.goto('/')
      await page.locator('#sample').click()
      const canvas = page.locator('#map canvas')
      // The first draw waits for the sample, lazy module and intercepted UMD bundle.
      await expect(canvas).toBeVisible({ timeout: 15000 })
      expect(await page.evaluate(() => window.L.version.split('+')[0])).toBe(version)
      await page.locator('#layers').click()
      await page.locator('[data-layer="street"]').click()
      const attribution = page.locator('.leaflet-control-attribution')
      await expect(attribution).toContainText('OpenStreetMap')
      await page.locator('#features').click()
      await page.locator('#results button').first().click()
      await expect(page.locator('.leaflet-popup')).toContainText('Golden Horn')
      await page.locator('#layers').click()
      await page.locator('[data-layer="terrain"]').click()
      await expect(attribution).toContainText('OpenTopoMap')
      await expect(attribution.locator('a[href*="openstreetmap.org"]')).toHaveCount(1)
      await page.locator('#layers').click()
      await page.locator('[data-layer="none"]').click()
      await expect(attribution).toBeEmpty()
      await expect(page.locator('.leaflet-popup')).toBeVisible()
      await page.locator('.fit').click()
      await page.locator('#close').click()
      await expect(canvas).toHaveCount(0)
    })
  }
}
