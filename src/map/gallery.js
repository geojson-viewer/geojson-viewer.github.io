import { keys, layers, layerPreview } from './layers.js'
import { thunderforest } from './defaults.js'
import { t } from '../lib/i18n.js'

export function setupGallery(onChange) {
  const provider = document.querySelector('#provider')
  const preference = document.querySelector('#preference')
  const gallery = document.querySelector('#gallery')
  const toggle = document.querySelector('#layers')
  const cards = document.querySelector('#cards')
  const filter = document.querySelector('#layer-search')
  const maps = document.querySelector('#show-maps')
  const details = document.querySelector('#show-overlays')
  const overlays = new Set()
  let showDetails = false
  layers.none.name = t.none
  const searchable = new Map()
  for (const [id, layer] of Object.entries(layers)) {
    const name = layer.name
    const [brand, type] = id.split('-')
    if (t.layerNames[id] && layer.overlay) layer.name = layer.group + ' · ' + t.layerNames[id]
    if (['google', 'yandex', 'bing'].includes(brand) && t.layerNames[type]) {
      layer.name = name.split(' ')[0] + ' ' + t.layerNames[type]
    }
    searchable.set(id, (name + ' ' + layer.name).toLowerCase())
  }

  function close() {
    gallery.hidden = true
    filter.value = ''
    toggle.setAttribute('aria-expanded', 'false')
  }
  function update() {
    const id = provider.value
    const count = overlays.size ? ' +' + overlays.size : ''
    details.querySelector('span').textContent = count
    toggle.querySelector('span').textContent = layers[id].name + count
    toggle.title = [id, ...overlays].map(key => layers[key].name).join(', ')
    for (const card of cards.querySelectorAll('button')) {
      const key = card.dataset.layer
      card.setAttribute('aria-pressed', String(key === id || overlays.has(key)))
    }
    onChange(id, overlays)
  }
  function select(id) {
    if (id === 'none') overlays.clear()
    provider.value = id
    preference.value = id
    update()
  }

  function display(detailsOnly) {
    showDetails = detailsOnly
    maps.setAttribute('aria-pressed', String(!detailsOnly))
    details.setAttribute('aria-pressed', String(detailsOnly))
    const query = filter.value.trim().toLowerCase()
    let matches = 0
    for (const group of cards.querySelectorAll('div')) {
      const heading = group.previousElementSibling
      let visible = 0
      for (const card of group.children) {
        const text = heading.textContent + ' ' + searchable.get(card.dataset.layer)
        card.hidden = group.hasAttribute('data-overlay') !== detailsOnly || !text.toLowerCase().includes(query)
        if (!card.hidden) visible++
      }
      matches += visible
      heading.hidden = group.hidden = !visible
    }
    document.querySelector('#no-layers').hidden = matches !== 0
    gallery.scrollTop = 0
  }
  maps.onclick = () => { filter.value = ''; display(false) }
  details.onclick = () => { filter.value = ''; display(true) }
  filter.oninput = () => display(showDetails)

  const category = layer => layer.country || layer.group || '001'
  // A flat preferences list avoids optgroup index offsets in WebKit 16.
  for (const [id, layer] of Object.entries(layers)) {
    if (layer.overlay) continue
    const prefix = layer.country ? t.regions[layer.country] + ' · ' : ''
    preference.add(new Option(prefix + layer.name, id))
  }

  // A visitor may never need the gallery. Defer its preview images and
  // controls until the first time the panel opens, then reuse the cards.
  function buildCards() {
    for (const overlay of [false, true]) {
      const groups = new Map()
      for (const [id, layer] of Object.entries(layers)) {
        if (Boolean(layer.overlay) !== overlay) continue
        const country = category(layer)
        if (!groups.has(country)) {
          const heading = document.createElement('h3')
          heading.textContent = t.regions[country] || country
          const group = document.createElement('div')
          group.dataset.region = country
          if (overlay) group.dataset.overlay = ''
          groups.set(country, group)
          cards.append(heading, group)
        }
        const group = groups.get(country)
        const card = document.createElement('button')
        card.setAttribute('aria-pressed', String(overlay ? overlays.has(id) : provider.value === id))
        card.dataset.layer = id
        const art = document.createElement('span')
        art.className = 'preview'
        if (layer.background) art.style.backgroundImage = 'url(/assets/map-layers/' + layer.background + ')'
        const source = layerPreview(id)
        if (source) {
          const image = new Image()
          image.alt = ''
          image.loading = 'lazy'
          image.decoding = 'async'
          image.src = source
          art.append(image)
        } else art.classList.add('empty')
        const label = document.createElement('span')
        label.textContent = layer.name.replace(country + ' · ', '')
        card.append(art, label)
        card.onclick = () => {
          if (overlay) {
            if (overlays.has(id)) overlays.delete(id)
            else overlays.add(id)
            update()
            return
          }
          select(id)
          close()
          toggle.focus()
        }
        group.append(card)
      }
    }
  }

  // Blank overrides use the source's original public configuration.
  const inputs = []
  for (const brand of ['CARTO', 'Google', 'Thunderforest', 'Yandex']) {
    const label = document.createElement('label')
    const field = document.createElement('input')
    field.type = 'password'
    field.dir = 'ltr'
    field.autocomplete = 'off'
    field.dataset.key = brand.toLowerCase()
    field.placeholder = brand === 'Thunderforest' ? '••••••••' : t.key
    inputs.push(field)
    label.append(brand, field)
    gallery.querySelector('#keys').append(label)
  }
  gallery.querySelector('#apply-keys').onclick = () => {
    for (const field of inputs) keys[field.dataset.key] = field.value.trim()
    keys.thunderforest ||= thunderforest
    gallery.querySelector('details').open = false
    update()
  }
  select(navigator.onLine ? 'street' : 'none')
  toggle.onclick = () => {
    if (!gallery.hidden) return close()
    if (!cards.childElementCount) buildCards()
    gallery.hidden = false
    toggle.setAttribute('aria-expanded', 'true')
    display(false)
    // Scroll only the panel. Moving the page can shift the controls mid-click.
    const active = cards.querySelector('[aria-pressed=true]').getBoundingClientRect()
    const panel = gallery.getBoundingClientRect()
    if (active.bottom > panel.bottom) {
      gallery.scrollTop = active.top - panel.top - (panel.height - active.height) / 2
    }
  }
  gallery.querySelector('.icon').onclick = () => { close(); toggle.focus() }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !gallery.hidden) {
      close()
      toggle.focus()
    }
  })
  document.addEventListener('pointerdown', event => {
    if (!gallery.contains(event.target) && !toggle.contains(event.target)) close()
  })
  return { select, close, overlays }
}
