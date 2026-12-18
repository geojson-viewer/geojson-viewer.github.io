import { banners, emailParts } from '../sponsors.js'
import { t } from './i18n.js'

function deadline(value) {
  if (value == null || value === '') return Infinity
  // Require a time zone so every browser uses the same instant.
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(value)) return NaN
  return Date.parse(value)
}

function showBanners(container) {
  const scheduled = new Map()
  for (const { image, url, name, width, height, expiresAt, attributeClicks } of banners) {
    const end = deadline(expiresAt)
    if (!(end > Date.now())) continue
    if (!/^https:\/\//i.test(url) || !/^[\w.-]+\.(png|jpe?g|webp)$/i.test(image)) continue
    const link = document.createElement('a')
    link.href = url
    link.rel = 'sponsored nofollow noopener'
    if (attributeClicks) {
      const destination = new URL(url)
      if (!destination.searchParams.has('utm_content')) {
        destination.searchParams.append('utm_content', t.lang + '--right-banner')
        link.href = destination.href
      }
    } else {
      link.relList.add('noreferrer')
    }
    link.target = '_blank'
    const logo = width && height ? new Image(width, height) : new Image()
    logo.onerror = () => link.remove()
    logo.alt = name
    logo.src = '/banners/' + image
    link.append(logo)
    container.append(link)
    if (Number.isFinite(end)) scheduled.set(link, end)
  }
  if (!scheduled.size) return

  // One timer for the next deadline. Recheck when a suspended tab resumes.
  let timer
  function refresh() {
    clearTimeout(timer)
    const now = Date.now()
    let next = Infinity
    for (const [link, end] of scheduled) {
      if (end <= now || !link.isConnected) {
        link.remove()
        scheduled.delete(link)
      } else next = Math.min(next, end)
    }
    if (scheduled.size) {
      // Longer delays overflow the browser's signed 32-bit timer.
      timer = setTimeout(refresh, Math.min(next - now, 2_147_483_647))
    } else {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('pageshow', refresh)
  refresh()
}

export function setupSponsors() {
  showBanners(document.querySelector('#partners'))
  const dialog = document.querySelector('#sponsor')
  const link = document.querySelector('#inquire')
  document.querySelector('.partner-card').onclick = () => {
    const email = emailParts.join('')
    link.textContent = email
    const site = document.querySelector('meta[property="og:site_name"]').content
    link.href = 'mailto:' + email + '?subject=' + encodeURIComponent('Advertising on ' + site)
    dialog.showModal()
  }
  dialog.onclose = () => {
    if (dialog.open) return
    link.removeAttribute('href')
    link.textContent = ''
  }
}
