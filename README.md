# GeoJSON Viewer

[Open GeoJSON Viewer](https://geojson-viewer.github.io/) · [Istanbul sample](assets/istanbul.geojson) · [SVG logo](assets/logo.svg) · [PNG logo](assets/logo.png)

Open a local GeoJSON file or an HTTPS link, explore its features on a map, and edit coordinates and properties. Download your changes as GeoJSON. The viewer runs in your browser, supports 36 languages and also imports KML, KMZ, GPX and ZIP files including Shapefiles.

For sensitive locations, choose **Map privacy → No basemap** before opening the file. Online map providers see the area in view. Analytics and session replay are optional.

## Development

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Visit [the local viewer](http://127.0.0.1:47833/). Use `pnpm build` to generate the static site in `dist/`.

## Documentation

- [Opening, editing and exporting files](docs/viewer.md)
- [Maps, provider keys and place search](docs/maps.md)
- [Privacy, analytics and sponsors](docs/privacy.md)
- [Languages, SEO, AMP and Pages deployment](docs/deployment.md)
- [Local tests and the browser matrix](docs/testing.md)
