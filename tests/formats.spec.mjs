import { test, expect } from './runners/test.mjs'
import { strToU8, zipSync } from 'fflate'
import { readFile } from 'node:fs/promises'

const point = { type: 'Point', coordinates: [28.5, 41, 8] }
const feature = {
  type: 'Feature', geometry: point,
  properties: { name: 'Çeşme & Park', note: '<img src="https://example.org/photo">' },
}
const gpx = '<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">' +
  '<wpt lat="41" lon="29"><ele>37</ele><name>Camp</name></wpt>' +
  '<trk><name>Trail</name><trkseg><trkpt lat="41" lon="29"/><trkpt lat="42" lon="30"/></trkseg></trk>' +
  '<rte><name>Road</name><rtept lat="40" lon="30"/><rtept lat="42" lon="31"/></rte></gpx>'

function upload(page, name, content) {
  return page.locator('#picker').setInputFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(content) })
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { delete Navigator.prototype.serviceWorker })
  await page.route('https://**/*', route => route.abort())
  await page.goto('/')
  await page.locator('#drop .privacy').click()
  await page.locator('#preference').selectOption('none')
  await page.locator('#privacy-apply').click()
})

async function dragPoint(page, dx, dy) {
  const handle = page.locator('#mini-map .point-handle')
  await handle.hover()
  const box = await handle.boundingBox()
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const values = () => page.locator('#vertices input').evaluateAll(fields => fields.map(input => input.value))
  const before = await values()
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 8 })
  // Coordinates follow the mouse before release, with elevation untouched.
  await expect(page.locator('#vertices input').first()).not.toHaveValue(before[0])
  const after = await values()
  await page.mouse.up()
  expect((Number(after[0]) - Number(before[0])) * dx).toBeGreaterThan(0)
  expect((Number(after[1]) - Number(before[1])) * dy).toBeLessThan(0)
  expect(after[2]).toBe(before[2])
  const end = await handle.boundingBox()
  expect(Math.abs(end.x - box.x - dx)).toBeLessThan(3)
  expect(Math.abs(end.y - box.y - dy)).toBeLessThan(3)
  expect(await values()).toEqual(after)
  return after.filter(Boolean).map(Number)
}

test('dragging an existing point edits the draft and closing discards the move', async ({ page }) => {
  await upload(page, 'single.geojson', JSON.stringify(point))
  await page.locator('#edit').click()
  const moved = await dragPoint(page, 55, -18)
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#export-draft').click()])
  const content = await readFile(await download.path(), 'utf8')
  expect(JSON.parse(content).features.at(0).geometry.coordinates).toEqual(moved)
  await page.locator('#editor .dismiss').click()
  await expect(page.locator('#filename')).not.toHaveClass(/dirty/)
  await page.locator('#edit').click()
  await expect(page.locator('#vertices input').first()).toHaveValue('28.5')
  await expect(page.locator('#vertices input').nth(2)).toHaveValue('8')
})

test('dragging a new point updates the right row and persists on Apply', async ({ page }) => {
  await page.locator('#sample').click()
  await page.locator('#edit').click()
  await expect(page.locator('#geometry')).toContainText('LineString')
  await expect(page.locator('#mini-map .point-handle')).toHaveCount(0)
  await page.locator('#add-row').click()
  await expect(page.locator('#geometry')).toContainText('Drag the point')
  await page.locator('#vertices input').first().fill('28.5')
  const moved = await dragPoint(page, -50, 16)
  expect(moved).toHaveLength(2)
  await page.locator('#apply').click()
  await expect(page.locator('#filename')).toHaveClass(/dirty/)
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#download').click()])
  const content = await readFile(await download.path(), 'utf8')
  expect(JSON.parse(content).features.at(-1).geometry.coordinates).toEqual(moved)
  await page.locator('#edit').click()
  await expect(page.locator('#mini-map .point-handle')).toHaveCount(0)
  await page.locator('#edit-rows input').last().click()
  await expect(page.locator('#mini-map .point-handle')).toBeVisible()
  expect(Number(await page.locator('#vertices input').first().inputValue())).toBe(moved[0])
  await page.locator('#reset').click()
  await expect(page.locator('#mini-map .point-handle')).toHaveCount(0)
})

