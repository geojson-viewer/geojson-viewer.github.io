import { t } from './i18n.js'
import { unpack } from './archive.js'
export { extractionLimit } from './archive.js'

export async function readFile(file, choose) {
  if (!/\.(?:kml|kmz|geojson|json|gpx|zip)$/i.test(file.name) || !file.size) throw Error(t.fileType)
  let type = file.name.split('.').pop().toLowerCase()
  let bytes = new Uint8Array(await file.arrayBuffer())
  let entry
  if (type === 'kmz' || type === 'zip') {
    const archive = await unpack(bytes, type === 'kmz', choose)
    if (!archive) return null
    type = archive.type
    bytes = archive.bytes
    entry = archive.entry
  }
  let text
  if (type !== 'shp') {
    const encoding = bytes[0] === 0xff ? 'utf-16le' : bytes[0] === 0xfe ? 'utf-16be' : 'utf-8'
    text = new TextDecoder(encoding).decode(bytes)
  }
  let skipped = 0
  let input
  if (type === 'kml') {
    const { convertKml } = await import('./kml.js')
    const result = convertKml(text)
    input = result.collection
    skipped = result.skipped
  } else if (type === 'shp' || type === 'gpx') {
    try {
      input = type === 'shp' ? (await import('./shapes.js')).shapes(bytes) :
        (await import('./gpx.js')).convertGpx(text)
    } catch {
      throw Error(t.error + ' (' + type.toUpperCase() + ')')
    }
  } else input = text

  const data = parseGeoJSON(input)
  data.skipped += skipped
  if (/\.zip$/i.test(file.name)) data.entry = entry
  return data
}

function check(ok) {
  if (!ok) throw Error(t.invalid)
}

function position(tuple) {
  check(Array.isArray(tuple) && tuple.length >= 2 && tuple.every(Number.isFinite) &&
    Math.abs(tuple[0]) <= 180 && Math.abs(tuple[1]) <= 90)
  return [tuple[1], tuple[0]]
}

function line(tuples) {
  check(Array.isArray(tuples) && tuples.length >= 2)
  return tuples.map(position)
}

function ring(tuples) {
  const points = line(tuples)
  const end = tuples.at(-1)
  check(tuples.length >= 4 && tuples[0].length === end.length && tuples[0].every((n, i) => n === end[i]))
  return points
}

// Only split multi-geometries for display and coordinate editing. Keep the
// original nesting, properties, extra dimensions and IDs for export.
export function* parts(geometry, parents = []) {
  check(geometry && typeof geometry.type === 'string')
  const { type, coordinates, geometries } = geometry
  const path = [...parents, geometry]
  if (type === 'GeometryCollection') {
    check(Array.isArray(geometries))
    for (const child of geometries) yield* parts(child, path)
  } else {
    check(Array.isArray(coordinates))
    if (type.startsWith('Multi')) {
      const single = type.slice(5)
      check(['Point', 'LineString', 'Polygon'].includes(single))
      for (const c of coordinates) yield { type: single, coordinates: c, path }
    } else yield { type, coordinates, path }
  }
}

export function collectShapes(geometry) {
  const shapes = []
  for (const { type, coordinates } of parts(geometry)) {
    let points
    if (type === 'Point') points = position(coordinates)
    else if (type === 'LineString') points = line(coordinates)
    else {
      check(type === 'Polygon' && Array.isArray(coordinates) && coordinates.length)
      points = coordinates.map(ring)
    }
    shapes.push({ type, points })
  }
  return shapes
}

const color = value => typeof value === 'string' && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value) ? value : undefined
const opacity = value => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : undefined

function styleFor(props) {
  const width = props['stroke-width']
  return {
    icon: color(props['marker-color']),
    line: { hex: color(props.stroke), opacity: opacity(props['stroke-opacity']) },
    width: Number.isFinite(width) ? Math.max(0, Math.min(width, 20)) : 4,
    fill: { hex: color(props.fill), opacity: opacity(props['fill-opacity']) },
    filled: props.fill !== 'none',
    outlined: props.stroke !== 'none',
  }
}

export const display = value => value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value)

export function parseGeoJSON(input) {
  if (typeof input === 'string') {
    try { input = JSON.parse(input) } catch { throw Error(t.invalid) }
  }
  check(input && typeof input.type === 'string')
  if (input.type !== 'FeatureCollection') {
    const feature = input.type === 'Feature' ? input : { type: 'Feature', properties: {}, geometry: input }
    input = { type: 'FeatureCollection', features: [feature] }
  }
  check(Array.isArray(input.features))
  const features = []
  let skipped = 0
  for (const [index, feature] of input.features.entries()) {
    check(feature?.type === 'Feature' && 'geometry' in feature)
    const props = feature.properties ?? {}
    check(typeof props === 'object' && !Array.isArray(props))
    const shapes = feature.geometry === null ? [] : collectShapes(feature.geometry)
    if (!shapes.length) {
      skipped++
      continue
    }
    const label = Object.keys(props).find(key => /^(name|title|label|isim|ad|adi)$/i.test(key))
    const title = props.name ?? (label ? props[label] : null) ?? feature.id
    const name = display(title).trim() || feature.geometry.type + ' ' + (index + 1)
    const fields = Object.entries(props).filter(([key]) => !['name', 'description'].includes(key))
      .map(([key, value]) => [key, display(value)])
    features.push({ index, name, description: display(props.description), fields, shapes, style: styleFor(props) })
  }
  if (!features.length) throw Error(t.noData)
  return { features, skipped, json: JSON.stringify(input) }
}
