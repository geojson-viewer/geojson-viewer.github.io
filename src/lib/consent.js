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

  function save(next) {
    const reload = $('.umami') && (next === 'deny' || (choice === 'allow' && next === 'usage'))
    if (reload && !canReload()) return
    banner.hidden = true
    if (settings.open) {
      // Reapplying a blank background must also clear manually enabled overlays.
      if (provider.value !== preference.value || preference.value === 'none') gallery.select(preference.value)
      settings.close()
    }
    if (!supported) return
    choice = next
    try { localStorage.setItem('analytics', next) } catch {
      if (!reload) return
    }
    if (reload) {
      beforeReload()
      location.reload()
    } else start()
  }

  $('#consent-accept').onclick = () => save('allow')
  $('#consent-close').onclick = () => save('deny')
  usage.onchange = () => {
    replay.disabled = !usage.checked
    if (!usage.checked) replay.checked = false
  }
  for (const button of document.querySelectorAll('.privacy')) {
    button.onclick = () => {
      preference.value = provider.value
      usage.checked = choice !== 'deny'
      replay.checked = !choice || choice === 'allow'
      replay.disabled = !usage.checked
      settings.showModal()
    }
    button.disabled = false
  }
  $('#privacy-apply').onclick = () => save(!usage.checked ? 'deny' : replay.checked ? 'allow' : 'usage')
  if (supported && !choice) {
    setTimeout(() => { if (!choice) banner.hidden = false }, 600)
  } else start()
}
