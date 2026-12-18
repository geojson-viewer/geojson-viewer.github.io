# Browser tests

Run `pnpm install --frozen-lockfile`, then `pnpm exec playwright install chromium firefox webkit`. Run `pnpm test` for the default suite. It builds the site and serves only `dist/` on a separate port (47834). The tests mock tile providers, geocoding and remote files. Fixtures cover GPX tracks, GeoJSON, ZIP selection, draft imports, overlay composition, projected satellite and GCJ-02 tile alignment, a projected Shapefile with DBF attributes, KMZ extraction, coordinate editing, keyboard navigation and GeoJSON downloads with nested properties, geometry collections and feature IDs. They use a dedicated origin for the test that shuts down the server before opening a KMZ offline.

Each CI job shares three parallel workers across Chromium, Firefox and WebKit. These are Playwright builds for Linux. The operating system and ESR milestones guide version selection. The tests do not emulate the retired operating systems or run branded Safari.

| Target | Playwright | Chromium | Firefox | WebKit | Reason for inclusion |
| --- | --- | --- | --- | --- | --- |
| `dialog` | 1.22.2 | 102 | 99 | 15.4 | [Native dialogs](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog) and the fallback before dynamic viewport units |
| `win7` | 1.29.2 | 109 | 107 | 16.4 | [Last Chrome generation for Windows 7 and 8.1](https://support.google.com/chrome/thread/185534985/) |
| `esr115` | 1.37.1 | 116 | 115 | 17.0 | Firefox 115 ESR generation and WebKit 17 |
| `esr128` | 1.46.1 | 128 | 128 | 18.0 | Firefox 128 ESR generation and WebKit 18 |
| `shell` | 1.49.1 | 131 | 132 | 18.2 | [Chromium headless shell transition](https://github.com/microsoft/playwright/issues/33566) |
| `esr140` | 1.54.2 | 139 | 140 | 26.0 | Firefox 140 ESR generation and WebKit 26 |
| `esr153` | 1.62.0 | 151 | 153 | 26.5 | [Firefox 153 ESR generation](https://wiki.mozilla.org/Release_Management/Release_owners) |
| `current` | Root lockfile | 159 | 159 | 27.2 | Production development toolchain |

The full suite uses the published Leaflet 1.9.4 bundle. Each compatibility job also checks sample rendering, popups and provider attribution with Leaflet 1.7.1, 1.8.0 and 1.9.0. These releases span [changes to the UMD loader, canvas and attribution controls](https://github.com/Leaflet/Leaflet/blob/v1.9.4/CHANGELOG.md). The extra libraries are test fixtures only.

Each job runs the main scenarios and three additional Leaflet checks in each engine. A separate smoke test exercises each language in Chromium, Firefox and WebKit. It opens a local document at phone width, selects the map privacy option, opens the editor and checks its layout and translations. The eight jobs divide the sorted languages into groups of four or five, adding 108 checks across the workflow without more containers. The **Run workflow** option **Run every language on all eight browser generations** expands the language checks to 864. Locally, `pnpm exec playwright test tests/languages.spec.mjs` covers every language in the current engines. Set `ALL_LOCALES=true` to do the same with a compatibility runner.

The CI setup caches pnpm downloads by both lockfiles and packages the site and installed dependencies once. Parallel workers use [matching browser images](https://playwright.dev/docs/docker), avoiding additional package installs and browser downloads. New commits on a branch cancel superseded runs.

To run the compatibility checks locally, install the isolated fixtures and choose a target with its matching browser binaries available. Use the older runners only with the local site and mocked tile providers.

```sh
pnpm build
pnpm --dir tests/runners install --frozen-lockfile --ignore-scripts
pnpm test:compat --matrix
pnpm test:compat current
pnpm test:compat current --project=webkit
```

To check the published sitemap, after deploying the multilingual build, set `CHECK_PUBLISHED=1` and run `pnpm test --project=chromium -g "sitemap and robots"`. The check verifies the public IndexNow key and URL snapshot, HTTPS responses, XML namespace, page location, canonical link and verification tag. Search Console processing is a separate step.

The browser matrix is generated from the installed Playwright manifests and the distributions in [run.mjs](../tests/runners/run.mjs). Update the root dependency and matching Microsoft image together. Keep old versions in the separate lockfile with lifecycle scripts disabled. For a local historical run use the matching browser image and Node 22 as in [the workflow](../.github/workflows/test.yml).

Run `pnpm check:site` after a build to check every translation, reciprocal search link and JSON-LD object. Each localized FAQ must match the text in the ordinary and AMP documents. `pnpm validate:amp` checks all AMP documents with the AMP Project validator. It downloads the published validator unless `AMP_VALIDATOR` points to a local copy of `validator_wasm.js`.
