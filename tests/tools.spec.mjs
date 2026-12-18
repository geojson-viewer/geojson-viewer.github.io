import { test, expect } from './runners/test.mjs'
import { strToU8, zipSync } from 'fflate'
import { readFile } from 'node:fs/promises'

const xml = '<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Folder>' +
  '<Placemark><name>Private</name><Point><coordinates>30,40,7</coordinates></Point></Placemark>' +
  '</Folder></Document></kml>'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { delete Navigator.prototype.serviceWorker })
  await page.route('https://**/*', route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
  }))
  await page.goto('/')
  await page.locator('#drop .privacy').click()
  await page.locator('#preference').selectOption('none')
  await page.locator('#privacy-apply').click()
})

test('imports a public HTTPS KMZ and keeps the previous view on URL errors', async ({ page }) => {
  const endpoint = 'https://example.org/route?token=not-for-analytics'
  const requests = []
  await page.route(endpoint, route => {
    requests.push(route.request().headers())
    return route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      contentType: 'application/octet-stream', body: Buffer.from(zipSync({ 'doc.kml': strToU8(xml) })),
    })
  })
  await page.locator('#from-url').click()
  await page.locator('#remote input').fill(endpoint)
  await page.locator('#remote button.primary').click()
  await expect(page.locator('#filename')).toHaveText('doc.kml')
  expect(requests).toHaveLength(1)
  expect(requests[0].referer).toBeFalsy()
  expect(page.url()).not.toContain('token')
  expect(await page.locator('body').textContent()).not.toContain('not-for-analytics')
  for (const url of ['http://example.org/file.kml', 'https://a:b@example.org/file.kml', 'https://example.org/blocked']) {
    await page.route('https://example.org/blocked', route => route.abort())
    await page.locator('#map-url').click()
    await page.locator('#remote input').fill(url)
    await page.locator('#remote button.primary').click()
    await expect(page.locator('#notice')).toContainText('CORS')
    await expect(page.locator('#filename')).toHaveText('doc.kml')
    await expect(page.locator('#map canvas')).toBeVisible()
  }
})

test('edits a point, validates the coordinate grid and exports a UTF-8 GeoJSON copy of a KML point', async ({ page }) => {
  await page.locator('#picker').setInputFiles({
    name: 'demo.kml', mimeType: 'application/octet-stream', buffer: Buffer.from(xml),
  })
  await page.locator('#features').click()
  await page.locator('#results button').first().click()
  await page.locator('.leaflet-popup button').click()
  await page.locator('#properties [name=titleText]').fill('İzmir & İstanbul')
  await page.locator('#properties [name=details]').fill('<img src="https://example.org">')
  await page.locator('#properties [name=position]').fill('44,95')
  await page.locator('#properties .primary').click()
  await expect(page.locator('#properties [role=alert]')).toBeVisible()
  await page.locator('#properties [name=position]').fill('28.5,41,7')
  await page.locator('#properties .primary').click()
  await expect(page.locator('#filename')).toHaveClass(/dirty/)
  await page.locator('#edit').click()
  const title = page.locator('#edit-rows input')
  const lat = page.locator('#vertices [aria-label="Lat 1"]')
  await expect(title).toHaveValue('İzmir & İstanbul')
  await expect(page.locator('#mini-map canvas')).toBeVisible()
  await expect(lat).toHaveValue('41')
  await lat.fill('95')
  await page.locator('#apply').click()
  await expect(page.locator('#editor [role=alert]')).toContainText('90°')
  await page.locator('#reset').click()
  await expect(title).toHaveValue('Private')
  await expect(lat).toHaveValue('40')
  await title.fill('Aydın & İstanbul')
  await page.locator('#edit-rows textarea').fill('<img src="">')
  await lat.fill('41.5')
  await page.locator('#apply').click()
  await page.locator('#features').click()
  await expect(page.locator('#results')).toContainText('Aydın & İstanbul')
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.locator('#download').click(),
  ])
  expect(download.suggestedFilename()).toBe('demo.geojson')
  const result = await readFile(await download.path(), 'utf8')
  const point = JSON.parse(result).features[0]
  expect(point.geometry.coordinates).toEqual([30, 41.5, 7])
  expect(point.properties).toEqual({ name: 'Aydın & İstanbul', description: '<img src="">' })
  await expect(page.locator('#filename')).not.toHaveClass(/dirty/)
})

