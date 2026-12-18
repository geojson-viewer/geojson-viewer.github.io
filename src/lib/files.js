import { t } from './i18n.js'

export async function fetchDocument(input, signal) {
  const sample = !input
  try {
    const url = sample ? new URL('/assets/istanbul.geojson', location.href) : new URL(input)
    if ((!sample && url.protocol !== 'https:') || url.username || url.password) throw Error()
    const response = await fetch(url, {
      signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
    })
    if (!response.ok) throw Error()
    const blob = await response.blob()
    const name = url.pathname.split('/').pop() || 'map'
    if (/\.(?:km[zl]|geojson|json|gpx|zip)$/i.test(name)) return new File([blob], name)
    const head = (await blob.slice(0, 1024).text()).trimStart()
    const suffix = head.startsWith('PK') ? '.zip' : head.startsWith('{') ? '.geojson' :
      /<gpx[\s>]/i.test(head) ? '.gpx' : '.kml'
    return new File([blob], name + suffix)
  } catch {
    throw Error(sample ? t.error : t.urlError)
  }
}

export function downloadGeoJSON(json, name) {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/geo+json' }))
  const link = document.createElement('a')
  link.download = name.replace(/\.(?:km[zl]|geojson|json|gpx|zip|shp)$/i, '') + '.geojson'
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
