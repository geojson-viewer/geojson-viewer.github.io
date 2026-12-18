import { readdir } from 'node:fs/promises'
import { test, expect } from './runners/test.mjs'
import { strToU8, zipSync } from 'fflate'
import { once } from 'node:events'
import { createSiteServer } from '../tools/serve.mjs'

test('metadata and install assets use the published site URL', async ({ page, request }) => {
  const origin = 'https://geojson-viewer.github.io/'
  await page.goto('/')
  await expect(page).toHaveTitle(/^GeoJSON Viewer Online/)
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', origin)
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', origin)
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', origin + 'og.png')
  const app = JSON.parse(await page.locator('#app-schema').textContent())
  expect(app['@type']).toBe('WebApplication')
  expect(app.url).toBe(origin)
  const faq = JSON.parse(await page.locator('#faq-schema').textContent())
  expect(faq['@type']).toBe('FAQPage')
  expect(faq.mainEntity).toHaveLength(5)
  const visible = await page.locator('#faq details').evaluateAll(items =>
    items.map(item => [item.querySelector('summary').textContent, item.querySelector('p').textContent]))
  expect(faq.mainEntity.map(q => [q.name, q.acceptedAnswer.text])).toEqual(visible)
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', origin + 'og.png')
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/assets/logo.svg')
  const manifest = await (await request.get('/manifest.webmanifest')).json()
  expect(manifest.start_url).toBe('/')
  for (const [url, width, height] of [
    ...manifest.icons.map(icon => [icon.src, ...icon.sizes.split('x').map(Number)]),
    ['/icons/apple-touch-180.png', 180, 180], ['/og.png', 1200, 630], ['/assets/logo.png', 1024, 1024],
  ]) {
    const image = await (await request.get(url)).body()
    expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([width, height])
  }
})

test('sitemap and robots are readable at the exact submitted URLs', async ({ page, request, baseURL }) => {
  const canonical = 'https://geojson-viewer.github.io/'
  const base = process.env.CHECK_PUBLISHED === '1' ? canonical : new URL('/', baseURL).href
  const read = async (path, mime) => {
    const response = await request.get(base + path)
    expect(response.status()).toBe(200)
    expect(response.url()).toBe(base + path)
    expect(response.headers()['content-type']).toMatch(mime)
    return response.text()
  }
  const keys = (await readdir('dist')).filter(file => /^[a-f0-9]{32}\.txt$/.test(file))
  expect(keys).toHaveLength(1)
  expect(await read(keys[0], /^text\/plain\b/i)).toBe(keys[0].slice(0, -4))
  const robots = await read('robots.txt', /^text\/plain\b/i)
  expect(robots).toContain('Sitemap: ' + canonical + 'sitemap.xml')
  expect(robots).not.toMatch(/^Disallow:\s*\//im)
  const xml = await read('sitemap.xml', /^(?:application|text)\/xml\b/i)
  const urls = await page.evaluate(source => {
    const document = new DOMParser().parseFromString(source, 'application/xml')
    const root = document.documentElement
    const ns = 'http://www.sitemaps.org/schemas/sitemap/0.9'
    if (root.localName !== 'urlset' || root.namespaceURI !== ns) throw Error('Invalid XML sitemap')
    return Array.from(root.children, url => {
      if (url.localName !== 'url' || url.namespaceURI !== ns) throw Error('Invalid URL entry')
      const loc = url.getElementsByTagNameNS(ns, 'loc')
      if (loc.length !== 1) throw Error('Expected one loc per URL')
      return loc[0].textContent.trim()
    })
  }, xml)
  const snapshot = JSON.parse(await read('indexnow.json', /^application\/json\b/i))
  expect(Object.keys(snapshot).sort()).toEqual([...urls].sort())
  expect(urls).toContain(canonical)
  expect(urls.length).toBeGreaterThanOrEqual(35)
  expect(new Set(urls).size).toBe(urls.length)
  expect(urls.every(url => url.startsWith(canonical))).toBeTruthy()
  const response = await page.goto(base)
  expect(response.status()).toBe(200)
  expect(response.request().redirectedFrom()).toBeNull()
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical)
  await expect(page.locator('link[hreflang="x-default"]')).toHaveAttribute('href', canonical)
  await expect(page.locator('link[hreflang="tr"]')).toHaveAttribute('href', canonical + 'tr/')
  await expect(page.locator('meta[name="google-site-verification"]')).toHaveAttribute('content', /\S+/)
})

