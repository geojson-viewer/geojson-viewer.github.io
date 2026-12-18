import { resolveLayer, keys, tileUrl } from './layers.js'
import { projectedTiles, quadkey } from './projection.js'
import { googleTiles } from './google.js'
import { mapLanguage } from './language.js'
import { t } from '../lib/i18n.js'

const locale = mapLanguage(t.lang)

// Load styles alongside the classic Leaflet UMD script on first use. Keep
// Leaflet's defaults before the app rules and wait for layout before fitting.
function loadAsset(path) {
  return new Promise((resolve, reject) => {
    const css = path.endsWith('.css')
    const element = document.createElement(css ? 'link' : 'script')
    if (css) {
      element.rel = 'stylesheet'
      element.href = path + ASSET_QUERY
    } else element.src = path + ASSET_QUERY
    element.onload = resolve
    element.onerror = () => reject(Error(t.error))
    if (path === '/vendor/leaflet.css') document.querySelector('link[rel="stylesheet"]').before(element)
    else document.head.append(element)
  })
}
await Promise.all(['/vendor/leaflet.js', '/vendor/leaflet.css', '/src/map/viewer.css'].map(loadAsset))

const L = window.L
export function draw({ type, points }, style) {
  if (type === 'Point') {
    return L.circleMarker(points, {
      radius: 8, weight: 2.5, color: '#fff', fillColor: style.icon || '#e14f23', fillOpacity: 1,
    })
  }
  const outline = {
    color: style.line?.hex ?? '#1854de',
    opacity: style.line?.opacity ?? 1,
    weight: style.width,
  }
  if (type === 'Polygon') {
    return L.polygon(points, {
      ...outline, stroke: style.outlined, fill: style.filled,
      fillColor: style.fill?.hex ?? '#228eac', fillOpacity: style.fill?.opacity ?? .3,
    })
  }
  return L.polyline(points, outline)
}

function popup(feature, latlng, edit) {
  const panel = document.createElement('section')
  function line(tag, text) {
    const item = document.createElement(tag)
    item.textContent = text
    panel.append(item)
  }
  line('strong', feature.name)
  if (feature.description) line('div', feature.description)
  for (const [key, value] of feature.fields) line('div', key + ' · ' + value)
  line('small', latlng.lat.toFixed(6) + ', ' + latlng.lng.toFixed(6))
  const button = document.createElement('button')
  button.className = 'text-link'
  button.textContent = t.edit
  button.onclick = () => edit(feature.index)
  panel.append(button)
  return L.popup({
    maxWidth: Math.min(300, document.querySelector('#map').clientWidth - 85),
    maxHeight: 190, autoPanPaddingTopLeft: [12, 64], autoPanPaddingBottomRight: [12, 32],
  }).setLatLng(latlng).setContent(panel)
}

export function createMap(features, provider, edit, overlays) {
  const map = L.map('map', {
    zoomControl: false, preferCanvas: true, minZoom: 1, maxZoom: 21,
    zoomAnimation: false, attributionControl: false,
  })
  L.control.attribution({ prefix: false }).addTo(map)
  L.control.zoom({ position: 'bottomright' }).addTo(map)
  // On a narrow screen a provider's attribution can take multiple lines.
  const controls = map.getContainer().querySelector('.leaflet-bottom.leaflet-right')
  const fitButton = document.querySelector('.fit')
  const observer = new ResizeObserver(() => {
    map.invalidateSize({ animate: false })
    fitButton.style.bottom = (controls.offsetHeight + 10) + 'px'
  })
  observer.observe(map.getContainer())
  observer.observe(controls)

  const bounds = L.latLngBounds()
  const points = []
  const shapes = []
  const entries = features.map(feature => {
    const extent = L.latLngBounds()
    for (const shape of feature.shapes) {
      const layer = draw(shape, feature.style)
      if (shape.type === 'Point') {
        extent.extend(layer.getLatLng())
        points.push(layer)
      } else {
        extent.extend(layer.getBounds())
        shapes.push(layer)
      }
      layer.on('click', event => {
        popup(feature, layer.getLatLng?.() ?? event.latlng, edit).openOn(map)
      })
    }
    bounds.extend(extent)
    return { feature, extent }
  })

  function fit(extent = bounds) {
    map.closePopup()
    map.fitBounds(extent, {
      paddingTopLeft: [35, 90], paddingBottomRight: [48, 55],
      maxZoom: 16, animate: false,
    })
  }
  fit()
  // Keep points clickable when they fall inside polygons.
  for (const layer of shapes) layer.addTo(map)
  for (const point of points) point.addTo(map)

  const { setProvider, stop } = basemap(map, document.querySelector('#tile-error'))
  setProvider(provider, overlays)

  return {
    setProvider, fit,
    locate({ x, y, label }) {
      const center = [y, x]
      map.setView(center, 14, { animate: false })
      const title = document.createElement('strong')
      title.textContent = label
      L.popup().setLatLng(center).setContent(title).openOn(map)
    },
    select(index) {
      const { feature, extent } = entries[index]
      fit(extent)
      popup(feature, extent.getCenter(), edit).openOn(map)
    },
    destroy() {
      stop()
      observer.disconnect()
      map.remove()
    },
  }
}

