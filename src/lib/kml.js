import { t } from './i18n.js'

function children(node, name) {
  return Array.from(node?.children ?? []).filter(child => child.localName === name)
}

function first(node, name) {
  return children(node, name)[0]
}

function content(node, name) {
  return first(node, name)?.textContent.trim() ?? ''
}

function all(node, name) {
  return Array.from(node?.getElementsByTagNameNS('*', name) ?? [])
}

function position(parts) {
  if (parts.length < 2 || !parts[0] || !parts[1]) return null
  const [lng, lat] = parts.map(Number)
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return parts[2] && Number.isFinite(+parts[2]) ? [lng, lat, +parts[2]] : [lng, lat]
}

function coordinates(node, min) {
  const points = content(node, 'coordinates').split(/\s+/).map(tuple => position(tuple.split(',')))
  return points.length >= min && points.every(Boolean) ? points : null
}

function geometry(node) {
  switch (node.localName) {
    case 'Point':
      return coordinates(node, 1)?.[0]
    case 'LineString':
    case 'LinearRing':
      return coordinates(node, 2)
    case 'Polygon': {
      const outer = first(node, 'outerBoundaryIs')
      const rings = [outer, ...children(node, 'innerBoundaryIs')]
        .map(boundary => coordinates(first(boundary, 'LinearRing'), 3))
      if (!rings.every(Boolean)) return null
      for (const ring of rings) {
        if (ring[0].some((value, i) => value !== ring.at(-1)[i])) ring.push(ring[0])
        if (ring.length < 4) return null
      }
      return rings
    }
    case 'Track': {
      const points = children(node, 'coord').map(coord => position(coord.textContent.trim().split(/\s+/)))
      return points.length >= 2 && points.every(Boolean) ? points : null
    }
  }
}

function collectShapes(placemark) {
  const shapes = []
  let skipped = 0
  const queue = [...placemark.children]
  for (const node of queue) {
    if (node.localName === 'MultiGeometry' || node.localName === 'MultiTrack') {
      for (const child of node.children) queue.push(child)
    } else {
      const points = geometry(node)
      if (points) shapes.push({ type: node.localName, points })
      else if (points === null || node.localName === 'Model') skipped++
    }
  }
  return { shapes, skipped }
}

// KML colors store alpha first, then blue, green and red.
function color(style) {
  const value = content(style, 'color')
  if (!/^[\da-f]{8}$/i.test(value)) return
  return {
    hex: '#' + value.slice(6) + value.slice(4, 6) + value.slice(2, 4),
    opacity: parseInt(value.slice(0, 2), 16) / 255,
  }
}

function styleFor(placemark, styles) {
  let shared = styles.get(content(placemark, 'styleUrl'))
  if (shared?.localName === 'StyleMap') {
    const normal = children(shared, 'Pair').find(pair => content(pair, 'key') === 'normal')
    shared = first(normal, 'Style') ?? styles.get(content(normal, 'styleUrl'))
  }
  const inline = first(placemark, 'Style')
  const part = name => first(inline, name) ?? first(shared, name)
  const line = part('LineStyle')
  const polygon = part('PolyStyle')
  return {
    icon: color(part('IconStyle'))?.hex,
    line: color(line),
    width: Math.min(20, Math.max(1, Number(content(line, 'width')) || 4)),
    fill: color(polygon),
    filled: content(polygon, 'fill') !== '0',
    outlined: content(polygon, 'outline') !== '0',
  }
}

function properties(placemark) {
  const data = first(placemark, 'ExtendedData')
  return [
    ...all(data, 'Data').map(item => [content(item, 'displayName') || item.getAttribute('name'), content(item, 'value')]),
    ...all(data, 'SimpleData').map(item => [item.getAttribute('name'), item.textContent.trim()]),
  ].filter(([key, value]) => key && value)
}

export function convertKml(xml) {
  if (/<!DOCTYPE/i.test(xml)) throw Error(t.error + ' (KML · DOCTYPE)')
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (all(doc, 'parsererror').length || doc.documentElement.localName !== 'kml') {
    throw Error(t.error + ' (KML)')
  }

  const styles = new Map()
  for (const style of [...all(doc, 'Style'), ...all(doc, 'StyleMap')]) {
    if (style.id) styles.set('#' + style.id, style)
  }

  const features = []
  let skipped = 0
  for (const placemark of all(doc, 'Placemark')) {
    const result = collectShapes(placemark)
    skipped += result.skipped
    if (!result.shapes.length) {
      if (!result.skipped) skipped++
      continue
    }
    const geometries = result.shapes.map(({ type, points }) => ({
      type: ['Track', 'LinearRing'].includes(type) ? 'LineString' : type, coordinates: points,
    }))
    const props = Object.fromEntries(properties(placemark))
    for (const key of ['name', 'description']) {
      if (content(placemark, key)) props[key] = content(placemark, key)
    }
    const style = styleFor(placemark, styles)
    if (style.icon) props['marker-color'] = style.icon
    if (style.line) {
      props.stroke = style.line.hex
      props['stroke-opacity'] = style.line.opacity
    }
    if (style.width !== 4) props['stroke-width'] = style.width
    if (style.fill) {
      props.fill = style.fill.hex
      props['fill-opacity'] = style.fill.opacity
    }
    if (!style.filled) props.fill = 'none'
    if (!style.outlined) props.stroke = 'none'
    const geometry = geometries.length === 1 ? geometries[0] : { type: 'GeometryCollection', geometries }
    const feature = { type: 'Feature', properties: props, geometry }
    if (placemark.id) feature.id = placemark.id
    features.push(feature)
  }
  return { collection: { type: 'FeatureCollection', features }, skipped }
}
