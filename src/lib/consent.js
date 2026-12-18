const $ = selector => document.querySelector(selector)

export function setupConsent(gallery, canReload, beforeReload) {
  const banner = $('#consent-banner')
  const settings = $('#privacy')
  const usage = $('#analytics')
  const replay = $('#replay')
  const preference = $('#preference')
  const provider = $('#provider')
  const supported = window.top === window && navigator.doNotTrack !== '1' && !navigator.globalPrivacyControl
  let choice
  try { choice = localStorage.getItem('analytics') } catch { /* Private browsing */ }
  if (!['allow', 'usage', 'deny'].includes(choice)) choice = null
  if (!supported) settings.querySelector('.consent').hidden = true

  // Checkboxes are a draft. Never treat their initial state as a decision.
  function start() {
    if (!supported || location.hostname !== 'geojson-viewer.github.io' || location.search || location.hash ||
        (choice !== 'usage' && choice !== 'allow')) return
    for (const template of $('#metrics').content.querySelectorAll('script')) {
      if (choice !== 'allow' && template.src.endsWith('/recorder.js')) continue
      if (document.querySelector('.umami[src="' + template.src + '"]')) continue
      const script = document.createElement('script')
      for (const { name, value } of template.attributes) script.setAttribute(name, value)
      script.className = 'umami'
      script.async = false
      document.head.append(script)
    }
  }

  const triggers = document.querySelectorAll('.privacy')
  let opener
  function expand(active) {
    settings.hidden = !active
    $('#consent-prompt').hidden = active
    banner.classList.toggle('expanded', active)
    for (const button of triggers) button.setAttribute('aria-expanded', String(active))
    banner.scrollTop = 0
  }

  function closeSettings() {
    if (settings.hidden) return
    expand(false)
    banner.hidden = !supported || !!choice
    opener?.focus({ preventScroll: true })
    opener = null
  }

  function save(next) {
    const reload = $('.umami') && (next === 'deny' || (choice === 'allow' && next === 'usage'))
    if (reload && !canReload()) return
    if (!settings.hidden) {
      // Reapplying a blank background must also clear manually enabled overlays.
      if (provider.value !== preference.value || preference.value === 'none') gallery.select(preference.value)
    }
    choice = next
    closeSettings()
    banner.hidden = true
    if (!supported) return
    try { localStorage.setItem('analytics', next) } catch {
      if (!reload) return
    }
    if (reload) {
      beforeReload()
      location.reload()
    } else start()
  }

  $('#consent-accept').onclick = () => save('allow')
  $('#consent-close').onclick = () => settings.hidden ? save('deny') : closeSettings()
  usage.onchange = () => {
    replay.disabled = !usage.checked
    if (!usage.checked) replay.checked = false
  }
  for (const button of triggers) {
    button.onclick = () => {
      if (settings.hidden) {
        opener = button
        preference.value = provider.value
        usage.checked = choice !== 'deny'
        replay.checked = !choice || choice === 'allow'
        replay.disabled = !usage.checked
        banner.hidden = false
        expand(true)
      }
      $('#consent-title').focus({ preventScroll: true })
    }
    button.disabled = false
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !$('dialog[open]')) closeSettings()
  })
  $('#privacy-apply').onclick = () => save(!usage.checked ? 'deny' : replay.checked ? 'allow' : 'usage')
  if (supported && !choice) {
    setTimeout(() => { if (!choice) banner.hidden = false }, 600)
  } else start()
  return closeSettings
}