test('geosearch offers debounced keyboard suggestions and preserves the original features', async ({ page }) => {
  const queries = []
  await page.route('https://photon.komoot.io/**', route => {
    queries.push(new URL(route.request().url()).searchParams.get('q'))
    return route.fulfill({
      headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json',
      body: JSON.stringify({ features: [{ geometry: { coordinates: [27, 38] }, properties: { name: 'İzmir' } }] }),
    })
  })
  await page.locator('#sample').click()
  const search = page.locator('#geocode input')
  await search.fill('Iz')
  await search.fill('Izmir')
  expect(queries).toEqual([])
  await expect(page.locator('#places-results button')).toContainText('İzmir')
  await search.press('ArrowDown')
  await expect(search).toHaveAttribute('aria-activedescendant', 'place-0')
  await search.press('Enter')
  await expect(page.locator('#suggestions')).toBeHidden()
  expect(queries).toEqual(['Izmir'])
  await expect(page.locator('.leaflet-popup')).toContainText('İzmir')
  await expect(page.locator('#count')).toHaveText('6 features')
  await expect(page.locator('#provider')).toHaveValue('none')
  await page.locator('.fit').click()
  await expect(page.locator('.leaflet-popup')).toHaveCount(0)
})

test('layer gallery uses local previews and İstanbul hexadecimal tile addresses', async ({ page }) => {
  const outbound = []
  page.on('request', request => {
    if (request.url().startsWith('https:')) outbound.push(request.url())
  })
  await expect(page.locator('#cards img')).toHaveCount(0)
  await page.locator('#sample').click()
  await page.locator('#layers').click()
  await expect(page.locator('#gallery')).toBeVisible()
  await expect(page.locator('[data-region="Yandex"] [data-layer^="yandex"]')).toHaveCount(4)
  await expect(page.locator('[data-layer*="traffic"]')).toHaveCount(0)
  await expect(page.locator('[data-layer=none]')).toHaveAttribute('aria-pressed', 'true')
  const cards = page.locator('#cards button')
  await expect(cards.nth(0)).toHaveText('OpenStreetMap')
  await expect(cards.nth(1)).toHaveText('OpenStreetMap (Backup)')
  await expect(page.locator('#cards img')).toHaveCount((await cards.count()) - 1)
  const previews = await page.locator('#cards img').evaluateAll(async images => {
    await Promise.all(images.map(image => {
      image.loading = 'eager'
      return image.decode()
    }))
    return images.every(image => image.getAttribute('src').startsWith('/assets/map-layers/') &&
      image.naturalWidth > 0 && image.naturalHeight > 0)
  })
  expect(previews).toBe(true)
  const regional = page.locator('.map-area #gallery [data-region="TR"] button')
  await expect(regional).toHaveCount(6)
  await expect(page.locator('[data-region="TR"] [data-layer^="istanbul"]')).toHaveCount(6)
  await expect(page.locator('#cards h3').first()).toHaveText('World')
  expect(outbound).toEqual([])
  for (const [id, path, extension] of [
    ['istanbul', 'Rehber', 'png'],
    ['istanbul-2015', 'Uydu_2015', 'jpg'],
    ['istanbul-relief', 'KabartmaHarita', 'jpg'],
  ]) {
    await page.locator('[data-layer="' + id + '"]').click()
    const prefix = 'https://cbssrcache.ibb.gov.tr/' + path + '/Layers/_alllayers/'
    const tile = page.locator('#map .leaflet-tile-loaded[src^="' + prefix + '"]').first()
    await expect(tile).toHaveAttribute('src', new RegExp('/L[0-9]{2}/R[a-f0-9]{8}/C[a-f0-9]{8}[.]' + extension + '$'))
    await expect(page.locator('.leaflet-control-attribution')).toContainText('İstanbul Büyükşehir')
    await page.locator('#layers').click()
  }
  await page.locator('[data-layer="none"]').click()
  await expect(page.locator('.leaflet-control-attribution')).toBeEmpty()
})

