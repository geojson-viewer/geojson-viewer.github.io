import { t } from '../lib/i18n.js'

export function setupSearch(locate, onFocus) {
  const search = document.querySelector('#geocode')
  const input = search.querySelector('input')
  const results = search.querySelector('#places-results')
  const panel = search.querySelector('#suggestions')
  let timer
  let request = 0
  let active = -1

  function hide() {
    clearTimeout(timer)
    request++
    active = -1
    input.removeAttribute('aria-activedescendant')
    input.setAttribute('aria-expanded', 'false')
    panel.hidden = true
    results.replaceChildren()
  }
  function reset() {
    hide()
    input.value = ''
  }
  async function lookup(query, id) {
    input.setAttribute('aria-expanded', 'true')
    panel.hidden = false
    results.textContent = '…'
    try {
      const { findPlaces } = await import('./geo.js')
      if (id !== request) return
      const matches = await findPlaces(query)
      if (id !== request) return
      results.textContent = matches.length ? '' : t.empty
      for (const [index, match] of matches.entries()) {
        const button = document.createElement('button')
        button.tabIndex = -1
        button.id = 'place-' + index
        button.setAttribute('role', 'option')
        button.textContent = match.label
        button.onclick = () => {
          hide()
          input.value = match.label
          locate(match)
        }
        results.append(button)
      }
    } catch {
      if (id === request) results.textContent = t.place + ' · ' + t.offlineText
    }
  }
  input.onfocus = onFocus
  input.oninput = event => {
    hide()
    const query = input.value.trim()
    if (query.length >= 3 && !event.isComposing) {
      const id = request
      timer = setTimeout(() => lookup(query, id), 450)
    }
  }
  input.oncompositionend = () => input.oninput({})
  input.onkeydown = event => {
    if (event.key === 'Escape') {
      event.preventDefault()
      reset()
      return
    }
    const items = results.children
    if (!items.length) return
    if (event.key === 'Enter') {
      event.preventDefault()
      items[Math.max(active, 0)].click()
    } else if (['ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      active = (Math.max(active, step === -1 ? 0 : -1) + step + items.length) % items.length
      input.setAttribute('aria-activedescendant', items[active].id)
      for (const option of items) option.setAttribute('aria-selected', String(option === items[active]))
      items[active].scrollIntoView({ block: 'nearest' })
    }
  }
  for (const event of ['pointerdown', 'focusin']) document.addEventListener(event, e => {
    if (!search.contains(e.target)) hide()
  })
  return reset
}
