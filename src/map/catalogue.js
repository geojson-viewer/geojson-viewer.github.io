// Some providers serve transparent detail tiles. Keep them independent of
// the basemap so users can compare routes and imagery without losing their features.
export function addMaps(layers, osm) {
  const credit = (url, name) => '© <a href="https://' + url + '">' + name + '</a>'
  const bySA = version => '<a href="https://creativecommons.org/licenses/by-sa/' + version + '/">CC BY-SA ' + version + '</a>'
  const osmStyle = (domain, label) => osm + ' · ' + credit(domain, label)
  const rail = osmStyle('www.openrailwaymap.org/', 'OpenRailwayMap') + ' · ' + bySA('2.0')
  for (const [id, name] of [
    ['standard', 'Infrastructure'], ['maxspeed', 'Speed limits'], ['signals', 'Signals'],
    ['electrification', 'Electrification'], ['gauge', 'Track gauge'],
  ]) {
    layers['rail-' + id] = {
      name: 'OpenRailwayMap · ' + name, group: 'OpenRailwayMap', overlay: true, maxNativeZoom: 19,
      url: 'https://tiles.openrailwaymap.org/' + id + '/{z}/{x}/{y}.png', attribution: rail,
      background: 'rail-background.png',
    }
  }
  for (const [id, name] of [
    ['hiking', 'Hiking'], ['cycling', 'Cycling'], ['mtb', 'Mountain biking'],
    ['riding', 'Horse riding'], ['skating', 'Inline skating'], ['slopes', 'Ski slopes'],
  ]) {
    layers['trail-' + id] = {
      name: 'Waymarked Trails · ' + name, group: 'Waymarked Trails', overlay: true, maxNativeZoom: 18,
      url: 'https://tile.waymarkedtrails.org/' + id + '/{z}/{x}/{y}.png',
      attribution: osmStyle('waymarkedtrails.org/', 'Waymarked Trails') + ' · ' + bySA('3.0'),
    }
  }
  Object.assign(layers, {
    sea: {
      name: 'OpenSeaMap', overlay: true, maxNativeZoom: 18, background: 'sea-background.png',
      attribution: osmStyle('www.openseamap.org/', 'OpenSeaMap contributors'),
      url: 'https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png',
    },
    snow: {
      name: 'OpenSnowMap · Pistes', overlay: true, maxNativeZoom: 18,
      attribution: osmStyle('www.opensnowmap.org/', 'OpenSnowMap') + ' · ' + bySA('2.0'),
      url: 'https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png',
    },
    cyclolite: {
      ...layers.cycle, name: 'CyclOSM Lite', overlay: true,
      url: 'https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm-lite/{z}/{x}/{y}.png',
    },
    'osm-fr': {
      name: 'OSM France', maxNativeZoom: 20, attribution: osmStyle('www.openstreetmap.fr/', 'OSM France'),
      url: 'https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png',
    },
    'osm-de': {
      name: 'OSM Deutschland', maxNativeZoom: 19, attribution: osmStyle('openstreetmap.de/', 'OSM Deutschland'),
      url: 'https://tile.openstreetmap.de/{z}/{x}/{y}.png',
    },
    'osm-ch': {
      name: 'OSM Switzerland', country: 'CH', bounds: [[45.8, 5.96], [47.82, 10.5]], minNativeZoom: 6,
      maxNativeZoom: 18, url: 'https://tile.osm.ch/switzerland/{z}/{x}/{y}.png',
      attribution: osmStyle('www.osm.ch/', 'Swiss OpenStreetMap Association'),
    },
    transit: {
      name: 'ÖPNVKarte · Transit', maxNativeZoom: 18,
      url: 'https://tileserver.memomaps.de/tilegen/{z}/{x}/{y}.png',
      attribution: osmStyle('memomaps.de/', 'MeMoMaps') + ' · ' + bySA('2.0'),
    },
    mtb: {
      name: 'MTBmap Europe', country: '150', maxNativeZoom: 18, bounds: [[34, -25], [72, 45]],
      url: 'https://tile.mtbmap.cz/mtbmap_tiles/{z}/{x}/{y}.png',
      attribution: osmStyle('mtbmap.cz/', 'MTBmap.cz') + ' · USGS',
    },
  })

  for (const [id, name, code, session] of [
    ['satellite', 'Satellite', 's', { mapType: 'satellite' }],
    ['hybrid', 'Hybrid', 'y', { mapType: 'satellite', layerTypes: ['layerRoadmap'] }],
    ['terrain', 'Terrain', 'p', { mapType: 'terrain', layerTypes: ['layerRoadmap'] }],
    ['labels', 'Roads & labels', 'h'],
  ]) {
    layers['google-' + id] = {
      name: 'Google ' + name, group: 'Google', overlay: code === 'h', maxNativeZoom: 20,
      attribution: layers.google.attribution, url: layers.google.url.replace('lyrs=m', 'lyrs=' + code),
      ...(session ? { key: 'google', session, format: 'jpg' } : {}),
    }
  }
  layers['yandex-labels'] = {
    name: 'Yandex · Labels', group: 'Yandex', overlay: true, maxNativeZoom: 19,
    url: layers.yandex.url.replace('l=map', 'l=skl'), attribution: layers.yandex.attribution,
  }
  layers['yandex-satellite'] = {
    name: 'Yandex Satellite', group: 'Yandex', maxNativeZoom: 19, projection: 'EPSG3395', format: 'jpg',
    url: 'https://sat01.maps.yandex.net/tiles?l=sat&x={x}&y={y}&z={z}', attribution: layers.yandex.attribution,
  }
  layers['yandex-hybrid'] = {
    ...layers['yandex-satellite'], name: 'Yandex Hybrid', labels: 'yandex-labels',
    sample: 'yandex-labels.png', background: 'yandex-satellite.jpg',
  }

  const bing = credit('www.bing.com/maps', 'Microsoft Bing Maps')
  for (const [id, name, style] of [
    ['road', 'Road', 'G,TW,L&og=503&cstl=rd'], ['vector', 'Road · Vivid', 'G,TW,L&og=503&cstl=vb'],
    ['light', 'Light · No labels', 'G,TW,RL&og=503&cstl=rd'], ['plain', 'Vivid · No labels', 'G,TW,RL&og=503&cstl=vb'],
    ['aerial', 'Aerial', 'A&og=503'], ['hybrid', 'Hybrid', 'A,G,L&og=503'],
  ]) {
    layers['bing-' + id] = {
      name: 'Bing ' + name, group: 'Bing', maxNativeZoom: 19, attribution: bing, quadkey: true,
      format: style.startsWith('A') ? 'jpg' : 'png',
      url: 'https://t0.dynamic.tiles.ditu.live.com/comp/ch/{q}?mkt={market}&n=z&it=' + style,
    }
  }

  for (const [slug, name, service, zoom, overlay = false] of [
    ['street', 'Streets', 'World_Street_Map', 19], ['topo', 'Topographic', 'World_Topo_Map', 19],
    ['physical', 'Physical', 'World_Physical_Map', 8], ['terrain', 'Terrain', 'World_Terrain_Base', 9],
    ['ocean', 'Ocean', 'Ocean/World_Ocean_Base', 13], ['light', 'Light Gray', 'Canvas/World_Light_Gray_Base', 16],
    ['dark', 'Dark Gray', 'Canvas/World_Dark_Gray_Base', 16], ['natgeo', 'National Geographic', 'NatGeo_World_Map', 16],
    ['relief', 'Shaded Relief', 'World_Shaded_Relief', 13], ['hillshade', 'Hillshade', 'Elevation/World_Hillshade', 16],
    ['borders', 'Boundaries & places', 'Reference/World_Boundaries_and_Places', 16, true],
    ['transport', 'Transportation', 'Reference/World_Transportation', 19, true],
  ]) {
    const host = slug === 'hillshade' ? 'services' : 'server'
    const serviceUrl = host + '.arcgisonline.com/ArcGIS/rest/services/' + service + '/MapServer'
    layers['esri-' + slug] = {
      name: 'Esri ' + name, group: 'Esri', maxNativeZoom: zoom, overlay, format: overlay ? 'png' : 'jpg',
      url: 'https://' + serviceUrl + '/tile/{z}/{y}/{x}',
      attribution: credit(serviceUrl, slug === 'natgeo' ? 'National Geographic, Esri & contributors' : 'Esri & contributors'),
    }
  }

  const china = { country: 'CN', bounds: [[18, 73.5], [53.6, 135.1]], projection: 'GCJ02', maxNativeZoom: 18 }
  for (const [id, name, server, style] of [
    ['amap', 'Streets', 'webrd', '8'], ['amap-plain', 'No labels', 'webrd', '8&ltype=11'],
    ['amap-aerial', 'Satellite', 'webst', '6'], ['amap-roads', 'Roads', 'webst', '8'],
    ['amap-lines', 'Roads · No labels', 'webst', '8&ltype=11'],
  ]) {
    // The English street endpoint needs the full "scale" parameter. The
    // unlabelled style only honours ltype with its original Chinese template.
    const query = id === 'amap'
      ? 'lang={amap}&size=1&scale=1&style=8&x={x}&y={y}&z={z}'
      : 'x={x}&y={y}&z={z}&lang=' + (id === 'amap-roads' ? '{amap}' : 'zh_cn') + '&size=1&scl=1&style=' + style
    layers[id] = {
      ...china, name: 'AMap ' + name, attribution: credit('www.amap.com/', 'AutoNavi'),
      url: 'https://' + server + '01.is.autonavi.com/appmaptile?' + query,
      format: style === '6' ? 'jpg' : 'png', overlay: server === 'webst' && style !== '6',
    }
  }
  layers.tencent = {
    ...china, name: 'Tencent Maps', attribution: credit('map.qq.com/', 'Tencent'), format: 'jpg',
    url: 'https://rt0.map.gtimg.com/realtimerender?z={z}&x={x}&y={-y}&type=vector&style=0',
  }
}