test('choosing another language respects unsaved edits and closing the menu keeps the file', async ({ page }) => {
  await page.locator('#sample').click()
  await page.locator('#edit').click()
  await page.locator('#edit-rows input').first().fill('Keep this edit')
  await page.locator('#apply').click()
  await expect(page.locator('#filename')).toHaveClass(/dirty/)
  const menu = page.locator('#languages')
  await menu.click()
  await page.locator('#language-list [aria-current]').click()
  await expect(page.locator('#language-panel')).toBeHidden()
  await menu.click()
  await page.locator('.theme').click()
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  await menu.click()
  let prompted = false
  page.once('dialog', async dialog => {
    prompted = dialog.type() === 'confirm'
    await dialog.dismiss()
  })
  await page.locator('#language-search').fill('French')
  await page.locator('#language-list a[lang=fr]').click()
  expect(prompted).toBe(true)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('#filename')).toHaveClass(/dirty/)
  await page.locator('#features').click()
  await expect(page.locator('#results')).toContainText('Keep this edit')
})

test('language navigation serves localized static HTML, RTL and local controls', async ({ page }) => {
  const button = page.locator('#languages')
  const panel = page.locator('#language-panel')
  const filter = page.locator('#language-search')
  await button.click()
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('#language-list [aria-current]')).toHaveAttribute('href', '/')
  const links = page.locator('#language-list a')
  await filter.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(links.nth(2)).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(links.nth(3)).toBeFocused()
  await filter.fill('no-match-here')
  await expect(page.locator('#language-count')).toHaveText('0')
  await expect(page.locator('#language-empty')).toBeVisible()
  await filter.fill('Turkce')
  await expect(page.locator('#language-empty')).toBeHidden()
  await expect(page.locator('#language-list a:visible')).toHaveCount(1)
  await filter.press('ArrowDown')
  await expect(page.locator('#language-list a[lang=tr]')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(button).toBeFocused()
  await button.click()
  await filter.fill('tr')
  await filter.press('Enter')
  await page.waitForURL('**/tr/', { waitUntil: 'load' })
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr')
  await expect(page.locator('h1').first()).toContainText('Çevrimiçi')
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://geojson-viewer.github.io/tr/')
  await expect(page.locator('link[rel=amphtml]')).toHaveAttribute('href', 'https://geojson-viewer.github.io/tr/amp/')
  await page.locator('#drop .privacy').click()
  await expect(page.locator('#privacy')).toBeVisible()
  expect(await page.locator('#analytics').isChecked()).toBe(true)
  await page.locator('#preference').selectOption('none')
  await page.locator('#privacy-apply').click()
  await page.locator('#sample').click()
  await expect(page.locator('#count')).toContainText('Öğeler')
  await page.locator('#close').click()
  await page.setViewportSize({ width: 320, height: 720 })
  await button.click()
  await filter.fill('Arapça')
  await page.locator('#language-list a[lang=ar]').click()
  // WebKit can expose the new html element before the stylesheet and font
  // settle. Measure the rendered page after navigation, including RTL overflow.
  await page.waitForURL('**/ar/', { waitUntil: 'load' })
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  const width = await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    return Math.max(document.body.scrollWidth, document.documentElement.scrollWidth)
  })
  expect(width).toBeLessThanOrEqual(320)
  await expect(page.locator('script[src*="benitaniapp"]')).toHaveCount(0)
  await expect(page.locator('header .new')).toBeVisible()
})

