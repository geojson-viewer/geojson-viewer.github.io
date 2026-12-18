# Map services

The [core catalogue](../src/map/layers.js) and [additional maps](../src/map/catalogue.js) define the tile address, zoom range and visible attribution of each map. The [square samples](../assets/map-layers/) are served from this site and cached on first use. Opening the gallery sends no requests to map providers. Selecting a layer preserves the current view and GeoJSON geometry. Selecting **No basemap** clears active overlays and stops tile requests. Turning an overlay back on contacts its provider even when the background is empty.

## Choosing maps

The panel has 60 basemaps, a blank background and 20 optional overlays. Search within each tab by provider or style. The selection stays in memory through editing and document changes. Regional coverage includes Türkiye, Switzerland, Europe and China. The original document coordinates stay unchanged.

The [OpenStreetMap wiki](https://wiki.openstreetmap.org/wiki/Raster_tile_providers), [Leaflet providers](https://github.com/leaflet-extras/leaflet-providers) and [java_map_download source definitions](https://github.com/lytsfeng/java_map_download/tree/main/Web/src/app/map/source) supplied candidates for testing. Individual sample requests verify only the tested location, zoom and date. Availability, use conditions and imagery credits can change.

| Family | Choices and constraints |
| --- | --- |
| [OpenRailwayMap](https://wiki.openstreetmap.org/wiki/OpenRailwayMap/API) | Transparent infrastructure, speed limits, signals, electrification and track gauge. OpenStreetMap data and OpenRailwayMap style under CC BY-SA 2.0. The public server is for light, public, noncommercial use. For a for-profit deployment, host the tiles or arrange another service. |
| [Waymarked Trails](https://waymarkedtrails.org/) | Hiking, cycling, mountain biking, horse riding, skating and ski slopes. Transparent tiles can be blank outside mapped routes. |
| [OpenSeaMap](https://www.openseamap.org/), [OpenSnowMap](https://www.opensnowmap.org/), [CyclOSM](https://www.cyclosm.org/) | Seamarks, ski pistes and bicycle details. These are reference layers. Do not rely on them for safety-critical navigation. |
| [ÖPNVKarte](https://memomaps.de/), [MTBmap](https://mtbmap.cz/), OSM country styles | Transit, mountain biking in Europe, German and French styles, Swiss regional tiles. |
| [Google](https://developers.google.com/maps/documentation/tile/session_tokens) | Roadmap, satellite, hybrid and terrain use the original raster endpoint with m, s, y and p. A supplied API key opens the matching session with the optional road layer for terrain and hybrid. The standalone h labels overlay uses the direct address. |
| [Yandex](https://yandex.com/maps-api/docs/tiles-api/request.html) | Streets and labels use Web Mercator. The direct satellite service returns ellipsoidal tiles, so their request area and placement use EPSG:3395. Hybrid adds the labels layer. The optional API key applies to the street layer. |
| [Bing](https://learn.microsoft.com/en-us/bingmaps/articles/bing-maps-tile-system) | Two road styles with and without labels, aerial and hybrid. The tile address encodes the x/y bits as a quadkey. Direct hosts are legacy endpoints. |
| [Esri](https://www.arcgis.com/home/) | Streets, topographic, physical, terrain, ocean, light and dark gray, National Geographic, relief and hillshade. Boundaries and transportation can be toggled separately. Each map links to its service metadata. |
| [AMap](https://www.amap.com/), [Tencent](https://map.qq.com/) | Regional streets, aerial and road details. The [projection adapter](../src/map/projection.js) uses [gcoord](https://github.com/hujiulong/gcoord) for approximate GCJ-02 alignment and Leaflet's inverted row for Tencent. The adjustment affects the tile grid only. Check local alignment near coverage boundaries. |

The reference Baidu host failed HTTPS certificate verification. Mapbox Streets v6 returned 401 and uses vector PBF tiles. Tianditu WMTS returned 418 without a key. The OpenSnowMap base sample contained an access-denied image even with status 200. These sources are excluded. The available OpenSnowMap pistes overlay is independent.

## Map language

[Map language settings](../src/map/language.js) use the selected page language in both the viewer and the editor. Google uses the [map language](https://developers.google.com/maps/faq#languagesupport) and region, including in keyed sessions. Yandex groups streets, satellite and hybrid together. Its street and hybrid labels use [supported locales](https://yandex.com/maps-api/docs/tiles-api/request.html) for English, Russian, Turkish and Ukrainian. [Bing](https://learn.microsoft.com/en-us/bingmaps/v8-web-control/creating-and-hosting-map-controls/setting-map-control-parameters) uses a supported market. [AMap](https://lbs.amap.com/api/Javascript-api/reference/map) uses Chinese or English.

Unknown language codes and unsupported provider combinations request English. Providers can still show local names where translations are missing. Fixed-language tiles, satellite photographs and local gallery thumbnails do not change with the interface language.

## Core sources

| Group | Access and attribution |
| --- | --- |
| [OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) | Default street layer. Credit OpenStreetMap contributors. Use normal browser caching and avoid prefetching. |
| [OpenTopoMap](https://opentopomap.org/about) | Terrain, OpenStreetMap contributors, SRTM and OpenTopoMap cartography. |
| [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) | Aerial imagery with Esri and imagery provider credits. |
| [OSM France](https://www.openstreetmap.fr/usage/) | CyclOSM and Humanitarian styles. Check the host's nonprofit and traffic requirements before adding commercial sponsorship. |
| [İstanbul Büyükşehir Belediyesi](https://sehirharitasi.ibb.gov.tr/) | Street, aerial 2020, dark, monochrome, aerial 2015 and relief tiles for the İstanbul area. All six layers use the direct municipal cache at `cbssrcache.ibb.gov.tr`. The 2015 and relief paths start with `Uydu_2015` and `KabartmaHarita` respectively. Zoom is decimal and tile rows and columns use eight hexadecimal digits. |
| [CARTO](https://docs.carto.com/faqs/carto-basemaps) | Positron, Dark Matter, unlabelled and Voyager use the original raster addresses. The server can return a key-required image. Credit CARTO and OpenStreetMap. |
| [Thunderforest](https://www.thunderforest.com/docs/map-tiles-api/) | Cycle, transport, transport dark, landscape, outdoors, atlas, pioneer, neighbourhood and mobile atlas require an API key. Credit Thunderforest and OpenStreetMap. |
| [Yandex Maps](https://yandex.com/maps-api/docs/tiles-api/request.html) | The map requests spherical Web Mercator tiles to align with [Leaflet’s default CRS](https://leafletjs.com/reference.html#crs-epsg3857). A key switches to the Tiles API with the same projection. |
| [Google Maps](https://developers.google.com/maps/documentation/tile/2d-tiles-overview) | The original roadmap tile address is the default. With a Map Tiles API key the viewer requests a session and viewport credits. |
| [Waze](https://www.waze.com/) | Waze, Waze Live and Waze IL use their respective tile hosts. |

## Layer panel and keys

The panel inside the map groups six İstanbul layers under Türkiye. **OpenStreetMap** uses the standard tile host. **OpenStreetMap (Backup)** is a manual alternative using the lettered hosts. Both show the same map. Every card selects a layer directly. The local previews illustrate map styles and do not reflect real-time service availability.

The **API key** section is optional. The [defaults](../src/map/defaults.js) include a public Thunderforest browser key. Other providers start with their original addresses. Overrides are masked and stay in the current page's memory. Clear a field and apply to restore its default. Every client-side key can be observed in browser requests. Use provider domain restrictions and quotas where available.

Some sources are legacy or unofficial endpoints. Verify usage rights and attribution with each provider before deployment, particularly for sponsored use. Tile availability depends on coverage, credentials, network and provider policy. Failed tiles leave the local geometry accessible.

Add new tile templates and trusted attribution HTML in the catalogue. Rebuild to refresh the image host allowlist. Use `hex: true` for compatible İstanbul caches.

## Preview sources

The gallery uses static samples, independent of the open file. The extra maps use samples from the listed services. Berlin railway and Hamburg seamark previews use a matching OpenStreetMap background. Yandex Hybrid combines the satellite and label samples. Each provider retains its own rights. Check the provider's terms before reusing a sample elsewhere.

- [Thunderforest](https://www.thunderforest.com/maps/) publishes examples of its nine styles used here. The CARTO samples come from its [basemap style catalogue](https://github.com/CartoDB/basemap-styles/tree/master/cartocss/web-styles).
- The original [Google](https://developers.google.com/maps/documentation/maps-static/start) and [Yandex](https://yandex.ru/dev/jsapi-v2-1/doc/en/v2-1/dg/concepts/geoobjects) examples come from their documentation.
- [İstanbul's city map](https://sehirharitasi.ibb.gov.tr/) supplies the archive and relief previews. The street, 2020 aerial, gray and dark samples show the Golden Horn.
- OpenStreetMap, OpenTopoMap, OSM France, Esri and Waze samples come from the services listed above. Waze and Waze Live share an identical sample. Waze IL uses a view of Tel Aviv.

## Place search

[Leaflet GeoSearch](https://github.com/smeijer/leaflet-geosearch) supplies the Photon provider. Suggestions appear below the in-map search field after a short pause. Results are rendered as text. The public [Photon instance](https://github.com/komoot/photon) is for occasional use. Before sustained traffic, configure your own host in [geo.js](../src/map/geo.js). The separate **Features** filter searches only the local document.
