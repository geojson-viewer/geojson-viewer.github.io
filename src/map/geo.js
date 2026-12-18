import { PhotonProvider } from 'leaflet-geosearch/providers'

// Never send a file's placemarks or bounds.
const provider = new PhotonProvider({ params: { limit: 6 } })
export async function findPlaces(query) {
  const results = await provider.search({ query })
  return results.filter(p => p.label && Number.isFinite(p.x) && Number.isFinite(p.y))
}
