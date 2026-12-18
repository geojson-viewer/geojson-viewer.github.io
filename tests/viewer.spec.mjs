import { test, expect } from './runners/test.mjs'
import { strToU8, zipSync } from 'fflate'

const point = '<Point><coordinates>28.12,41.23,3</coordinates></Point>'
const doc = body => '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>' + body + '</Document></kml>'
const place = (name, body = point) => '<Placemark><name>' + name + '</name>' + body + '</Placemark>'
const file = (content, name = 'local.kml') => ({
  name, mimeType: 'application/octet-stream', buffer: Buffer.from(content),
})
const kmz = entries => file(zipSync(entries), 'local.KMZ')

async function load(page, input) {
  await page.locator('#picker').setInputFiles(input)
}

async function drawing(canvas) {
  return canvas.evaluate(async element => {
    // Leaflet repaints on the next frame. Compare visible pixel positions,
    // independent of how each engine compresses PNG data.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const { width, height } = element
    const { data } = element.getContext('2d').getImageData(0, 0, width, height)
    let pixels = 0
    let hash = 0
    for (let i = 3; i < data.length; i += 4) {
      if (data[i]) {
        pixels++
        hash = Math.imul(hash, 31) + i
      }
    }
    return { width, height, pixels, hash }
  })
}
async function noTiles(page) {
  await page.locator('#drop .privacy').click()
  await page.locator('#preference').selectOption('none')
  await page.locator('#privacy .primary').click()
}

test.beforeEach(async ({ page }) => {
  // The serviceWorkers option was added after the oldest supported runner.
  // Keep tile mocks effective even when that runner ignores the option.
  await page.addInitScript(() => { delete Navigator.prototype.serviceWorker })
  await page.route('https://**/*', route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
  }))
  await page.goto('/')
  // WebKit 15.4 can finish navigation before the module binds the picker.
  // setInputFiles works on hidden elements and does not wait for a handler.
  await expect(page.locator('#drop .privacy')).toBeEnabled()
})

test('sample, popup, zoom, provider changes, close and reopen', async ({ page }) => {
  await page.locator('#sample').click()
  await expect(page.locator('#count')).toHaveText('6 features')
  // Isolated containers can start in offline mode. Request the mocked layer explicitly.
  await page.locator('#layers').click()
  await page.locator('[data-layer="street"]').click()
  await expect(page.locator('.leaflet-tile-loaded').first()).toHaveAttribute('src', /tile.openstreetmap.org/)
  await page.locator('#features').click()
  await page.locator('#list-panel input').fill('gulhane')
  await expect(page.locator('#results')).toContainText('Gülhane Park')
  await page.locator('#list-panel input').fill('GaLAtA')
  await expect(page.locator('#results button')).toHaveCount(1)
  await page.locator('#results button').click()
  await expect(page.locator('.leaflet-popup')).toContainText('Beyoğlu')
  await expect(page.locator('.leaflet-popup')).toContainText('41.025600, 28.974100')
  const canvas = page.locator('#map canvas')
  const before = await drawing(canvas)
  expect(before.pixels).toBeGreaterThan(0)
  await page.locator('#layers').click()
  await page.locator('[data-layer="terrain"]').click()
  await expect(page.locator('.leaflet-tile-loaded').first()).toHaveAttribute('src', /tile.opentopomap.org/)
  await expect(page.locator('.leaflet-control-attribution')).toContainText('OpenTopoMap')
  await expect(page.locator('.leaflet-popup')).toBeVisible()
  expect(await drawing(canvas)).toEqual(before)
  await page.locator('#layers').click()
  await page.locator('[data-layer="none"]').click()
  await expect(page.locator('.leaflet-tile')).toHaveCount(0)
  await expect(page.locator('.leaflet-control-attribution')).toBeEmpty()
  await expect(canvas).toBeVisible()
  await page.locator('.fit').click()
  await expect(page.locator('.leaflet-popup')).toHaveCount(0)
  await page.locator('.leaflet-control-zoom-in').click()
  await page.locator('#close').click()
  await expect(page.locator('#landing')).toBeVisible()
  await expect(canvas).toHaveCount(0)
  await page.locator('#sample').click()
  await expect(page.locator('#map canvas')).toHaveCount(1)
  await expect(page.locator('#provider')).toHaveValue('none')
})