test('keyed layers use the matching service and clear credits on removal', async ({ page }) => {
  await page.goto('/tr/')
  await expect(page.locator('#drop .privacy')).toBeEnabled()
  let session
  await page.route('https://tile.googleapis.com/**', route => {
    const url = new URL(route.request().url())
    if (route.request().method() === 'POST') session = route.request().postDataJSON()
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' }
    if (url.pathname.includes('/2dtiles/')) {
      return route.fulfill({ headers, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' })
    }
    return route.fulfill({
      headers, contentType: 'application/json',
      body: JSON.stringify(url.pathname.endsWith('createSession') ? { session: 'demo' } : { copyright: 'Test map credits' }),
    })
  })
  await page.locator('#sample').click()
  await page.locator('#layers').click()
  await page.locator('#gallery summary').click()
  await expect(page.locator('#gallery details[open]')).toHaveCount(1)
  for (const key of ['google', 'yandex', 'carto', 'thunderforest']) {
    await page.locator('[data-key="' + key + '"]').fill('mock-key')
  }
  await page.locator('#apply-keys').click()
  await page.locator('#layers').click()
  const attribution = page.locator('.leaflet-control-attribution')
  for (const [id, url, credit] of [
    ['carto-night', 'basemaps.cartocdn.com/dark_all/', 'CARTO'],
    ['tf-cycle', 'tile.thunderforest.com/cycle/', 'Thunderforest'],
    ['yandex', 'tiles.api-maps.yandex.ru/v1/tiles/', 'Yandex'],
    ['google', 'tile.googleapis.com/v1/2dtiles/', 'Test map credits'],
  ]) {
    await page.locator('#layers').click()
    await page.locator('[data-layer="' + id + '"]').click()
    await expect(page.locator('.leaflet-tile-loaded[src*="' + url + '"]').first()).toHaveAttribute('src', /mock-key/)
    await expect(attribution).toContainText(credit)
    if (id === 'yandex') await expect(page.locator('.leaflet-tile-loaded').first()).toHaveAttribute('src', /projection=web_mercator&lang=tr_TR/)
  }
  expect(session).toMatchObject({ language: 'tr', region: 'TR' })
  await page.locator('#layers').click()
  await page.locator('[data-layer=none]').click()
  await expect(attribution).toBeEmpty()
  await expect(page.locator('.leaflet-tile')).toHaveCount(0)
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('mock-key')
})

test('direct Google, Waze and Yandex maps need no key dialog', async ({ page }) => {
  await page.locator('#picker').setInputFiles({
    name: 'point.kml', mimeType: 'application/octet-stream', buffer: Buffer.from(xml),
  })
  for (const [id, url] of [
    ['google', 'www.google.com/maps/vt?lyrs=m&hl=en&gl=US'],
    ['waze', 'worldtiles1.waze.com/tiles/'],
    ['tf-cycle', 'tile.thunderforest.com/cycle/'],
    ['yandex', 'lang=en_US&projection=web_mercator'],
  ]) {
    await page.locator('#layers').click()
    await page.locator('[data-layer="' + id + '"]').click()
    await expect(page.locator('#gallery')).toBeHidden()
    await expect(page.locator('.leaflet-tile-loaded[src*="' + url + '"]').first()).toBeVisible()
  }
  // Compare the marker drawn for the KML point with its Web Mercator tile pixel.
  for (const zoom of [16, 17]) {
    if (zoom === 17) await page.locator('.leaflet-control-zoom-in').press('Enter')
    const size = 2 ** zoom
    const x = (30 + 180) / 360 * size
    const y = (1 - Math.asinh(Math.tan(40 * Math.PI / 180)) / Math.PI) / 2 * size
    const address = 'x=' + Math.floor(x) + '&y=' + Math.floor(y) + '&z=' + zoom + '&'
    const tile = page.locator('img.leaflet-tile-loaded[src*="' + address + '"]').first()
    await expect(tile).toHaveAttribute('src', /projection=web_mercator/, { timeout: 15000 })
    await expectMarker(page, address, { x, y })
  }
})

test('table edits a line and keeps the polygon ring closed across filters', async ({ page }) => {
  await page.locator('#sample').click()
  await page.locator('#edit').click()
  await expect(page.locator('#geometry')).toContainText('LineString')
  const first = page.locator('#vertices input').first()
  await first.fill('29.005')
  await page.locator('#filter-rows').fill('Park')
  await expect(page.locator('#geometry')).toContainText('Polygon')
  await first.fill('28.222')
  await page.locator('#apply').click()
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.locator('#download').click(),
  ])
  const result = await readFile(await download.path(), 'utf8')
  expect(result).toContain('29.005,')
  expect(result.split('28.222,')).toHaveLength(3)
})

async function expectMarker(page, address, { x, y }) {
  const tile = page.locator('#map img.leaflet-tile-loaded[src*="' + address + '"]').first()
  await expect(tile).toBeVisible({ timeout: 15000 })
  const marked = await tile.evaluate(async (image, { x, y }) => {
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
    const canvas = document.querySelector('#map canvas')
    const shape = canvas.getBoundingClientRect()
    const rect = image.getBoundingClientRect()
    const col = (rect.left + x % 1 * rect.width - shape.left) * canvas.width / shape.width
    const row = (rect.top + y % 1 * rect.height - shape.top) * canvas.height / shape.height
    return canvas.getContext('2d').getImageData(col, row, 1, 1).data[3]
  }, { x, y })
  expect(marked).toBeGreaterThan(0)
}

