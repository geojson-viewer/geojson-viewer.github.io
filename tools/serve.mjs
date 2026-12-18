import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'

const dev = process.argv.includes('--dev')
const root = dev ? '.cache/dev/' : 'dist/'
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.geojson': 'application/geo+json',
  '.kml': 'application/vnd.google-earth.kml+xml',
  '.webmanifest': 'application/manifest+json',
  '.xml': 'application/xml',
  '.json': 'application/json',
  '.txt': 'text/plain',
}

// Replace any installed offline worker during development. A pass-through
// worker lets each refresh read the current sources without clearing storage.
const devWorker = `self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))`

async function serve(request, response) {
  try {
    const { pathname } = new URL(request.url, 'http://localhost')
    const path = pathname.slice(1) + (pathname.endsWith('/') ? 'index.html' : '')
    const type = types[extname(path)]
    if (!type || !/^(?:(?:src(?:\/(?:lib|map|editor))?|assets(?:\/map-layers)?|vendor|icons|banners|[a-z]{2})\/)?(?:amp\/)?[\w.-]+$/.test(path)) throw Error()
    const content = path === 'sw.js' && dev ? devWorker : await readFile(root + path)
    response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache', 'Access-Control-Allow-Origin': '*' })
    response.end(content)
  } catch {
    response.writeHead(404).end()
  }
}

export function createSiteServer() {
  return createServer(serve)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (dev) await import('./build.mjs')
  const port = Number(process.env.PORT ?? 47833)
  createSiteServer().listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port))
}
