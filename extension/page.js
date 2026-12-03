(() => {
  if (/^\/(?:login|logout|oauth2?|saml2?|auth)(?:[/.]|$)/i.test(location.pathname)) return

  const defaults = {enabled: true, theme: 'dark', wide: false}
  const forced = matchMedia('(forced-colors: active)')
  const system = matchMedia('(prefers-color-scheme: dark)')
  const contrast = 'link[href*="variables-high_contrast-"],link[href*="/new_styles_high_contrast"]'
  const readerOrigin = 'https://lightcodepedia.org'
  const readerFrames = () => Array.from(document.querySelectorAll(`iframe[src^="${readerOrigin}/"]`))
  const readers = new WeakSet()
  let preferences
  let revision = 0

  function sendReaderTheme(target) {
    target?.postMessage({
      type: 'uwd-lightcodepedia:theme',
      dark: document.documentElement?.hasAttribute('data-uwd-theme') === true
    }, readerOrigin)
  }

  window.addEventListener('message', event => {
    if (event.origin !== readerOrigin || event.data?.type !== 'uwd-lightcodepedia:request') return
    if (!event.source || !readerFrames().some(frame => frame.contentWindow === event.source)) return
    readers.add(event.source)
    sendReaderTheme(event.source)
  })

  function paint() {
    if (!preferences || !document.documentElement) return
    const active = preferences.enabled && !forced.matches && !document.head?.querySelector(contrast)
    const dark = preferences.theme === 'dark' || (preferences.theme === 'system' && system.matches)
    const wasDark = document.documentElement.hasAttribute('data-uwd-theme')
    document.documentElement.toggleAttribute('data-uwd-theme', Boolean(active && dark))
    document.documentElement.toggleAttribute('data-uwd-light', Boolean(active && !dark))
    document.documentElement.toggleAttribute('data-uwd-wide', Boolean(window === window.top && preferences.enabled && preferences.wide))
    if (wasDark !== Boolean(active && dark)) {
      for (const frame of readerFrames()) {
        if (readers.has(frame.contentWindow)) sendReaderTheme(frame.contentWindow)
      }
    }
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