test('filter and combine transport overlays, retain them in the editor and clear them with No basemap', async ({ page }) => {
  await page.locator('#sample').click()
  await page.locator('#layers').click()
  await page.locator('[data-layer="google-hybrid"]').click()
  await expect(page.locator('#map .leaflet-tile-loaded[src*="lyrs=y"]').first()).toBeVisible()
  await page.locator('#layers').click()
  await page.locator('#show-overlays').click()
  await page.locator('#layer-search').fill('railway')
  await expect(page.locator('#cards button:visible')).toHaveCount(5)
  await page.locator('[data-layer="rail-standard"]').click()
  await page.locator('#layer-search').fill('Cycling')
  await page.locator('[data-layer="trail-cycling"]').click()
  await page.locator('#gallery .icon').click()
  for (const name of ['#map', '#mini-map']) {
    if (name === '#mini-map') await page.locator('#edit').click()
    const panel = page.locator(name)
    await expect(panel.locator('img.leaflet-tile-loaded[src*="openrailwaymap.org/standard/"]').first()).toBeVisible()
    await expect(panel.locator('img.leaflet-tile-loaded[src*="waymarkedtrails.org/cycling/"]').first()).toBeVisible()
    await expect(panel.locator('.leaflet-control-attribution')).toContainText('OpenRailwayMap')
  }
  await page.locator('#editor .dismiss').click()
  await page.locator('#layers').click()
  await page.locator('[data-layer="none"]').click()
  await expect(page.locator('#map .leaflet-tile')).toHaveCount(0)
  await expect(page.locator('#map .leaflet-control-attribution')).toBeEmpty()
  await page.locator('#layers').click()
  await page.locator('#show-overlays').click()
  await page.locator('[data-layer="rail-standard"]').click()
  await page.locator('#gallery .icon').click()
  await expect(page.locator('#map .leaflet-tile').first()).toBeVisible()
  await page.locator('#close').click()
  await page.locator('#drop .privacy').click()
  await expect(page.locator('#preference')).toHaveValue('none')
  await page.locator('#privacy-apply').click()
  await page.locator('#sample').click()
  await expect(page.locator('#count')).toHaveText('6 features')
  await expect(page.locator('#map .leaflet-tile')).toHaveCount(0)
})

test('satellite projection aligns with a KML marker and hybrid labels are removable', async ({ page }) => {
  await page.locator('#picker').setInputFiles({
    name: 'point.kml', mimeType: 'application/octet-stream', buffer: Buffer.from(xml),
  })
  await page.locator('#layers').click()
  await page.locator('[data-layer="yandex-hybrid"]').click()
  await expect(page.locator('#map .leaflet-tile-loaded[src*="l=skl"]').first()).toBeVisible()
  const lat = 40 * Math.PI / 180
  const e = 0.08181919084262149
  const x = (30 + 180) / 360 * 65536
  const y = (1 - (Math.asinh(Math.tan(lat)) - e * Math.atanh(e * Math.sin(lat))) / Math.PI) / 2 * 65536
  const address = 'l=sat&x=' + Math.floor(x) + '&y=' + Math.floor(y) + '&z=16'
  await expectMarker(page, address, { x, y })
  await page.locator('#layers').click()
  await page.locator('[data-layer="bing-aerial"]').click()
  await expect(page.locator('#map img[src*="sat01."], #map img[src*="l=skl"]')).toHaveCount(0)
  await expect(page.locator('#map .leaflet-tile-loaded').first()).toHaveAttribute('src', /comp\/ch\/[0-3]{16}\?mkt=en-US&.*it=A/)
})

test('China regional tiles use the correct offset and inverted Tencent row', async ({ page }) => {
  await page.locator('#picker').setInputFiles({
    name: 'beijing.kml', mimeType: 'application/octet-stream', buffer: Buffer.from(xml.replace('30,40,7','116.404,39.915,7')),
  })
  // Known WGS84 reference point and corresponding GCJ-02 coordinates.
  const x = (116.410244499 + 180) / 360 * 65536
  const y = (1 - Math.asinh(Math.tan(39.91640428 * Math.PI / 180)) / Math.PI) / 2 * 65536
  for (const id of ['amap', 'tencent']) {
    await page.locator('#layers').click()
    await page.locator('[data-layer="' + id + '"]').click()
    const row = id === 'amap' ? Math.floor(y) : 65535 - Math.floor(y)
    await expectMarker(page, 'x=' + Math.floor(x) + '&y=' + row, { x, y })
    if (id === 'amap') await expect(page.locator('#map .leaflet-tile-loaded').first()).toHaveAttribute('src', /lang=en&size=1&scale=1/)
  }
})
