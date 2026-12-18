import { build } from 'esbuild'
import { cp, copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve, sep } from 'node:path'
import { escape, json, metadata } from './seo.mjs'
import { monthlyPriceUSD } from '../src/sponsors.js'
import { layers, layerPreview } from '../src/map/layers.js'

const origin = 'https://geojson-viewer.github.io/'
const dev = process.argv.includes('--dev')
const destination = dev ? '.cache/dev' : 'dist'
// Hash the assembled site with a fixed query placeholder, then stamp it once.
// This keeps every import in the same release, including circular imports.
const assetQuery = '?v=__GEOJSON_BUILD__'
const source = name => readFile('src/' + name, 'utf8')
const emit = (path, body) => writeFile(destination + '/' + path, body)
const render = (template, fields) => template.replace(/{{(\w+)}}/g, (_, key) => {
  if (typeof fields[key] !== 'string') throw Error('Unknown field ' + key)
  return fields[key]
})

const files = (await readdir('src/locales')).filter(name => name.endsWith('.json')).sort()
const locales = await Promise.all(files.map(async file => {
  const data = JSON.parse(await source('locales/' + file))
  if (file !== data.lang + '.json' || !/^[a-z]{2}$/.test(data.lang)) throw Error('Invalid language ' + file)
  const path = data.lang === 'en' ? '/' : '/' + data.lang + '/'
  const canonical = new URL(path, origin).href
  const dir = ['ar', 'he', 'fa', 'ur'].includes(data.lang) ? 'rtl' : 'ltr'
  const region = new Intl.Locale(data.lang).maximize().region
  return { data, canonical, path, dir, region, og: data.lang + '_' + region }
}))
const english = locales.find(l => l.data.lang === 'en').data
for (const { data } of locales) {
  for (const key of Object.keys(english)) {
    if (key === 'layerNames') {
      for (const id of Object.keys(english.layerNames)) {
        if (!data.layerNames?.[id]?.trim()) throw Error('Missing layer name ' + data.lang + '.' + id)
      }
      continue
    }
    if (!data[key]?.trim() || /�|â€|Ã¢/.test(data[key])) throw Error('Check ' + data.lang + '.' + key)
  }
}

const template = await source('index.html')
const amp = await source('amp.html')
const manifest = JSON.parse(await source('manifest.webmanifest'))
const tileHosts = [...new Set(Object.values(layers).flatMap(l =>
  [l.url, l.withKey].filter(Boolean).flatMap(url =>
    ['a', 'b', 'c'].map(subdomain => new URL(url.replace('{s}', subdomain)).origin))))].join(' ')
const links = locales.map(({ data, canonical }) => [data.lang, canonical])
links.push(['x-default', origin])
const alternate = (tag, suffix = '') => links.map(([lang, url]) =>
  '<' + tag + ' rel="alternate" hreflang="' + lang + '" href="' + url + suffix + '" />').join('\n  ')
const alternates = alternate('link')
const ampAlternates = alternate('link', 'amp/')
const sitemapLinks = alternate('xhtml:link')
const entries = locales.map(({ canonical }) =>
  '  <url>\n    <loc>' + canonical + '</loc>\n    ' + sitemapLinks + '\n  </url>').join('\n')