test('no basemap, no outbound data, no remote KML resources or active HTML', async ({ page }) => {
  const requests = []
  page.on('request', request => requests.push(request))
  await noTiles(page)
  const markup = '<![CDATA[<img src="https://example.org/private.png" onerror="alert(1)">]]>'
  const kml = doc('<NetworkLink><Link><href>https://example.org/secret.kml</href></Link></NetworkLink>' +
    place('Private name', '<description>' + markup + '</description>' +
      '<Style><IconStyle><Icon><href>https://example.org/icon.png</href></Icon></IconStyle></Style>' + point))
  await load(page, file(kml, 'private.kml'))
  await expect(page.locator('#map canvas')).toBeVisible({ timeout: 15000 })
  await expect(page.locator('#count')).toHaveText('1 feature')
  await expect(page.locator('#provider')).toHaveValue('none')
  await expect(page.locator('#map .leaflet-tile')).toHaveCount(0)
  await expect(page.locator('#map .leaflet-control-attribution')).toBeEmpty()
  await page.locator('#features').click()
  await page.locator('#results button').click()
  await expect(page.locator('.leaflet-popup')).toContainText('<img src=')
  await expect(page.locator('.leaflet-popup img')).toHaveCount(0)
  // Older WebKit reports reads of local blob: URLs as requests.
  const outbound = requests.filter(r =>
    r.method() !== 'GET' || r.postData() || new URL(r.url()).origin !== new URL(page.url()).origin)
  expect(outbound.map(r => [r.method(), r.url().slice(0, 150)])).toEqual([])
  for (const request of requests) expect(request.url()).not.toContain('private')
  await page.locator('#close').click()
  expect(await page.locator('body').textContent()).not.toContain('Private name')
})

test('KMZ selects doc.kml, falls back to a nested file, handles uppercase extensions', async ({ page }) => {
  await noTiles(page)
  await load(page, kmz({
    'files/other.kml': strToU8('unreadable'),
    'doc.kml': strToU8(doc(place('İzmir'))),
    'files/photo.jpg': new Uint8Array(1024),
  }))
  await page.locator('#features').click()
  await expect(page.locator('#results')).toContainText('İzmir')
  await load(page, kmz({ 'files/MAP.KML': strToU8(doc(place('Manisa') + place('Bursa'))) }))
  await expect(page.locator('#count')).toHaveText('2 features')
  await page.locator('#features').click()
  await expect(page.locator('#results')).toContainText('Manisa')
})

test('invalid input leaves the previous file open', async ({ page }) => {
  await noTiles(page)
  await load(page, file(doc(place('Keep me'))))
  await expect(page.locator('#viewer')).toBeVisible()
  for (const [input, message] of [
    [file(''), 'empty'],
    [file('anything', 'notes.txt'), '.kml or .kmz'],
    [file('<kml>'), '(KML)'],
    [file('<!DOCTYPE kml><kml/>'), 'DOCTYPE'],
    [file(doc(place('Bad point', '<Point><coordinates>5,99</coordinates></Point>'))), 'No mappable'],
    [file('broken', 'bad.kmz'), 'damaged'],
    [kmz({ 'other.txt': strToU8('no kml') }), 'missing a KML document'],
  ]) {
    await load(page, input)
    await expect(page.locator('#notice')).toContainText(message)
    await expect(page.locator('#filename')).toHaveText('local.kml')
    await expect(page.locator('#map canvas')).toBeVisible()
  }
  await page.locator('#notice button').click()
  await expect(page.locator('#notice')).toBeHidden()
})

test('drag and drop a prefixed document with a track and skip invalid geometry', async ({ page }) => {
  await noTiles(page)
  const xml = `<k:kml xmlns:k="http://www.opengis.net/kml/2.2" xmlns:gx="http://www.google.com/kml/ext/2.2">
    <k:Folder><k:Placemark><k:name>Trail</k:name>
      <gx:MultiTrack><gx:Track><gx:coord>30 40 0</gx:coord><gx:coord>31 41 0</gx:coord></gx:Track></gx:MultiTrack>
    </k:Placemark><k:Placemark><k:Point><k:coordinates>,2</k:coordinates></k:Point></k:Placemark></k:Folder>
  </k:kml>`
  await page.evaluate(text => {
    const track = new File([text], 'track.kml')
    const transfer = new DataTransfer()
    // Windows WebKit 18 exposes no writable item list on synthetic transfers.
    // Exercise its files-only path with the same File and DOM events.
    const data = transfer.items?.add ? transfer : { files: [track], types: [] }
    if (data === transfer) transfer.items.add(track)
    // Older WebKit does not retain the DataTransfer across protocol calls.
    for (const type of ['dragover', 'drop']) {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'dataTransfer', { value: data })
      document.querySelector('#drop').dispatchEvent(event)
      if (type === 'dragover' && document.querySelector('#drag-overlay').hidden) {
        throw Error('Missing file drop indicator for ' + JSON.stringify([data.types, data.files.length]))
      }
    }
  }, xml)
  await expect(page.locator('#drag-overlay')).toBeHidden()
  await expect(page.locator('#notice')).toContainText('Skipped 1')
  await expect(page.locator('#count')).toHaveText('1 feature')
  await page.locator('#features').click()
  await expect(page.locator('#results')).toContainText('LineString')
})

