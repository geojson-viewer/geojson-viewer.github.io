// Keep tile parameters independent of the browser locale. Only published
// language/region pairs may be interpolated into a provider URL.
const regions = {
  ar: 'SA', az: 'AZ', bg: 'BG', bn: 'BD', cs: 'CZ', da: 'DK', de: 'DE', el: 'GR',
  en: 'US', es: 'ES', fa: 'IR', fi: 'FI', fr: 'FR', he: 'IL', hi: 'IN', hr: 'HR',
  hu: 'HU', id: 'ID', it: 'IT', ja: 'JP', ko: 'KR', ms: 'MY', nb: 'NO', nl: 'NL',
  pl: 'PL', pt: 'BR', ro: 'RO', ru: 'RU', sk: 'SK', sv: 'SE', sw: 'KE', th: 'TH',
  tr: 'TR', uk: 'UA', vi: 'VN', zh: 'CN',
}
const bing = new Set('ar bg cs da de el en es fi fr he hi hu it ja ko nb nl pl pt ru sv th tr uk vi zh'.split(' '))

export function mapLanguage(value) {
  const lang = typeof value === 'string' && Object.hasOwn(regions, value) ? value : 'en'
  const region = regions[lang]
  return {
    lang, region,
    google: ({ he: 'iw', nb: 'no', zh: 'zh-CN' })[lang] || lang,
    market: bing.has(lang) ? lang + '-' + region : 'en-US',
    yandex: ['tr', 'ru', 'uk'].includes(lang) ? lang + '_' + region : 'en_US',
    amap: lang === 'zh' ? 'zh_cn' : 'en',
  }
}