// A nodemon restart can overlap a test build. Only touch this mode's output.
await rm(destination, { recursive: true, force: true })
await mkdir(destination, { recursive: true })
for (const dir of ['assets', 'banners', 'vendor', 'icons']) {
  await cp(dir, destination + '/' + dir, { recursive: true })
}
await copyFile('og.png', destination + '/og.png')
// Collect license notices for the packages actually included in browser bundles.
async function copyLicenses(inputs) {
  const roots = new Map()
  for (const input of Object.keys(inputs)) {
    const match = input.replaceAll('\\', '/').match(/^(.*node_modules\/)((?:@[^/]+\/)?[^/]+)\//)
    if (match) roots.set(match[2], match[1] + match[2])
  }
  for (const [pkg, root] of roots) {
    const name = (await readdir(root)).find(f => /^licen[sc]e(\.(md|txt))?$/i.test(f))
    if (!name) throw Error('Missing license for ' + pkg)
    await copyFile(root + '/' + name, destination + '/vendor/' + pkg.replace('/', '-') + '.LICENSE.txt')
  }
}
await emit('robots.txt', render(await source('robots.txt'), { origin }))
await emit('sitemap.xml', render(await source('sitemap.xml'), { entries }))
// IndexNow verifies the public key at the site root. Keep it stable across builds.
const indexNowKey = (await source('indexnow.txt')).trim()
if (!/^[a-f0-9]{32}$/.test(indexNowKey)) throw Error('Invalid public IndexNow key')
await emit(indexNowKey + '.txt', indexNowKey)

// Use the same representative region as the page metadata.
const flags = [...new Set(locales.map(locale => locale.region))]
const flagPath = region => '/icons/flag-' + region.toLowerCase() + '.svg'
await Promise.all(flags.map(region =>
  copyFile('node_modules/flag-icons/flags/4x3/' + region.toLowerCase() + '.svg', destination + flagPath(region))))
await copyFile('node_modules/flag-icons/LICENSE', destination + '/vendor/flag-icons.LICENSE.txt')
const englishNames = new Intl.DisplayNames(['en'], { type: 'language' })

for (const { data, canonical, path, dir, og, region } of locales) {
  const fields = Object.fromEntries(Object.entries(data).filter(([, v]) => typeof v === 'string').map(([k, value]) => [k, escape(value)]))
  const translated = new Intl.DisplayNames([data.lang], { type: 'language' })
  const options = [...locales].sort((a, b) => {
    if (a.path === path || b.path === path) return Number(b.path === path) - Number(a.path === path)
    return a.data.name.localeCompare(b.data.name, data.lang)
  }).map(item => {
    const { lang, name } = item.data
    const names = new Set([translated.of(lang), englishNames.of(lang)])
    const active = item.path === path ? ' aria-current="page"' : ''
    return '<a href="' + item.path + '" lang="' + lang + '" hreflang="' + lang + '"' + active +
      ' data-names="' + escape([...names].join(' ')) + '">' +
      '<img loading="lazy" src="' + flagPath(item.region) + '" width="24" height="18" alt="">' +
      '<bdi>' + escape(name) + '</bdi></a>'
  }).join('\n              ')
  const ogLocales = locales.map(l => '<meta property="og:locale' + (og === l.og ? '' : ':alternate') +
    '" content="' + l.og + '">').join('\n  ')
  const names = new Intl.DisplayNames([data.lang], { type: 'region' })
  const world = names.of('001').replace(/^./u, letter => letter.toLocaleUpperCase(data.lang))
  const regions = { '001': world }
  for (const { country } of Object.values(layers)) {
    if (country) regions[country] = country === 'TR' && data.lang === 'tr' ? 'Türkiye' : names.of(country)
  }
  const price = new Intl.NumberFormat(data.lang, {
    style: 'currency', currency: 'USD', maximumFractionDigits: 0,
  }).format(monthlyPriceUSD)
  const page = { ...fields, price, dir, origin, path, canonical, tileHosts, options, ogLocales, assetQuery,
    flag: flagPath(region), languageCount: String(locales.length),
    ...metadata(data, canonical, origin),
    alternates, ampAlternates, messages: json({ ...data, regions }) }
  const prefix = path.slice(1)
  await mkdir(destination + '/' + prefix + 'amp', { recursive: true })
  await emit(prefix + 'index.html', render(template, page))
  await emit(prefix + 'amp/index.html', render(amp, page))
  await emit(prefix + 'manifest.webmanifest', json({
    ...manifest, lang: data.lang, dir, start_url: path, name: data.title, description: data.summary,
    file_handlers: manifest.file_handlers.map(handler => ({ ...handler, action: path })),
  }))
}

const options = {
  target: ['chrome102', 'firefox99', 'safari15.4'], charset: 'utf8', minify: !dev, legalComments: 'inline',
}
const modules = (await readdir('src', { recursive: true })).map(f => f.replaceAll('\\', '/'))
  .filter(f => /\.(js|css)$/.test(f) && f !== 'sw.js').sort()
const entriesFor = extension => modules.filter(f => f.endsWith(extension)).map(f => 'src/' + f)
const sourceRoot = resolve('src') + sep
const output = await build({
  ...options, entryPoints: entriesFor('.js'), outbase: 'src', outdir: destination + '/src',
  format: 'esm', bundle: true, metafile: true, define: { ASSET_QUERY: json(assetQuery) },
  plugins: [{
    name: 'version-local-imports',
    setup(builder) {
      // Preserve local modules as separate URLs. Only bundle package dependencies.
      builder.onResolve({ filter: /^(\.\.?\/|\/(src|vendor)\/).*\.js$/ }, ({ path, importer }) => {
        if (importer.startsWith(sourceRoot)) return { path: path + assetQuery, external: true }
      })
    },
  }],
})
await copyLicenses(output.metafile.inputs)
// Expose stable entry points for the parser and the map.
await emit('src/geojson.js', "export * from './lib/geojson.js" + assetQuery + "'\n")
await emit('src/map.js', "export * from './map/map.js" + assetQuery + "'\n")
await build({ ...options, entryPoints: [...entriesFor('.css'), 'vendor/leaflet.css'], outbase: '.', outdir: destination })

const pages = locales.map(l => l.path)
const assets = [
  ...flags.map(flagPath),
  ...modules.map(file => '/src/' + file), '/src/geojson.js', '/src/map.js',
  '/vendor/leaflet.css', '/vendor/leaflet.js', '/vendor/fflate.js', '/vendor/dm-sans.woff2',
  ...new Set(Object.entries(layers).flatMap(([id, layer]) =>
    [layerPreview(id), layer.background && '/assets/map-layers/' + layer.background].filter(Boolean))),
  '/assets/map.svg', '/assets/hills.svg', '/assets/istanbul.geojson', '/assets/logo.svg',
  '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-180.png',
  ...pages.map(path => path + 'manifest.webmanifest'),
]
const hash = createHash('sha256').update(await source('sw.js'))
const pending = new Map()
const fingerprints = {}
for (const file of [...pages, ...assets]) {
  const path = destination + file + (file.endsWith('/') ? 'index.html' : '')
  const bytes = await readFile(path)
  hash.update(file).update(bytes)
  // Hash canonical HTML before stamping the global asset version. A single
  // translation change should not trigger notifications for every language.
  if (file.endsWith('/')) fingerprints[new URL(file, origin).href] = createHash('sha256').update(bytes).digest('hex')
  if ((file.endsWith('/') || file.startsWith('/src/')) && bytes.includes(assetQuery)) {
    pending.set(path, bytes.toString('utf8'))
  }
}
await emit('indexnow.json', json(fingerprints))
const version = hash.digest('hex').slice(0, 16)
const query = '?v=' + version
for (const [path, text] of pending) await writeFile(path, text.replaceAll(assetQuery, query))
const offlineAssets = assets.map(path => /\.(js|css)$/.test(path) ? path + query : path)
await build({ ...options, entryPoints: ['src/sw.js'], outfile: destination + '/sw.js', define: {
  CACHE_VERSION: json(version), APP_ASSETS: json(offlineAssets), APP_PAGES: json(pages),
} })
console.log('Built ' + pages.length + ' languages and AMP pages in ' + destination + '/')
