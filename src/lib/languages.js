const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ı', 'i')

export function setupLanguages(beforeNavigate) {
  const container = document.querySelector('.language')
  const toggle = container.querySelector('#languages')
  const panel = container.querySelector('#language-panel')
  const list = container.querySelector('#language-list')
  const count = container.querySelector('#language-count')
  const empty = container.querySelector('#language-empty')
  const search = container.querySelector('#language-search')
  const links = Array.from(list.querySelectorAll('a'))
  const labels = links.map(link => normalize([link.lang, link.textContent, link.dataset.names].join(' ')))

  function filter() {
    const query = normalize(search.value.trim())
    let total = 0
    links.forEach((link, index) => {
      link.hidden = !labels[index].includes(query)
      if (!link.hidden) total++
    })
    count.textContent = total
    empty.hidden = total > 0
    list.scrollTop = 0
  }

  function close(restoreFocus = false) {
    if (panel.hidden) return
    panel.hidden = true
    toggle.setAttribute('aria-expanded', 'false')
    if (restoreFocus) toggle.focus({ preventScroll: true })
  }

  toggle.onclick = () => {
    if (!panel.hidden) return close(true)
    search.value = ''
    panel.hidden = false
    toggle.setAttribute('aria-expanded', 'true')
    filter()
    if (matchMedia('(pointer: fine)').matches) search.focus({ preventScroll: true })
  }
  container.querySelector('#language-close').onclick = () => close(true)
  search.oninput = filter
  list.onclick = event => {
    const link = event.target.closest('a')
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    if (link.hasAttribute('aria-current') || !beforeNavigate()) event.preventDefault()
    close(true)
  }
  container.onkeydown = event => {
    if (panel.hidden || event.isComposing) return
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      return close(true)
    }
    const visible = links.filter(link => !link.hidden)
    if (!visible.length) return
    if (event.target === search && event.key === 'Enter') {
      event.preventDefault()
      const code = search.value.trim().toLowerCase()
      const match = visible.find(link => link.lang === code) || visible[0]
      match.click()
      return
    }
    const index = visible.indexOf(event.target)
    const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown'
    const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
    if (!vertical && !(horizontal && index >= 0)) return
    event.preventDefault()
    if (index < 0) return visible[event.key === 'ArrowUp' ? visible.length - 1 : 0].focus()

    const columns = visible[0].offsetTop === visible[1]?.offsetTop ? 2 : 1
    const right = document.documentElement.dir === 'rtl' ? -1 : 1
    const step = { ArrowDown: columns, ArrowUp: -columns, ArrowRight: right, ArrowLeft: -right }
    const next = visible[index + step[event.key]]
    if (next) next.focus()
    else if (event.key === 'ArrowUp') search.focus()
  }
  function outside(event) {
    if (!container.contains(event.target)) close()
  }
  document.addEventListener('pointerdown', outside)
  document.addEventListener('focusin', outside)
}
