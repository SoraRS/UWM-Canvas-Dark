(() => {
  if (/^\/(?:login|logout|oauth2?|saml2?|auth)(?:[/.]|$)/i.test(location.pathname)) return

  const defaults = {enabled: true, theme: 'dark', wide: false}
  const forced = matchMedia('(forced-colors: active)')
  const system = matchMedia('(prefers-color-scheme: dark)')
  const contrast = 'link[href*="variables-high_contrast-"],link[href*="/new_styles_high_contrast"]'
  let preferences
  let revision = 0

  function paint() {
    if (!preferences || !document.documentElement) return
    const active = preferences.enabled && !forced.matches && !document.head?.querySelector(contrast)
    const dark = preferences.theme === 'dark' || (preferences.theme === 'system' && system.matches)
    document.documentElement.toggleAttribute('data-uwd-theme', Boolean(active && dark))
    document.documentElement.toggleAttribute('data-uwd-light', Boolean(active && !dark))
    document.documentElement.toggleAttribute('data-uwd-wide', Boolean(window === window.top && preferences.enabled && preferences.wide))
  }

  async function read() {
    const ticket = ++revision
    const settings = await chrome.storage.local.get(defaults)
    if (ticket !== revision) return
    preferences = settings
    paint()
  }

  const watcher = new MutationObserver(paint)
  function start() {
    if (!document.head) return
    watcher.observe(document.head, {childList: true, attributes: true, subtree: true, attributeFilter: ['href']})
    paint()
  }
  if (document.head) start()
  else document.addEventListener('DOMContentLoaded', start, {once: true})
  forced.addEventListener('change', paint)
  system.addEventListener('change', paint)
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.keys(defaults).some(key => key in changes)) void read()
  })
  void read()
})()