test('desktop and phone layouts keep map controls and sponsor placement accessible', async ({ page }) => {
  // Repeated phone/desktop resizes should not race smooth scrolling in WebKit.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const mapStyles = page.locator('link[href^="/vendor/leaflet.css?v="], link[href^="/src/map/viewer.css?v="]')
  await expect(mapStyles).toHaveCount(0)
  await expect(page.locator('link[rel=preload][href="/assets/map.svg"]')).toHaveCount(1)
  await page.locator('#drop .privacy').click()
  await page.locator('#preference').selectOption('none')
  await page.locator('#privacy .primary').click()
  for (const width of [2560, 1920, 1440, 980, 768, 390, 320]) {
    const height = width === 2560 ? 1440 : 800
    await page.setViewportSize({ width, height })
    const layout = await page.locator('.layout').boundingBox()
    expect(layout.x).toBe(0)
    expect(layout.width).toBe(width)
    const partner = await page.locator('.partner-card').boundingBox()
    const placements = await page.locator('#partners').boundingBox()
    expect(placements.y).toBeGreaterThanOrEqual(partner.y + partner.height)
    const drop = await page.locator('#drop').boundingBox()
    if (width > 920) expect(partner.x).toBeGreaterThan(drop.x + drop.width)
    else expect(partner.y).toBeGreaterThan(drop.y + drop.height)
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width)
    await page.locator('#sample').click()
    await expect(page.locator('#viewer')).toBeVisible({ timeout: 15000 })
    await expect(mapStyles).toHaveCount(2)
    const map = await page.locator('#map').boundingBox()
    const sidebar = await page.locator('aside').boundingBox()
    expect(map.x).toBe(0)
    expect(map.width).toBeCloseTo(width > 920 ? sidebar.x : width, 0)
    expect(map.y + map.height).toBeCloseTo(height, 0)
    const provider = await page.locator('.provider').boundingBox()
    const features = await page.locator('#features').boundingBox()
    expect(features.x + features.width).toBeLessThan(provider.x)
    const fit = await page.locator('.fit').boundingBox()
    const zoom = await page.locator('.leaflet-control-zoom').boundingBox()
    expect(fit.y + fit.height).toBeLessThan(zoom.y)
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width)
    await page.locator('#close').click()
  }
})

test('theme, FAQ and sponsorship email work without exposing the address before opening', async ({ page }) => {
  await page.goto('/')
  await page.locator('.theme').click()
  await page.reload()
  await expect(page.locator('.theme')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('summary').first().click()
  await expect(page.locator('details p').first()).toBeVisible()
  const email = ['ramazan', '@', 'ramazansancar', '.', 'com', '.', 'tr'].join('')
  const inquiry = page.locator('#inquire')
  await expect(page.locator('.partner-card .partner-rate')).toHaveText('$19 / month')
  await expect(page.locator('a[href*="/issues/new"], a[href^="mailto:"]')).toHaveCount(0)
  expect(await page.content()).not.toContain(email)
  await page.setViewportSize({ width: 320, height: 690 })
  await page.locator('.partner-card').click()
  await expect(page.locator('#sponsor')).toBeVisible()
  await expect(page.locator('#sponsor .partner-rate')).toHaveText('$19 / month')
  await expect(inquiry).toHaveText(email)
  await page.evaluate(() => document.fonts.ready.then(() => true))
  const contact = await inquiry.boundingBox()
  expect(contact.x + contact.width).toBeLessThanOrEqual(320)
  expect(contact.height).toBeLessThanOrEqual(48)
  await expect(inquiry).toHaveAttribute('href', 'mailto:' + email + '?subject=Advertising%20on%20GeoJSON%20Viewer')
  await page.keyboard.press('Escape')
  await expect(page.locator('#sponsor')).toBeHidden()
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0)
  await expect(inquiry).toHaveText('')
})

