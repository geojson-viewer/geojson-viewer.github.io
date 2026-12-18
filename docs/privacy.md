# Privacy and sponsorship

## Data paths

The application reads and edits files in memory. It has no file upload endpoint. The service worker has an explicit allowlist of application files and excludes user documents, search results and map tiles. The host still serves the application and receives ordinary page requests.

For sensitive data, choose **Map privacy → No basemap** before opening the file. Selecting this option clears active overlays. Online basemap and overlay providers see your IP address and the tiles covering the area in view. Re-enabling an overlay also enables its network requests. **Find a place** sends the search text to [Photon](https://github.com/komoot/photon) after you type at least three characters and pause for 450 milliseconds. The separate **Features** search stays on your device. When opening an HTTPS link the browser contacts that server directly.

## Optional analytics

The first-visit card at the bottom of the page offers **Accept all** and **Customize**. **Customize** expands the same card to show the basemap and analytics settings. The page stays interactive. Uncheck the usage box under **Customize** and save to turn off both scripts. Closing the initial prompt declines tracking. Closing the expanded panel or pressing Escape discards the draft and restores the previous choice. Both checkboxes start checked in the draft. Scripts load only after accepting or saving the selection. The recorder requires the analytics script. You can keep usage statistics and turn recording off. Reopen **Map privacy** to edit a saved choice. Scripts run only on the production host in a top-level page without a query or fragment. Do Not Track and Global Privacy Control prevent loading.

The viewer area, file input, notices and dialogs have the recorder's `rr-block` class. These areas include filenames, the map, searches, archive choices, the URL input and editing fields. Masking alone cannot isolate a third-party script running in the same page. Keep analytics disabled when processing sensitive files. Revisit **Map privacy** to withdraw consent. An active recorder stops when the page reloads, so download your edits first.

Theme and consent settings use local storage. If it is unavailable, analytics stays off. User files and provider keys are not written to local storage.

## Sponsors

Banner placement costs **US$19 per month**. Select **Your ad here** to see the email contact and open a draft in your email app. The subject is **Advertising on GeoJSON Viewer** in every language. The viewer assembles the address from `emailParts` when the dialog opens and clears it on close. This limits simple scraping. The address is still public.

Configure `monthlyPriceUSD` and `banners` in [src/sponsors.js](../src/sponsors.js). Each banner needs a descriptive `name`, a local PNG, JPEG or WebP filename in `image`, and an HTTPS destination in `url`. Put the artwork in `banners/` and supply its original width and height to reserve space. Links use `sponsored` and `nofollow`. The placement inquiry card comes first, followed by active banners in configuration order. The sidebar moves below the viewer on smaller screens.

### Scheduling

Set `expiresAt` on an individual banner to an ISO timestamp with a UTC offset or `Z`. For example, this entry stops appearing at midnight in Türkiye on 1 January 2027.

```js
{
  name: 'Example',
  image: 'example.png',
  url: 'https://example.org/',
  expiresAt: '2027-01-01T00:00:00+03:00',
}
```

Omit `expiresAt`, set it to `null` or use an empty string to keep a banner active indefinitely. The viewer skips expired entries and timestamps without an explicit time zone. It checks the device clock when the page loads, when the deadline arrives and when the tab resumes. Expiry hides the placement without another deployment. The image file remains publicly accessible until removed from the site.

The BeniTanı banner links to [the download page](https://benitaniapp.com/download) with `utm_source=geojson-viewer.github.io`, `utm_medium=banner` and `utm_campaign=right_banner`. It has no expiry date. The image loads locally. When a visitor clicks this banner, `attributeClicks` allows the browser to send the site origin as the referrer and adds the page language as `utm_content` (for example, `de--right-banner`). An existing `utm_content` value takes precedence.
