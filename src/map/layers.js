import { addMaps } from './catalogue.js'
import { thunderforest } from './defaults.js'

// The gallery uses local samples. Only the selected map requests tiles.
const osm = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
const ibb = '© <a href="https://sehirharitasi.ibb.gov.tr/">İstanbul Büyükşehir Belediyesi</a>'
const carto = osm + ' · © <a href="https://carto.com/attribution/">CARTO</a>'
const thunder = '© <a href="https://www.thunderforest.com/">Thunderforest</a> · ' + osm
const france = osm + ' · <a href="https://www.openstreetmap.fr/">OSM France</a>'

export const layers = {
  street: {
    name: 'OpenStreetMap', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: osm, maxNativeZoom: 19,
  },
  osm: {
    name: 'OpenStreetMap (Backup)', url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: osm, maxNativeZoom: 19,
  },
  terrain: {
    name: 'OpenTopoMap', url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: osm + ', SRTM · © <a href="https://opentopomap.org/">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA</a>)',
    maxNativeZoom: 17,
  },
  none: { name: '' },
  esri: {
    name: 'Esri World Imagery', maxNativeZoom: 19,
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}.jpg',
    attribution: 'Powered by <a href="https://www.esri.com/">Esri</a> · <a href="https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9">Esri, Maxar, Earthstar Geographics and the GIS User Community</a>',
  },
  cycle: {
    name: 'OpenStreetMap FR · CyclOSM', url: 'https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png',
    attribution: '<a href="https://www.cyclosm.org/">CyclOSM</a> · ' + france, maxNativeZoom: 20,
  },
  hot: {
    name: 'OpenStreetMap FR · HOT', url: 'https://tile-{s}.openstreetmap.fr/hot/{z}/{x}/{y}.png',
    attribution: '<a href="https://www.hotosm.org/">HOT</a> · ' + france, maxNativeZoom: 19,
  },
}
for (const [id, name, path, extension = 'png'] of [
  ['istanbul', 'İstanbul Sokak', 'Rehber'],
  ['istanbul-air', 'İstanbul Uydu 2020', 'cbsc1/Uydu_2020_WM', 'jpg'],
  ['istanbul-dark', 'İstanbul Gece', 'cbsc1/RehberDark'],
  ['istanbul-gray', 'İstanbul Monokrom', 'cbsc2/RehberGrayMap'],
  ['istanbul-2015', 'İstanbul CBS 2015', 'Uydu_2015', 'jpg'],
  ['istanbul-relief', 'İstanbul CBS Kabartma', 'KabartmaHarita', 'jpg'],
]) {
  layers[id] = {
    name, country: 'TR', attribution: ibb, hex: true, maxNativeZoom: 20, minNativeZoom: 10,
    bounds: [[40.75, 27.9], [41.65, 30.1]],
    url: 'https://cbssrcache.ibb.gov.tr/' + path + '/Layers/_alllayers/L{z}/R{y}/C{x}.' + extension,
  }
}
for (const [path, name, style] of [
  ['light_all', 'Positron', 'gray'], ['dark_all', 'Dark Matter', 'night'],
  ['light_nolabels', 'No labels', 'pale'], ['rastertiles/voyager', 'Voyager', 'hot'],
]) {
  layers['carto-' + style] = {
    name: 'CARTO ' + name, attribution: carto, key: 'carto', maxNativeZoom: 19,
    url: (path.includes('/') ? 'https://cartodb-basemaps-{s}.global.ssl.fastly.net/' :
      'https://{s}.basemaps.cartocdn.com/') + path + '/{z}/{x}/{y}' +
      (path.endsWith('_all') ? '{r}' : '') + '.png',
  }
}
for (const [path, name] of [
  ['cycle', 'OpenCycleMap'], ['transport', 'Transport'],
  ['transport-dark', 'Transport Dark'], ['landscape', 'Landscape'],
  ['outdoors', 'Outdoors'], ['atlas', 'Atlas'], ['pioneer', 'Pioneer'],
  ['neighbourhood', 'Neighbourhood'], ['mobile-atlas', 'Mobile Atlas'],
]) {
  layers['tf-' + path] = {
    name: 'Thunderforest ' + name, attribution: thunder, key: 'thunderforest', maxNativeZoom: 20,
    url: 'https://{s}.tile.thunderforest.com/' + path + '/{z}/{x}/{y}.png?apikey={key}',
  }
}
layers.google = {
  name: 'Google Maps', group: 'Google', key: 'google', maxNativeZoom: 20,
  url: 'https://www.google.com/maps/vt?lyrs=m&hl={google}&gl={region}&x={x}&y={y}&z={z}',
  withKey: 'https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}',
  attribution: '<a class="google-credit" href="https://maps.google.com/" translate="no">© Google Maps</a>',
}
for (const [id, name, server] of [
  ['waze', 'Waze', 'worldtiles1'], ['waze-live', 'Waze Live', 'livemap-tiles1'],
  ['waze-il', 'Waze IL', 'il-livemap-tiles1'],
]) {
  layers[id] = {
    name, maxNativeZoom: 19,
    url: 'https://' + server + '.waze.com/tiles/{z}/{x}/{y}.png',
    attribution: '© <a href="https://www.waze.com/">Waze</a>',
  }
}
layers.yandex = {
  name: 'Yandex Maps', group: 'Yandex', key: 'yandex', maxNativeZoom: 19,
  // Leaflet uses spherical Web Mercator. The Yandex default is ellipsoidal.
  url: 'https://core-renderer-tiles.maps.yandex.net/tiles?l=map&x={x}&y={y}&z={z}&scale=1&lang={yandex}&projection=web_mercator',
  withKey: 'https://tiles.api-maps.yandex.ru/v1/tiles/?l=map&projection=web_mercator&lang={yandex}&x={x}&y={y}&z={z}&apikey={key}',
  attribution: '© <a href="https://yandex.com/maps/">Yandex Maps</a>',
}

addMaps(layers, osm)

// Identical styles share their local sample even when the tile hosts differ.
export function layerPreview(id) {
  if (id === 'none') return null
  const file = {
    osm: 'street.png', 'waze-live': 'waze.png', esri: 'esri.jpg',
    'istanbul-air': 'istanbul-air.jpg', 'istanbul-2015': 'istanbul-2015.webp',
  }[id] || id + '.png'
  return '/assets/map-layers/' + (layers[id].sample || (layers[id].format ? id + '.' + layers[id].format : file))
}

// Optional per-tab overrides. Only the Thunderforest browser key is shipped.
export const keys = { thunderforest }
export function resolveLayer(id) {
  const layer = layers[id]
  if (!layer.key || !keys[layer.key]) return layer
  if (layer.key === 'carto') return { ...layer, url: layer.url + '?key={key}' }
  return { ...layer, url: layer.withKey || layer.url }
}

export function tileUrl(layer, coords) {
  const hex = n => n.toString(16).padStart(8, '0')
  return layer.url.replace('{z}', String(coords.z).padStart(2, '0'))
    .replace('{x}', hex(coords.x)).replace('{y}', hex(coords.y))
}
