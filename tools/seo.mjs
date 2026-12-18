export const escape = str => str.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
export const json = value => JSON.stringify(value).replaceAll('<', '\\u003c')

export function metadata(data, canonical, origin) {
  const appId = canonical + '#app'
  const ending = { zh: '。', ja: '。', hi: '। ', bn: '। ', th: ' ' }[data.lang] ?? '. '
  const privacyAnswer = data.local + ending + data.privacyText
  const questions = [
    [data.what, data.about],
    [data.shapeQuestion, data.shapeAnswer],
    [data.privacyQuestion, privacyAnswer],
    [data.offline, data.offlineText],
    [data.urlQuestion, data.urlError],
  ]
  // The visible FAQ and the machine-readable answers must stay identical.
  const faqItems = questions.map(([question, answer]) =>
    '<details><summary>' + escape(question) + '</summary><p>' + escape(answer) + '</p></details>'
  ).join('\n          ')
  const ampFaq = questions.map(([question, answer]) =>
    '<h3>' + escape(question) + '</h3><p>' + escape(answer) + '</p>'
  ).join('\n      ')

  const webApplication = {
    '@context': 'https://schema.org', '@type': 'WebApplication', '@id': appId,
    name: data.title, url: canonical, inLanguage: data.lang, description: data.summary,
    applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any',
    browserRequirements: 'JavaScript', isAccessibleForFree: true, image: origin + 'og.png',
    featureList: [
      data.open + ' (GeoJSON, JSON, KML, KMZ, GPX, ZIP, Shapefile)',
      data.url + ' (HTTPS)', data.provider, data.place, data.find,
      data.edit + ' · ' + data.coordinates, data.download + ' GeoJSON',
    ],
    publisher: {
      '@type': 'Organization', '@id': origin + '#organization', name: 'GeoJSON Viewer',
      url: origin, logo: origin + 'assets/logo.png',
    },
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  }
  const faqPage = {
    '@context': 'https://schema.org', '@type': 'FAQPage', '@id': canonical + '#faq',
    name: data.faq, url: canonical + '#faq', inLanguage: data.lang, about: { '@id': appId },
    mainEntity: questions.map(([name, text]) => ({
      '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text },
    })),
  }
  return {
    privacyAnswer: escape(privacyAnswer), faqItems, ampFaq,
    structured: json(webApplication), structuredFaq: json(faqPage),
  }
}