test('GeoJSON features, collections and raw geometries are editable and export native GeoJSON', async ({ page }) => {
  const remote = []
  page.on('request', request => {
    if (request.url().startsWith('https:')) remote.push(request.url())
  })
  await upload(page, 'single.geojson', JSON.stringify(point))
  await expect(page.locator('#count')).toHaveText('1 feature')
  await upload(page, 'feature.json', JSON.stringify(feature))
  await expect(page.locator('#filename')).toHaveText('feature.json')
  await upload(page, 'sites.GeoJSON', JSON.stringify({
    type: 'FeatureCollection', features: [feature, { ...feature, geometry: {
      type: 'GeometryCollection', geometries: [point, { type: 'LineString', coordinates: [[28,41], [29,42]] }],
    } }],
  }))
  await expect(page.locator('#count')).toHaveText('2 features')
  await page.locator('#features').click()
  await page.locator('#results button').last().click()
  await expect(page.locator('.leaflet-popup')).toContainText('Çeşme & Park')
  await expect(page.locator('.leaflet-popup')).toContainText('note · <img')
  await expect(page.locator('.leaflet-popup img')).toHaveCount(0)
  await page.locator('#edit').click()
  await page.locator('#edit-rows input').first().fill('Updated')
  await page.locator('#apply').click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#download').click()])
  expect(download.suggestedFilename()).toBe('sites.geojson')
  const result = await readFile(await download.path(), 'utf8')
  const collection = JSON.parse(result)
  expect(collection.type).toBe('FeatureCollection')
  expect(collection.features[0]).toEqual({ ...feature, properties: { ...feature.properties, name: 'Updated' } })
  expect(collection.features[1].geometry.type).toBe('GeometryCollection')
  expect(collection.features[1].geometry.geometries[0]).toEqual(point)
  expect(remote).toEqual([])
})

test('GPX waypoints, routes and tracks load from disk and HTTPS', async ({ page }) => {
  await upload(page, 'walk.GPX', gpx)
  await expect(page.locator('#count')).toHaveText('3 features')
  await page.locator('#features').click()
  await expect(page.locator('#results')).toContainText('Camp')
  await expect(page.locator('#results')).toContainText('Trail')
  await expect(page.locator('#results')).toContainText('Road')
  await page.route('https://example.org/trip', route => route.fulfill({
    headers: { 'access-control-allow-origin': '*' }, contentType: 'application/gpx+xml', body: gpx,
  }))
  await page.locator('#map-url').click()
  await page.locator('#remote input').fill('https://example.org/trip')
  await page.locator('#remote button.primary').click()
  await expect(page.locator('#filename')).toHaveText('trip.gpx')
  await page.locator('#edit').click()
  await page.locator('#filter-rows').fill('Camp')
  await expect(page.locator('#vertices input').nth(2)).toHaveValue('37')
})

test('mixed ZIP supports cancel, nested KMZ and selecting a single dataset', async ({ page }) => {
  const files = zipSync({
    '__MACOSX/._bad.kml': strToU8('ignore'), 'photo.jpg': new Uint8Array(100),
    'dir/trip.GPX': strToU8(gpx), 'point.geojson': strToU8(JSON.stringify(feature)),
    'route.kmz': zipSync({ 'doc.kml': strToU8('<kml><Placemark><Point><coordinates>1,2</coordinates></Point></Placemark></kml>') }),
  })
  // Seed the current view locally so this test only depends on file imports.
  await upload(page, 'current.geojson', await readFile('dist/assets/istanbul.geojson'))
  await expect(page.locator('#count')).toHaveText('6 features')
  await upload(page, 'trip.zip', files)
  await expect(page.locator('#archive option')).toHaveCount(3)
  await page.locator('#archive .dismiss').click()
  await expect(page.locator('#archive option')).toHaveCount(0)
  await expect(page.locator('#filename')).toHaveText('current.geojson')
  await expect(page.locator('#count')).toHaveText('6 features')
  for (const name of ['dir/trip.GPX', 'point.geojson', 'route.kmz']) {
    await upload(page, 'trip.zip', files)
    await expect(page.locator('#archive')).toBeVisible()
    await expect(page.locator('#archive option')).toHaveCount(3)
    await page.locator('#archive select').selectOption(name)
    await page.locator('#archive .primary').click()
    const filename = name.endsWith('.kmz') ? 'doc.kml' : name.split('/').pop()
    await expect(page.locator('#filename')).toHaveText(filename)
    await expect(page.locator('#count')).toHaveText(name.endsWith('GPX') ? '3 features' : '1 feature')
    await expect(page.locator('#notice')).toBeHidden()
  }
})

