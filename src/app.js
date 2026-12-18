import { readFile } from './lib/geojson.js'
import { banners, emailParts } from './sponsors.js'
import { editFeature } from './editor/feature.js'
import { setupConsent } from './lib/consent.js'
import { t } from './lib/i18n.js'
import { setupSearch } from './map/search.js'
import { setupGallery } from './map/gallery.js'
import { fetchDocument, downloadGeoJSON } from './lib/files.js'

const $ = selector => document.querySelector(selector)
if (window.top !== window && new URLSearchParams(location.search).has('embed')) {
  document.body.classList.add('embedded')
}
const picker = $('#picker')
const provider = $('#provider')
const search = $('#list-panel input')
const results = $('#results')
let viewer
let features = []
let request = 0
let fetching
let original = ''
let current = ''
let dirty = false

function notify(text = '') {
  $('#notice span').textContent = text
  $('#notice').hidden = !text
}
$('#notice button').onclick = () => notify()

function showViewer(visible) {
  document.body.classList.toggle('viewing', visible)
  $('#landing').hidden = visible
  $('#viewer').hidden = !visible
  search.value = ''
  results.replaceChildren()
  toggleList(false)
  gallery.close()
  resetSearch()
  window.scrollTo({ top: 0, behavior: 'instant' })
}

function showDocument(data, createMap, name) {
  viewer?.destroy()
  viewer = null
  showViewer(true)
  features = data.features
  current = data.json
  $('#filename').textContent = name
  const n = features.length
  $('#count').textContent = t.lang === 'en' ? n + (n === 1 ? ' feature' : ' features') : t.features + ' · ' + n
  viewer = createMap(features, provider.value, index => {
    cancelLoading()
    editFeature(current, index, applyChanges)
  }, gallery.overlays)
  $('#features').focus({ preventScroll: true })
  notify(data.skipped ? t.skipped + ' ' + data.skipped : '')
}

function canReplace() {
  return !dirty || window.confirm(t.discard)
}

function chooseEntry(names) {
  const dialog = $('#archive')
  const select = dialog.querySelector('select')
  for (const name of names) select.add(new Option(name, name))
  return new Promise(resolve => {
    // Clean up synchronously. A queued close event from the previous ZIP can
    // otherwise clear the next archive's options on a rapid second import.
    function finish(index) {
      select.replaceChildren()
      dialog.oncancel = dialog.querySelector('.dismiss').onclick = dialog.querySelector('.primary').onclick = null
      dialog.close()
      resolve(index)
    }
    dialog.oncancel = event => {
      event.preventDefault()
      finish(null)
    }
    dialog.querySelector('.dismiss').onclick = () => finish(null)
    dialog.querySelector('.primary').onclick = () => finish(select.selectedIndex)
    dialog.showModal()
  })
}

async function openFile(file, url) {
  if (!canReplace()) return
  fetching?.abort()
  fetching = new AbortController()
  const id = ++request
  notify(t.loading)
  try {
    if (!file) file = await fetchDocument(url, fetching.signal)
    if (id !== request) return
    const data = await readFile(file, chooseEntry)
    if (id !== request) return
    if (!data) return notify()
    const { createMap } = await import('./map/map.js')
    if (id !== request) return
    showDocument(data, createMap, data.entry?.split(/[\\/]/).pop() || file.name)
    original = current
    setDirty(false)
  } catch (error) {
    if (id !== request) return
    if (!viewer) showViewer(false)
    notify(error.message || t.error)
  }
}

function setDirty(value) {
  dirty = value
  $('#filename').classList.toggle('dirty', dirty)
  window.onbeforeunload = dirty ? event => {
    event.preventDefault()
    event.returnValue = ''
  } : null
}

function cancelLoading() {
  request++
  fetching?.abort()
  notify()
}
$('#edit').onclick = async () => {
  cancelLoading()
  const id = request
  const { editTable } = await import('./editor/table.js')
  if (id === request) editTable(current, original, features, provider.value, applyChanges, $('#filename').textContent, chooseEntry, gallery.overlays)
}
async function applyChanges(data) {
  const { createMap } = await import('./map/map.js')
  showDocument(data, createMap, $('#filename').textContent)
  setDirty(current !== original)
}
$('#download').onclick = () => {
  downloadGeoJSON(current, $('#filename').textContent)
  setDirty(false)
}

const remote = $('#remote')
$('#from-url').onclick = $('#map-url').onclick = () => remote.showModal()
$('#remote form').onsubmit = event => {
  event.preventDefault()
  const url = $('#remote input').value.trim()
  remote.close()
  openFile(null, url)
}
remote.onclose = () => { $('#remote input').value = '' }
$('#languages').onchange = event => {
  if (canReplace()) {
    setDirty(false)
    location.assign(event.target.value)
  } else event.target.value = location.pathname
}

function closeFile() {
  if (!canReplace()) return
  fetching?.abort()
  original = current = ''
  setDirty(false)
  request++
  viewer?.destroy()
  viewer = null
  features = []
  $('#filename').textContent = ''
  $('#count').textContent = ''
  showViewer(false)
  notify()
  $('#browse').focus({ preventScroll: true })
}
$('#close').onclick = closeFile
$('#browse').onclick = $('.new').onclick = () => picker.click()
$('#sample').onclick = () => openFile()
picker.onchange = () => {
  const file = picker.files[0]
  picker.value = ''
  if (file) openFile(file)
}