test('nested geometry, polygon holes, style references and schema fields', async ({ page }) => {
  const xml = doc(`<Style id="road"><LineStyle><color>ff1122cc</color><width>5</width></LineStyle></Style>
    <StyleMap id="style"><Pair><key>normal</key><styleUrl>#road</styleUrl></Pair></StyleMap>
    <Placemark><styleUrl>#style</styleUrl>
      <ExtendedData><SchemaData><SimpleData name="Elevation">820 m</SimpleData></SchemaData></ExtendedData>
      <MultiGeometry>
        <Polygon>
          <outerBoundaryIs><LinearRing><coordinates>0,0 1,0 1,1 0,0</coordinates></LinearRing></outerBoundaryIs>
          <innerBoundaryIs><LinearRing><coordinates>0.5,0.1 0.6,0.1 0.6,0.2 0.5,0.1</coordinates></LinearRing></innerBoundaryIs>
        </Polygon>
        <MultiGeometry><LineString><coordinates>1,2 3,4</coordinates></LineString></MultiGeometry>
      </MultiGeometry>
    </Placemark>`)
  const result = await page.evaluate(async text =>
    (await import('/src/geojson.js')).readFile(new File([text], 'styled.kml')), xml)
  expect(result.skipped).toBe(0)
  const feature = result.features[0]
  expect(feature.name).toBe('GeometryCollection 1')
  expect(feature.fields).toContainEqual(['Elevation', '820 m'])
  expect(feature.shapes[0].points).toHaveLength(2)
  expect(feature.shapes[1].points).toEqual([[2, 1], [4, 3]])
  expect(feature.style.line).toEqual({ hex: '#cc2211', opacity: 1 })
  expect(feature.style.width).toBe(5)
})

test('provider failures leave the geometry usable', async ({ page }) => {
  await page.route('https://**/*', route => route.abort())
  await load(page, file(doc(place('Hill'))))
  await expect(page.locator('#count')).toHaveText('1 feature')
  await page.locator('#layers').click()
  await page.locator('[data-layer="street"]').click()
  await expect(page.locator('#tile-error')).toBeVisible()
  await page.locator('#layers').click()
  await page.locator('[data-layer="none"]').click()
  await expect(page.locator('#tile-error')).toBeHidden()
  await page.locator('#features').click()
  await page.locator('#results button').click()
  await expect(page.locator('.leaflet-popup')).toContainText('Hill')
})

test('plain GeoJSON and KML can exceed 25 MiB and unsafe KMZ expansion is rejected', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { readFile } = await import('/src/geojson.js')
    const geojson = await readFile(new File([' '.repeat(26 * 1024 * 1024),
      '{"type":"Point","coordinates":[1,2]}'], 'large.geojson'))
    const padding = ('<!--' + ' '.repeat(1024 * 1024) + '-->').repeat(26)
    const data = await readFile(new File(['<kml>', padding,
      '<Placemark><Point><coordinates>1,2</coordinates></Point></Placemark></kml>'], 'large.kml'))
    return [geojson.features.length, data.features.length]
  })
  expect(result).toEqual([1, 1])
  const archive = zipSync({ 'doc.kml': strToU8(doc(place('safe'))) }, { level: 0 })
  // Declare a giant output in the central directory without allocating it.
  const directory = archive.length - 22 - 46 - 'doc.kml'.length
  const view = new DataView(archive.buffer)
  expect(view.getUint32(directory, true)).toBe(0x02014b50)
  view.setUint32(directory + 24, 0x20000000, true)
  await load(page, file(archive, 'large.kmz'))
  await expect(page.locator('#notice')).toContainText('extraction limit')
  await expect(page.locator('#viewer')).toBeHidden()
})

test('large feature lists page results and search beyond the first page', async ({ page }) => {
  await noTiles(page)
  const places = Array.from({ length: 115 }, (_, i) => place('Feature ' + i))
  await load(page, file(doc(places.join(''))))
  await page.locator('#features').click()
  await expect(page.locator('#results button:has-text("Feature 114")')).toHaveCount(0)
  await page.locator('#results button:has-text("Show more")').click()
  await expect(page.locator('#results button:has-text("Feature 114")')).toHaveCount(1)
  await page.locator('#list-panel input').fill('No matches')
  await expect(page.locator('#results')).toHaveText('No matching features.')
  await page.locator('#list-panel input').fill('114')
  await page.locator('#results button').click()
  await expect(page.locator('.leaflet-popup')).toContainText('Feature 114')
})
