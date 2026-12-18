import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { mapLanguage } from '../src/map/language.js'

const origin = 'https://geojson-viewer.github.io/'
const read = file => readFile('dist/' + file, 'utf8')
const languages = (await readdir('src/locales')).filter(s => s.endsWith('.json')).map(s => s.slice(0, -5))
assert.ok(languages.includes('en') && languages.length >= 35)
for (const input of [null, {}, ['tr'], 'xx', 'constructor', '__proto__', 'tr&key=bad', 'en_US']) {
  assert.deepEqual(mapLanguage(input), mapLanguage('en'))
}
assert.equal(mapLanguage('de').yandex, 'en_US')
assert.equal(mapLanguage('ru').yandex, 'ru_RU')
assert.equal(mapLanguage('uk').yandex, 'uk_UA')
assert.equal(mapLanguage('zh').amap, 'zh_cn')
assert.equal(mapLanguage('az').market, 'en-US')
assert.equal(mapLanguage('nb').google, 'no')
const variants = new Map(languages.map(code => [code, origin + (code === 'en' ? '' : code + '/')]))
const query = (await read('index.html')).match(/src="\/src\/app\.js(\?v=[a-f0-9]{16})"/)?.[1]
assert.ok(query, 'Missing application version')
const worker = await read('sw.js')
for (const path of ['src/app.js', 'src/styles.css', 'src/map/viewer.css', 'vendor/leaflet.css', 'vendor/leaflet.js', 'vendor/fflate.js']) {
  assert.ok(worker.includes('/' + path + query), 'Missing offline URL for ' + path)
}
const key = (await readFile('src/indexnow.txt', 'utf8')).trim()
assert.match(key, /^[a-f0-9]{32}$/)
assert.equal(await read(key + '.txt'), key, 'IndexNow key must match the public filename')
const fingerprints = JSON.parse(await read('indexnow.json'))
assert.deepEqual(Object.keys(fingerprints).sort(), [...variants.values()].sort())
for (const digest of Object.values(fingerprints)) assert.match(digest, /^[0-9a-f]{64}$/)
const sitemap = await read('sitemap.xml')
const entries = [...sitemap.matchAll(/<url>([\s\S]+?)<\/url>/g)].map(m => m[1])
assert.equal(entries.length, variants.size)
assert.equal((await read('robots.txt')).trim(), 'User-agent: *\nAllow: /\n\nSitemap: ' + origin + 'sitemap.xml')
const titles = new Set()
for (const [lang, url] of variants) {
  const locale = mapLanguage(lang)
  assert.equal(locale.lang, lang)
  assert.match(locale.region, /^[A-Z]{2}$/)
  assert.match(locale.google, /^[a-z]{2}(-CN)?$/)
  assert.match(locale.market, /^[a-z]{2}-[A-Z]{2}$/)
  assert.match(locale.yandex, /^(en_US|tr_TR|ru_RU|uk_UA)$/)
  assert.match(locale.amap, /^(en|zh_cn)$/)
  const dir = url.slice(origin.length)
  const html = await read(dir + 'index.html')
  const urls = [...html.matchAll(/(?:href|src)="(\/(?:src|vendor)\/[^"]+\.(?:js|css))([^"]*)"/g)]
  assert.ok(urls.length >= 4, lang)
  for (const [, path, search] of urls) assert.equal(search, query, lang + ' ' + path)
  const region = new Intl.Locale(lang).maximize().region.toLowerCase()
  const flag = '/icons/flag-' + region + '.svg'
  assert.ok(worker.includes(flag), 'Missing offline flag for ' + lang)
  assert.ok(html.includes('src="' + flag + '" alt="" width="20"'), lang)
  assert.match(await read(flag.slice(1)), /<svg\b/)
  assert.equal((html.match(/<a [^>]*hreflang="/g) ?? []).length, languages.length)
  const amp = await read(dir + 'amp/index.html')
  const manifest = JSON.parse(await read(dir + 'manifest.webmanifest'))
  const entry = entries.find(item => item.includes('<loc>' + url + '</loc>'))
  assert.ok(entry, lang)
  assert.equal(manifest.lang, lang)
  assert.equal(manifest.start_url, '/' + dir)
  assert.equal(manifest.file_handlers[0].action, '/' + dir)
  assert.ok(html.includes('<link rel="amphtml" href="' + url + 'amp/">'))
  assert.ok(html.includes('name="google-site-verification" content="NRA-9EiJfBJdOkJebXgx3ucloQn2qWJ05sxlP03a_vI"'))
  for (const script of ['script', 'recorder']) {
    assert.ok(html.includes('src="https://s.benitaniapp.com/' + script + '.js" data-website-id="90ee4d00-05f9-481e-9265-e591dabbed0f"'))
  }
  assert.match(manifest.name, /GeoJSON/)
  assert.deepEqual(manifest.file_handlers[0].accept['application/geo+json'], ['.geojson'])
  const source = JSON.parse(await readFile('src/locales/' + lang + '.json', 'utf8'))
  const escaped = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
  assert.ok(html.includes('name="twitter:image" content="' + origin + 'og.png"'))
  for (const page of [html, amp]) {
    assert.ok(page.includes('lang="' + lang + '"'))
    assert.ok(page.includes('<link rel="canonical" href="' + url + '">'))
    assert.doesNotMatch(page, /{{\w+}}|�|â€/)
    const schemas = [...page.matchAll(/<script type="application\/ld\+json"[^>]*>([^<]+)<\/script>/g)]
      .map(match => JSON.parse(match[1]))
    assert.equal(schemas.length, 2)
    const structured = schemas.find(item => item['@type'] === 'WebApplication')
    const faq = schemas.find(item => item['@type'] === 'FAQPage')
    assert.equal(structured.isAccessibleForFree, true)
    assert.equal(structured.publisher.url, origin)
    assert.equal(structured.browserRequirements, 'JavaScript')
    assert.ok(structured.featureList.includes(source.place))
    assert.equal(faq.inLanguage, lang)
    assert.equal(faq.url, url + '#faq')
    assert.equal(faq.about['@id'], structured['@id'])
    assert.deepEqual(faq.mainEntity.map(q => q.name), [
      source.what, source.shapeQuestion, source.privacyQuestion, source.offline, source.urlQuestion,
    ])
    const tag = page === amp ? 'h3' : 'summary'
    const section = page.split('<section id="faq">')[1].split('</section>')[0]
    for (const question of faq.mainEntity) {
      assert.equal(question['@type'], 'Question')
      assert.equal(question.acceptedAnswer['@type'], 'Answer')
      const text = question.acceptedAnswer.text
      assert.ok(text.trim())
      assert.ok(section.includes('<' + tag + '>' + escaped(question.name) + '</' + tag + '><p>' + escaped(text) + '</p>'), lang)
    }
    assert.equal(structured.url, url)
    assert.equal(structured.inLanguage, lang)
    assert.equal(structured.name, manifest.name)
    assert.equal(structured.description, manifest.description)
    titles.add(structured.name)
  }
  for (const [code, target] of [...variants, ['x-default', origin]]) {
    const link = 'rel="alternate" hreflang="' + code + '" href="' + target
    assert.ok(html.includes(link + '"'), lang + ' → ' + code)
    assert.ok(entry.includes('<xhtml:link ' + link + '"'))
    assert.ok(amp.includes(link + 'amp/"'))
  }
}
assert.equal(titles.size, languages.length)
console.log('Checked FAQ and application schemas, reciprocal SEO links, manifests and static content for ' + languages.length + ' languages.')