export function basemap(map, warning) {
  let tiles
  let google
  let credit
  const details = new Map()
  const failed = new Set()
  let current
  let activeKey
  function remove(layer) {
    if (!layer) return
    failed.delete(layer)
    layer.remove().off()
  }
  function setProvider(id, overlays = []) {
    const config = resolveLayer(id)
    const selected = new Set(overlays)
    if (config.labels) selected.add(config.labels)
    for (const [key, layer] of details) {
      if (!selected.has(key)) {
        remove(layer)
        details.delete(key)
      }
    }
    for (const key of selected) {
      if (details.has(key)) continue
      const detail = resolveLayer(key)
      details.set(key, addTiles(detail, detail.url, true))
    }
    warning.hidden = !failed.size
    const apiKey = keys[config.key]
    if (id === current && activeKey === apiKey && !failed.has(tiles)) return
    current = id
    activeKey = apiKey
    google?.abort()
    credit?.remove()
    credit = null
    remove(tiles)
    tiles = null
    warning.hidden = !failed.size
    if (!config.url) return
    if (config.key !== 'google' || !keys.google) {
      tiles = addTiles(config, config.url)
      return
    }
    google = new AbortController()
    const { signal } = google
    function unavailable() {
      remove(tiles)
      tiles = null
      current = null
      credit?.remove()
      credit = null
      warning.hidden = false
    }
    googleTiles(map, keys.google, config.session, locale, signal, (url, copyright) => {
      if (!tiles) tiles = addTiles(config, url)
      if (!credit) {
        credit = document.createElement('span')
        map.attributionControl.getContainer().append(credit)
      }
      credit.textContent = ' ' + copyright
    }, unavailable).catch(error => {
      if (!signal.aborted && error.name !== 'AbortError') unavailable()
    })
  }
  function addTiles(config, url, overlay = false) {
    const options = {
      maxNativeZoom: config.maxNativeZoom, minNativeZoom: config.minNativeZoom,
      maxZoom: 21, attribution: config.attribution, bounds: config.bounds, zIndex: overlay ? 2 : 1,
      key: encodeURIComponent(keys[config.key] || ''),
      ...locale,
    }
    const base = config.projection ? projectedTiles(L, config.projection, url, options) : L.tileLayer(url, options)
    if (config.hex) base.getTileUrl = coords => tileUrl(config, coords)
    if (config.quadkey) base.getTileUrl = coords => url.replace('{q}', quadkey(coords)).replace('{market}', locale.market)
    function status(ok) {
      if (!map.hasLayer(base)) return
      if (ok) failed.delete(base)
      else failed.add(base)
      warning.hidden = !failed.size
    }
    base.on('tileerror', () => status(false))
    base.on('tileload', () => status(true))
    base.addTo(map)
    if (config.bounds) {
      const coverage = () => status(map.getBounds().intersects(config.bounds))
      map.on('moveend', coverage)
      base.on('remove', () => map.off('moveend', coverage))
      coverage()
    }
    return base
  }
  return { setProvider, stop: () => google?.abort() }
}
