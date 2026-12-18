// The official 2D Tiles API requires a session and a credit for the visible area.
export async function googleTiles(map, key, sessionOptions, locale, signal, show, unavailable) {
  const endpoint = 'https://tile.googleapis.com/'
  const auth = new URLSearchParams({ key })
  const response = await fetch(endpoint + 'v1/createSession?' + auth, {
    method: 'POST', signal, credentials: 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mapType: 'roadmap', ...sessionOptions, language: locale.lang, region: locale.region }),
  })
  if (!response.ok) throw Error('Map session')
  const { session } = await response.json()
  if (!session || signal.aborted) return
  auth.set('session', session)
  let revision = 0
  async function update() {
    const id = ++revision
    const box = map.getBounds()
    const args = new URLSearchParams({
      session, key, zoom: map.getZoom(),
      north: Math.min(85.05112878, box.getNorth()), south: Math.max(-85.05112878, box.getSouth()),
      east: Math.min(180, box.getEast()), west: Math.max(-180, box.getWest()),
    })
    try {
      const info = await fetch(endpoint + 'tile/v1/viewport?' + args, { signal, credentials: 'omit' })
      if (!info.ok) throw Error('Map attribution')
      const { copyright } = await info.json()
      if (!copyright) throw Error('Missing attribution')
      if (!signal.aborted && id === revision) show(endpoint + 'v1/2dtiles/{z}/{x}/{y}?' + auth, copyright)
    } catch {
      if (!signal.aborted && id === revision) unavailable()
    }
  }
  map.on('moveend', update)
  signal.addEventListener('abort', () => map.off('moveend', update), { once: true })
  await update()
}