test('BeniTanı preserves the campaign and attributes each click to the page language', async ({ page }) => {
  const link = page.locator('#partners a[href^="https://benitaniapp.com/"]')
  const campaign = 'https://benitaniapp.com/download?utm_source=geojson-viewer.github.io&utm_medium=banner&utm_campaign=right_banner'
  for (const lang of ['en', 'de', 'ru', 'ja', 'tr']) {
    await page.goto(lang === 'en' ? '/' : '/' + lang + '/')
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute('content', 'strict-origin-when-cross-origin')
    await expect(link).toHaveAttribute('href', campaign + '&utm_content=' + lang + '--right-banner')
    await expect(link).toHaveAttribute('rel', 'sponsored nofollow noopener')
    await expect(link).toHaveAttribute('target', '_blank')
  }
  await expect(page.locator('.partner-card .partner-rate')).toHaveText('$19 / ay')
  const logo = link.locator('img')
  await expect(logo).toHaveAttribute('alt', 'BeniTanı')
  await expect(logo).toHaveAttribute('src', '/banners/benitani.png')
  await logo.evaluate(image => image.decode())
  await expect(logo).toBeVisible()
  const ratio = await logo.evaluate(image => image.width / image.height)
  expect(ratio).toBeCloseTo(741 / 239, 1)
})

