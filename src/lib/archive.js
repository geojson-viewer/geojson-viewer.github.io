import { t } from './i18n.js'

export const extractionLimit = 256 * 1024 * 1024
const suffix = name => name.split('.').pop().toLowerCase()
const supported = /\.(?:shp|kml|kmz|geojson|json|gpx)$/i

export async function unpack(bytes, kmz, choose, budget = extractionLimit) {
  await import('/vendor/fflate.js')
  const { unzipSync } = window.fflate
  const entries = new Map()
  const invalid = kmz ? t.archive : t.zipError
  try {
    // Read the central directory first. Do not inflate attachments or unused datasets.
    unzipSync(bytes, { filter(entry) {
      const path = entry.name.replaceAll('\\', '/').toLowerCase()
      if (!/(^|\/)(__macosx\/|\.\.\/|\._)/.test(path) && !entries.has(path)) entries.set(path, entry)
      return false
    } })
  } catch {
    throw Error(invalid)
  }
  const candidates = [...entries.keys()].filter(path => kmz ? path.endsWith('.kml') : supported.test(path))
  if (!candidates.length) throw Error(invalid)
  const path = kmz ? candidates.find(path => path === 'doc.kml') || candidates[0] :
    candidates.length > 1 ? candidates[await choose(candidates.map(path => entries.get(path).name))] : candidates[0]
  if (path == null) return null
  const selected = entries.get(path)
  const type = suffix(selected.name)
  const files = [selected]
  if (type === 'shp') {
    for (const ext of ['dbf', 'prj', 'cpg']) {
      const sidecar = entries.get(path.slice(0, -3) + ext)
      if (sidecar) files.push(sidecar)
    }
  }
  for (const entry of files) {
    budget -= Math.max(entry.originalSize, entry.compression === 0 ? entry.size : 0)
    if (budget < 0) throw Error(t.tooLarge)
  }
  let data
  try {
    const wanted = new Set(files.map(entry => entry.name))
    const result = unzipSync(bytes, { filter: entry => wanted.delete(entry.name) })
    data = Object.fromEntries(files.map(({ name }) => [suffix(name), result[name]]))
  } catch {
    throw Error(invalid)
  }
  if (type === 'kmz') return unpack(data.kmz, true, choose, budget)
  return { type, bytes: type === 'shp' ? data : data[type], entry: selected.name }
}
