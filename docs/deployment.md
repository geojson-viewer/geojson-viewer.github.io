# Building and publishing

The production site is [GeoJSON Viewer](https://geojson-viewer.github.io/). The [workflow](../.github/workflows/test.yml) uses GitHub Pages with **Settings → Pages → Source → GitHub Actions**. On a pull request it builds and tests without deploying. On `main`, the deployment job publishes the same `dist/` artifact after all browser jobs pass. Only the deployment job can write to Pages.

## Local commands

Use Node 22 and the pnpm version in [package.json](../package.json). On Windows, use `pnpm.cmd` if script execution is disabled.

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm build
pnpm check:site
pnpm validate:amp
pnpm preview
```

Run one server at a time at [localhost](http://127.0.0.1:47833/). Development uses nodemon to rebuild in `.cache/dev/` on edits and serves a pass-through worker. Running tests can safely rebuild `dist/` while the development server is open. Refresh to see changes. Preview rebuilds the minified site with its production service worker. The output directory is replaced on every build.

## Editing the site

- Edit [the main template](../src/index.html) and [the AMP template](../src/amp.html) in `src/`. Keep the Google ownership meta tag. The AMP version includes a sandboxed viewer and a direct link to the full application.
- The translation files in [src/locales](../src/locales) supply visible copy, control labels, validation errors and search descriptions. To add a language, copy the English JSON to a two-letter filename, update `lang`, set `name` to the native language name and translate each string. Review text direction, word wrapping and character support.
- The language picker uses local SVG artwork from [flag-icons](https://github.com/lipis/flag-icons). The build selects one flag per region from the same locale data as the Open Graph tags, includes the MIT license and caches the images for offline use. Language names and codes determine navigation.
- Register its region in [map language settings](../src/map/language.js). Include it only in the provider lists that support it. Run `pnpm check:site` to validate the locale and fallback codes.
- [The build](../tools/build.mjs) generates the root English page, other languages at `/{lang}/`, and a corresponding `amp/` under each route. It outputs localized manifests, WebApplication structured data, Open Graph tags, Twitter cards, canonical URLs and [reciprocal language links](https://developers.google.com/search/docs/specialty/international/localized-versions) including `x-default`. The sitemap lists canonical pages only, with all alternate languages. The root robots file points to that sitemap.
- [Metadata generation](../tools/seo.mjs) builds a WebApplication and a [FAQPage](https://schema.org/FAQPage) for each language. Each question and answer is also rendered in the regular and AMP pages. Keep these in sync when adding translations. The application identifies its publisher, supported actions, JavaScript requirement and free access. [Google retired FAQ rich results in May 2026](https://developers.google.com/search/updates). The markup describes the visible content for consumers that read it.
- Existing public paths including `/`, `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest`, `/sw.js`, `/og.png`, `/src/*.js`, `/src/styles.css`, `/vendor/`, `/assets/` and `/icons/` are preserved. The domain and URL structure are configured in the build script.
- [Page styles](../src/styles.css) load with the document. [Viewer styles](../src/map/viewer.css) and the Leaflet stylesheet load alongside Leaflet when a map opens. The offline worker still caches all three stylesheets. The upload background is preloaded from `/assets/map.svg`.
- esbuild minifies JavaScript and CSS and bundles package dependencies. Local scripts, styles, module imports and the service worker registration share a `?v=` value derived from the generated site and worker source. Identical builds reuse the same URLs. The build leaves third-party scripts and canonical page URLs unchanged.
- On refresh, the service worker checks for current HTML and falls back to a saved page offline. It caches the exact versioned asset URLs. A new worker activates after its offline files are ready, without reloading a visitor's open document. Keep the asset list in the build up to date when adding offline resources.
- `pnpm vendor` regenerates the checked-in Leaflet, fflate and DM Sans assets and licenses. The build copies license files from the bundled dependencies into the deployment artifact. Use `node tools/artwork.mjs` to regenerate the PNG logo, app icons and sharing image from the SVG logo.

Check the [browser test guide](testing.md) before publishing. After deployment, verify the live canonical pages, the verification tag and the sitemap. Search Console can take time to process a successful fetch.