test('configured banners use local images and the contact is assembled on demand', async ({ page }) => {
  await page.route('**/src/sponsors.js?v=*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `export const emailParts = ['sample', '@', 'example.org']
      export const banners = [
        {name: 'Demo', image: 'example.png', url: 'https://example.org/'},
        {name: 'Bad', image: 'https://example.org/external.png', url: 'javascript:alert(1)'}
      ]`,
  }))
  await page.route('**/banners/example.png', route => route.fulfill({ path: 'dist/icons/icon-192.png' }))
  await page.goto('/')
  await expect(page.locator('#partners a')).toHaveCount(1)
  await expect(page.locator('#partners a')).toHaveAttribute('href', 'https://example.org/')
  await expect(page.locator('#partners a')).toHaveAttribute('rel', 'sponsored nofollow noopener noreferrer')
  await expect(page.locator('#partners img')).toHaveAttribute('src', '/banners/example.png')
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0)
  await page.locator('.partner-card').click()
  await expect(page.locator('#inquire')).toHaveAttribute('href', 'mailto:sample@example.org?subject=Advertising%20on%20GeoJSON%20Viewer')
})

test('scheduled banners expire in open and resumed tabs while ongoing placements stay visible', async ({ page }) => {
  // These runners include Playwright releases from before page.clock.
  await page.addInitScript(() => {
    window.viewerTime = Date.parse('2026-12-31T21:00:00Z')
    Date.now = () => window.viewerTime
  })
  const fixtures = [
    { name: 'Ongoing' },
    { name: 'Empty', expiresAt: '' },
    { name: 'Unset', expiresAt: null },
    { name: 'Past', expiresAt: '2026-12-31T20:59:59Z' },
    { name: 'Boundary', expiresAt: '2027-01-01T00:00:00+03:00' },
    { name: 'Soon', expiresAt: '2026-12-31T21:00:00.100Z' },
    { name: 'Long', expiresAt: '2027-02-01T00:00+03:00' },
    { name: 'Invalid', expiresAt: 'typo' },
    { name: 'Local', expiresAt: '2027-02-01T00:00:00' },
  ].map(entry => ({ ...entry, image: entry.name + '.png', url: 'https://example.org/' }))
  await page.route('**/src/sponsors.js?v=*', route => route.fulfill({
    contentType: 'text/javascript',
    body: 'export const emailParts = []; export const banners = ' + JSON.stringify(fixtures),
  }))
  const requested = []
  await page.route('**/banners/*.png', route => {
    requested.push(route.request().url().split('/').pop())
    return route.fulfill({ path: 'dist/icons/icon-192.png' })
  })
  await page.goto('/')
  const images = page.locator('#partners img')
  await expect(images).toHaveCount(5)
  expect(requested.sort()).toEqual(['Empty.png', 'Long.png', 'Ongoing.png', 'Soon.png', 'Unset.png'])
  await page.evaluate(() => { window.viewerTime += 100 })
  await expect(images).toHaveCount(4)
  await expect(page.locator('#partners img[alt="Soon"]')).toHaveCount(0)
  await page.evaluate(() => {
    window.viewerTime = Date.parse('2027-01-31T21:00:00Z')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(images).toHaveCount(3)
  await expect(page.locator('#partners img[alt="Long"]')).toHaveCount(0)
})

test.describe('offline viewer', () => {
  test.use({ serviceWorkers: 'allow' })
  test('loads the offline shell and a KMZ without the origin server', async ({ page, browser, browserName }) => {
    // Some browser protocols block navigation before a service worker can
    // respond in offline mode. Shut down a dedicated origin instead.
    const server = createSiteServer().listen(0, '127.0.0.1')
    await once(server, 'listening')
    const origin = 'http://127.0.0.1:' + server.address().port
    let query
    try {
      await page.goto(origin)
      query = new URL(await page.locator('script[type=module]').getAttribute('src'), origin).search
      expect(query).toMatch(/^\?v=[a-f0-9]{16}$/)
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready
        if (!navigator.serviceWorker.controller) {
          await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }))
        }
      })
      // Stale HTML must not hide a new release, and an unknown asset version
      // must reach the network instead of returning this worker's cached JS.
      const requests = []
      server.on('request', request => requests.push(request.url))
      const online = await page.evaluate(async () => {
        const cache = await caches.open((await caches.keys())[0])
        await cache.put('/tr/', new Response('stale'))
        const html = await (await fetch('/tr/?private=1')).text()
        await fetch('/src/app.js?v=other-release')
        return html
      })
      expect(online).toContain('/src/app.js' + query)
      expect(requests).toContain('/tr/')
      expect(requests).toContain('/src/app.js?v=other-release')
    } finally {
      // Also close speculative browser sockets that have sent no request.
      await new Promise(resolve => {
        server.close(resolve)
        server.closeAllConnections()
      })
    }
    // The host network can still be online even though this origin is down.
    if (browserName === 'firefox' && [99, 107].includes(parseInt(browser.version(), 10))) {
      // Playwright's Firefox 99 and 107 serve controlled fetches but bypass the
      // worker for new navigations. Verify the shell and lazy imports in-tab.
      const shell = await page.evaluate(async () => (await fetch('/?offline')).text())
      expect(shell).toContain('src="/src/app.js' + query + '"')
      await page.locator('#drop .privacy').click()
      await page.locator('#preference').selectOption('none')
      await page.locator('#privacy .primary').click()
    } else {
      await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { value: false }))
      await Promise.all([
        page.waitForURL(origin + '/?offline'),
        page.evaluate(() => { location.href = '/?offline' }),
      ])
    }
    // The picker exists in the HTML before the cached module graph has run.
    // Wait for the offline application to bind its handlers and choose the layer.
    await expect(page.locator('#provider')).toHaveValue('none', { timeout: 15000 })
    const xml = '<kml><Placemark><Point><coordinates>30,40</coordinates></Point></Placemark></kml>'
    await page.locator('#picker').setInputFiles({
      name: 'offline.kmz', mimeType: 'application/octet-stream',
      buffer: Buffer.from(zipSync({ 'doc.kml': strToU8(xml) })),
    })
    await expect(page.locator('#count')).toHaveText('1 feature', { timeout: 15000 })
    await expect(page.locator('#provider')).toHaveValue('none')
    await expect(page.locator('#map canvas')).toBeVisible()
    const urls = await page.evaluate(async () => {
      const cache = await caches.open((await caches.keys())[0])
      return (await cache.keys()).map(request => request.url)
    })
    expect(urls.length).toBeGreaterThan(10)
    expect(urls).toContain(origin + '/src/app.js' + query)
    for (const url of urls) {
      const asset = new URL(url)
      expect(asset.origin).toBe(origin)
      expect(asset.search).toBe(/\.(css|js)$/.test(asset.pathname) ? query : '')
      expect(url).not.toContain('offline.kmz')
    }
  })
})

test('privacy settings expand at the bottom without blocking the page or saving a draft', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '0' })
    Object.defineProperty(navigator, 'globalPrivacyControl', { value: false })
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/tr/')
  const card = page.locator('#consent-banner')
  const customize = card.locator('.privacy')
  const panel = card.locator('#privacy')
  await expect(customize).toBeVisible()
  const compact = await card.boundingBox()
  await customize.click()
  await expect(panel).toBeVisible()
  await expect(customize).toBeHidden()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  const expanded = await card.boundingBox()
  expect(expanded.height).toBeGreaterThan(compact.height)
  expect(expanded.y + expanded.height).toBeCloseTo(compact.y + compact.height, 0)
  await page.locator('#analytics').uncheck()
  await page.locator('#preference').selectOption('none')
  await page.locator('.theme').click()
  await expect(page.locator('.theme')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(customize).toBeVisible()
  await expect(panel).toBeHidden()
  expect(await page.evaluate(() => localStorage.getItem('analytics'))).toBeNull()
  await customize.click()
  expect(await page.locator('#analytics').isChecked()).toBe(true)
  expect(await page.locator('#preference').inputValue()).toBe(await page.locator('#provider').inputValue())
  await page.setViewportSize({ width: 320, height: 480 })
  const bounds = await card.boundingBox()
  expect(bounds.x).toBeGreaterThanOrEqual(0)
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(320)
  expect(bounds.y).toBeGreaterThanOrEqual(0)
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(480)
  expect(await card.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  await page.locator('#analytics').uncheck()
  await page.locator('#privacy-apply').click()
  await expect(card).toBeHidden()
  await page.locator('footer .privacy').click()
  await expect(panel).toBeVisible()
  await page.locator('#analytics').check()
  await page.locator('#consent-close').click()
  await expect(card).toBeHidden()
  expect(await page.evaluate(() => localStorage.getItem('analytics'))).toBe('deny')
})

test('Umami requires a decision and remembers a separate replay preference', async ({ page }) => {
  const loaded = []
  await page.addInitScript(() => {
    delete Navigator.prototype.serviceWorker
    Object.defineProperty(navigator, 'doNotTrack', { value: '0' })
    Object.defineProperty(navigator, 'globalPrivacyControl', { value: false })
  })
  // Intercept the production origin and all script traffic locally.
  await page.route('https://**/*', route => {
    const { hostname, pathname } = new URL(route.request().url())
    if (hostname === 's.benitaniapp.com') {
      loaded.push(pathname)
      return route.fulfill({ contentType: 'application/javascript', body: '/* local test */' })
    }
    if (hostname !== 'geojson-viewer.github.io') return route.abort()
    return route.fulfill({ path: 'dist' + (pathname === '/' ? '/index.html' : pathname) })
  })
  await page.goto('https://geojson-viewer.github.io/')
  const card = page.locator('#consent-banner')
  await expect(card).toBeVisible()
  await expect(card.locator('.consent-actions button')).toHaveCount(2)
  await card.locator('.privacy').click()
  expect(await page.locator('#analytics').isChecked()).toBe(true)
  expect(await page.locator('#replay').isChecked()).toBe(true)
  expect(loaded).toEqual([])
  await page.locator('#replay').uncheck()
  await page.locator('#privacy-apply').click()
  await expect(card).toBeHidden()
  await expect(page.locator('script.umami')).toHaveCount(1)
  await page.reload()
  await page.locator('footer .privacy').click()
  expect(await page.locator('#replay').isChecked()).toBe(false)
  expect(loaded).toContain('/script.js')
  expect(loaded).not.toContain('/recorder.js')
  await page.locator('#replay').check()
  await page.locator('#privacy-apply').click()
  await expect(page.locator('script.umami')).toHaveCount(2)
  await page.reload()
  expect(loaded).toContain('/recorder.js')
  await page.evaluate(() => localStorage.removeItem('analytics'))
  await page.reload()
  await card.locator('.privacy').click()
  await page.locator('#analytics').uncheck()
  await expect(page.locator('#replay')).toBeDisabled()
  await page.locator('#privacy-apply').click()
  await expect(page.locator('script.umami')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('analytics'))).toBe('deny')
  await page.evaluate(() => localStorage.removeItem('analytics'))
  await page.reload()
  await page.locator('#consent-close').click()
  await page.reload()
  await expect(page.locator('script.umami')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('analytics'))).toBe('deny')
})