// One Web Mercator point and a dBASE III name field. No fixture downloads.
test('ZIP Shapefile joins case-insensitive DBF and PRJ files from the same folder', async ({ page }) => {
  const shp = Buffer.alloc(128)
  const x = 1113194.9079327357
  const y = 2273030.9269876895
  shp.writeUInt32BE(9994)
  shp.writeUInt32BE(64, 24)
  shp.writeUInt32LE(1000, 28)
  shp.writeUInt32LE(1, 32)
  for (const offset of [36, 52, 112]) {
    shp.writeDoubleLE(x, offset)
    shp.writeDoubleLE(y, offset + 8)
  }
  shp.writeUInt32BE(1, 100)
  shp.writeUInt32BE(10, 104)
  shp.writeUInt32LE(1, 108)
  const dbf = Buffer.alloc(75)
  dbf[0] = 3
  dbf.writeUInt32LE(1, 4)
  dbf.writeUInt16LE(65, 8)
  dbf.writeUInt16LE(9, 10)
  dbf.write('NAME', 32)
  dbf[43] = 67
  dbf[48] = 8
  dbf[64] = 13
  dbf.write(' Station ', 65)
  dbf[74] = 26
  await upload(page, 'survey.ZIP', zipSync({
    'places/map.SHP': shp, 'places/MAP.dbf': dbf, 'places/map.cpg': strToU8('UTF-8'),
    'places/map.PRJ': strToU8('EPSG:3857'), 'unrelated/map.dbf': new Uint8Array(0),
  }))
  await expect(page.locator('#count')).toHaveText('1 feature')
  await page.locator('#features').click()
  await page.locator('#results button').click()
  await expect(page.locator('.leaflet-popup')).toContainText('Station')
  await expect(page.locator('.leaflet-popup')).toContainText('20.000000, 10.000000')
})

test('malformed and unsupported imports leave the open map intact', async ({ page }) => {
  await page.locator('#sample').click()
  await expect(page.locator('#count')).toHaveText('6 features')
  for (const [name, input] of [
    ['broken.zip', zipSync({ 'readme.txt': strToU8('missing') })],
    ['broken.gpx', '<!DOCTYPE gpx><gpx/>'], ['broken.geojson', '{bad'],
    ['bad-shp.zip', zipSync({ 'sample.shp': strToU8('broken') })],
  ]) {
    await upload(page, name, input)
    await expect(page.locator('#notice')).toBeVisible()
    await expect(page.locator('#notice')).not.toContainText('Opening')
    await expect(page.locator('#count')).toHaveText('6 features')
    await page.locator('#notice button').click()
  }
})

test('add a point, merge an archive and download the draft before applying', async ({ page }) => {
  const doc = name => '<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Style id="red"/>' +
    '<Placemark><name>' + name + '</name><styleUrl>#red</styleUrl>' +
    '<Point><coordinates>29,41</coordinates></Point></Placemark></Document></kml>'
  await upload(page, 'home.kml', doc('Home'))
  await page.locator('#edit').click()
  await page.locator('#add-row').click()
  const rows = page.locator('#edit-rows tr')
  await expect(rows).toHaveCount(2)
  await rows.nth(1).locator('input').fill('Pier')
  await page.locator('#vertices input').first().fill('27.25')
  await page.locator('#vertices input').nth(1).fill('40.5')
  const importPicker = page.locator('#import-picker')
  await importPicker.setInputFiles({ name: 'bad.kml', mimeType: 'text/xml', buffer: Buffer.from('<bad/>') })
  await expect(page.locator('#editor [role=alert]')).toBeVisible()
  await expect(rows).toHaveCount(2)
  await importPicker.setInputFiles({ name: 'both.zip', mimeType: 'application/zip',
    buffer: Buffer.from(zipSync({ 'two.kml': strToU8(doc('Second')), 'walk.gpx': strToU8(gpx) })) })
  await page.locator('#archive select').selectOption('two.kml')
  await page.locator('#archive .primary').click()
  await expect(rows).toHaveCount(3)
  await expect(rows.last().locator('input')).toHaveValue('Second')
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#export-draft').click()])
  expect(download.suggestedFilename()).toBe('home.geojson')
  const content = await readFile(await download.path(), 'utf8')
  const { features } = JSON.parse(content)
  expect(features.map(feature => feature.properties.name)).toEqual(['Home', 'Pier', 'Second'])
  expect(features[1].geometry.coordinates).toEqual([27.25, 40.5])
  await expect(page.locator('#count')).toHaveText('1 feature')
  await page.locator('#apply').click()
  await expect(page.locator('#count')).toHaveText('3 features')
  await page.locator('#edit').click()
  await page.locator('#reset').click()
  await expect(rows).toHaveCount(1)
})