const overlay = $('#drag-overlay')
window.addEventListener('dragover', event => {
  // WebKit can expose a file before populating the transfer's type list.
  const transfer = event.dataTransfer
  if (!transfer || (!transfer.files.length && !transfer.types.includes('Files'))) return
  event.preventDefault()
  overlay.hidden = false
})
window.addEventListener('dragleave', event => {
  if (!event.relatedTarget) overlay.hidden = true
})
window.addEventListener('drop', event => {
  event.preventDefault()
  overlay.hidden = true
  if ($('dialog[open]')) return
  if (event.dataTransfer.files.length !== 1) return notify(t.fileType)
  openFile(event.dataTransfer.files[0])
})

function searchKey(text) {
  return text.normalize('NFD').toLowerCase().replace(/\p{M}/gu, '').replaceAll('ı', 'i')
}

function renderList() {
  const query = searchKey(search.value.trim())
  results.replaceChildren()
  results.scrollTop = 0
  let index = 0
  function more() {
    let added = 0
    while (index < features.length && added < 100) {
      const position = index++
      const feature = features[position]
      if (query && !searchKey(feature.name).includes(query)) continue
      const button = document.createElement('button')
      button.textContent = feature.name
      const label = document.createElement('small')
      label.textContent = [...new Set(feature.shapes.map(shape => shape.type))].join(', ')
      button.append(label)
      button.onclick = () => {
        toggleList(false)
        viewer.select(position)
        $('#features').focus({ preventScroll: true })
      }
      results.append(button)
      added++
    }
    if (index < features.length) {
      const next = document.createElement('button')
      next.textContent = t.more
      next.onclick = () => {
        next.remove()
        more()
      }
      results.append(next)
    }
  }
  more()
  if (!results.childElementCount) results.textContent = t.empty
}
function toggleList(open) {
  $('#features').setAttribute('aria-expanded', String(open))
  $('#list-panel').hidden = !open
  if (open) {
    renderList()
    search.focus()
  }
}
search.oninput = renderList
$('#features').onclick = () => toggleList($('#list-panel').hidden)
$('.fit').onclick = () => {
  toggleList(false)
  viewer.fit()
}
$('#map').addEventListener('pointerdown', () => toggleList(false))
document.addEventListener('keydown', event => {
  if (event.key === '/' && viewer && !event.ctrlKey && !event.metaKey && !event.altKey &&
      !$('dialog[open]') && !event.target.matches('input,textarea,select')) {
    event.preventDefault()
    toggleList(true)
  }
  if (event.key === 'Escape' && !$('#list-panel').hidden && !$('dialog[open]')) {
    toggleList(false)
    $('#features').focus()
  }
})

const gallery = setupGallery((id, overlays) => viewer?.setProvider(id, overlays))
const resetSearch = setupSearch(place => viewer.locate(place), () => {
  toggleList(false)
  gallery.close()
})

setupConsent(gallery, canReplace, () => setDirty(false))

for (const { image, url, name, width, height } of banners) {
  if (!/^https:\/\//i.test(url) || !/^[\w.-]+\.(png|jpe?g|webp)$/i.test(image)) continue
  const link = document.createElement('a')
  link.href = url
  link.rel = 'sponsored nofollow noopener noreferrer'
  link.target = '_blank'
  const logo = width && height ? new Image(width, height) : new Image()
  logo.onerror = () => link.remove()
  logo.alt = name
  logo.src = '/banners/' + image
  link.append(logo)
  $('#partners').append(link)
}
$('.partner-card').onclick = () => {
  if (emailParts.length) {
    const email = emailParts.join('')
    $('#inquire').textContent = email
    $('#inquire').href = 'mailto:' + email + '?subject=Banner%20inquiry'
    $('#public').hidden = true
  }
  $('#sponsor').showModal()
}
for (const button of document.querySelectorAll('.dismiss')) {
  button.onclick = () => button.closest('dialog').close()
}

function setTheme(dark) {
  document.documentElement.classList.toggle('dark', dark)
  $('.theme').setAttribute('aria-pressed', String(dark))
}
try {
  setTheme(localStorage.getItem('theme') === 'dark')
} catch { /* Storage can be disabled. */ }
$('.theme').onclick = () => {
  const dark = !document.documentElement.classList.contains('dark')
  setTheme(dark)
  try {
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  } catch { /* Keep this tab's selection. */ }
}

if ('serviceWorker' in navigator && window.top === window) {
  navigator.serviceWorker.register('/sw.js' + ASSET_QUERY, { updateViaCache: 'none' }).catch(() => {
    console.warn('Offline access is unavailable.')
  })
}
if ('launchQueue' in window) {
  window.launchQueue.setConsumer(async launch => {
    if (launch.files.length) {
      try {
        await openFile(await launch.files[0].getFile())
      } catch {
        notify(t.error)
      }
    }
  })
}
