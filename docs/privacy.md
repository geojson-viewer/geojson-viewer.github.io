# Privacy and sponsorship

## Data paths

The application reads and edits files in memory. It has no file upload endpoint. The service worker has an explicit allowlist of application files and excludes user documents, search results and map tiles. The host still serves the application and receives ordinary page requests.

For sensitive data, choose **Map privacy → No basemap** before opening the file. Selecting this option clears active overlays. Online basemap and overlay providers see your IP address and the tiles covering the area in view. Re-enabling an overlay also enables its network requests. **Find a place** sends the search text to [Photon](https://github.com/komoot/photon) after you type at least three characters and pause for 450 milliseconds. The separate **Features** search stays on your device. When opening an HTTPS link the browser contacts that server directly.

## Optional analytics

The first-visit card offers **Accept all** and **Customize**. Uncheck the usage box under **Customize** and save to turn off both scripts. Closing the card also declines tracking. Both checkboxes start checked in the draft. Scripts load only after accepting or saving the selection. The recorder requires the analytics script. You can keep usage statistics and turn recording off. Reopen **Map privacy** to edit a saved choice. Scripts run only on the production host in a top-level page without a query or fragment. Do Not Track and Global Privacy Control prevent loading.

The viewer area, file input, notices and dialogs have the recorder's `rr-block` class. These areas include filenames, the map, searches, archive choices, the URL input and editing fields. Masking alone cannot isolate a third-party script running in the same page. Keep analytics disabled when processing sensitive files. Revisit **Map privacy** to withdraw consent. An active recorder stops when the page reloads, so download your edits first.

Theme and consent settings use local storage. If it is unavailable, analytics stays off. User files and provider keys are not written to local storage.

## Sponsors

Use **Your ad here** on the site to ask about placement. The current inquiry link opens a public GitHub issue draft. Please omit private details.

To publish an approved banner, place a PNG, JPEG or WebP in `banners/` and add an entry to `banners` in [src/sponsors.js](../src/sponsors.js). Each entry has a descriptive `name`, the local image filename in `image`, and an HTTPS destination in `url`. Set the original image width and height to reserve space while it loads. Links carry the sponsored and nofollow attributes. The sidebar moves below the viewer on smaller screens.

The BeniTanı link uses `utm_source=geojson-viewer.github.io`, `utm_medium=banner` and `utm_campaign=right_banner` on all screen sizes. The image loads from this site. The destination receives these fixed tags when you follow the link.

To enable email inquiries, configure `emailParts` in the same file. The dialog joins the parts when opened. This reduces exposure to simple address scrapers, but the address is still public.