test('edits nested GeoJSON from a public URL and preserves untouched data', async ({ page }) => {
  const bbox = [10, 20, 16, 27]
  const ring = [[10, 20, 8], [16, 20, 8], [10, 27, 8], [10, 20, 8]]
  const holes = [[11, 21], [11, 22], [12, 21], [11, 21]]
  const properties = { name: 'Area', category: { zone: 2, active: false }, tags: [1, null, 'a'] }
  const untouched = { type: 'Feature', id: 0, geometry: null, properties: null }
  const lines = { type: 'MultiLineString', coordinates: [[[11, 22], [13, 21]], [[13, 21], [14, 20]]] }
  const points = { type: 'MultiPoint', bbox, coordinates: [[10, 20], [16, 27]] }
  const input = {
    type: 'FeatureCollection', bbox, source: 'survey', features: [
      untouched,
      { type: 'Feature', properties, bbox, id: 'area-4', geometry: {
        type: 'GeometryCollection', bbox,
        geometries: [{ type: 'MultiPolygon', bbox, coordinates: [[ring, holes]] }, lines, points],
      } },
    ],
  }
  await page.route('https://example.org/survey', route => route.fulfill({
    headers: { 'access-control-allow-origin': '*' }, contentType: 'application/geo+json', body: JSON.stringify(input),
  }))
  await page.locator('#from-url').click()
  await page.locator('input[type=url]').fill('https://example.org/survey')
  await page.locator('input[type=url]').press('Enter')
  await expect(page.locator('#filename')).toHaveText('survey.geojson')
  await expect(page.locator('#notice')).toContainText('Skipped 1')
  await page.locator('#edit').click()
  await expect(page.locator('#vertices tr')).toHaveCount(12)
  await page.locator('#vertices [aria-label="Lon 1"]').fill('9.5')
  await page.locator('#apply').click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#download').click()])
  const result = JSON.parse(await readFile(await download.path(), 'utf8'))
  const edited = [[9.5, 20, 8], ring[1], ring[2], [9.5, 20, 8]]
  expect(result).toEqual({
    type: 'FeatureCollection', source: 'survey', features: [
      untouched,
      { type: 'Feature', properties, id: 'area-4', geometry: {
        type: 'GeometryCollection',
        geometries: [{ type: 'MultiPolygon', coordinates: [[edited, holes]] }, lines, points],
      } },
    ],
  })
})

test('edits typed properties without converting them to text', async ({ page }) => {
  await upload(page, 'data.json', JSON.stringify({ ...feature, id: 101 }))
  await page.locator('#features').click()
  await page.locator('#results button').click()
  await page.locator('.leaflet-popup button').click()
  await page.locator('#properties summary').click()
  const attributes = page.locator('#properties [name=attributes]')
  await attributes.fill('[]')
  await page.locator('#properties .primary').click()
  await expect(page.locator('#properties [role=alert]')).toBeVisible()
  const values = { valid: true, count: 5, tags: ['blue', null], nested: { note: '<b>Hi</b>' } }
  await attributes.fill(JSON.stringify(values))
  await page.locator('#properties .primary').click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#download').click()])
  const result = JSON.parse(await readFile(await download.path(), 'utf8'))
  expect(result.features).toEqual([{ ...feature, id: 101, properties: { ...values, name: feature.properties.name } }])
})

test('rejects malformed geometry and out-of-range coordinates without replacing the map', async ({ page }) => {
  await upload(page, 'ok.geojson', JSON.stringify(feature))
  await expect(page.locator('#filename')).toHaveText('ok.geojson')
  for (const bad of [
    { type: 'Point', coordinates: [0, '4'] },
    { type: 'Point', coordinates: [0, 91] },
    { type: 'LineString', coordinates: [[1, 2]] },
    { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1]]] },
    { type: 'FeatureCollection', features: [point] },
  ]) {
    await upload(page, 'broken.geojson', JSON.stringify(bad))
    await expect(page.locator('#notice')).toContainText('Invalid GeoJSON')
    await expect(page.locator('#filename')).toHaveText('ok.geojson')
    await page.locator('#notice button').click()
  }
})
