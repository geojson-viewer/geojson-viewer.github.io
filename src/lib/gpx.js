import { gpx } from '@tmcw/togeojson'

export function convertGpx(text) {
  if (/<!DOCTYPE/i.test(text)) throw Error()
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.documentElement.localName !== 'gpx' || doc.getElementsByTagNameNS('*', 'parsererror').length) throw Error()
  return gpx(doc)
}
