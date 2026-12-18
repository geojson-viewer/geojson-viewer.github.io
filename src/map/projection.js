import gcoord from 'gcoord'

// Only adjust the imagery. GeoJSON and Leaflet coordinates stay in WGS84.
export function quadkey({ x, y, z }) {
  let key = ''
  for (let bit = z - 1; bit >= 0; bit--) key += ((x >> bit) & 1) + 2 * ((y >> bit) & 1)
  return key
}

export function projectedTiles(L, projection, url, options) {
  const web = L.CRS.EPSG3857
  const ellipsoid = L.CRS.EPSG3395
  const gcj = projection === 'GCJ02'
  function translate(point, z, toSource) {
    if (!gcj) {
      const [from, to] = toSource ? [web, ellipsoid] : [ellipsoid, web]
      return to.latLngToPoint(from.pointToLatLng(point, z), z)
    }
    const { lng, lat } = web.pointToLatLng(point, z)
    const systems = toSource ? [gcoord.WGS84, gcoord.GCJ02] : [gcoord.GCJ02, gcoord.WGS84]
    const [x, y] = gcoord.transform([lng, lat], ...systems)
    return web.latLngToPoint(L.latLng(y, x), z)
  }

  // Leaflet 1.x uses the same pixel space to choose and place tiles. Project
  // the request bounds forward, then place each tile back on the Leaflet grid.
  const Projected = L.TileLayer.extend({
    _getTiledPixelBounds(center) {
      const bounds = L.TileLayer.prototype._getTiledPixelBounds.call(this, center)
      const z = this._tileZoom
      return L.bounds(translate(bounds.min, z, true), translate(bounds.max, z, true))
    },
    _getTilePos(coords) {
      return translate(coords.scaleBy(this.getTileSize()), coords.z, false).round().subtract(this._level.origin)
    },
  })
  const tiles = new Projected(url, options)
  tiles.on('tileloadstart', ({ tile, coords }) => {
    const start = coords.scaleBy(tiles.getTileSize())
    const end = start.add(tiles.getTileSize())
    const size = translate(end, coords.z, false).round().subtract(translate(start, coords.z, false).round())
    tile.style.width = size.x + 'px'
    tile.style.height = size.y + 'px'
  })
  return tiles
}
