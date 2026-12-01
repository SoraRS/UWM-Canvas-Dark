const enabled = document.querySelector('#enabled')
const wide = document.querySelector('#wide')
const enabledLabel = document.querySelector('#enabled-label')
const themeButtons = document.querySelectorAll('#theme button')
const error = document.querySelector('#error')
const system = matchMedia('(prefers-color-scheme: dark)')
const defaults = {enabled: true, theme: 'dark', wide: false}
let pending = Promise.resolve()

async function reset() {
  const values = await chrome.storage.local.get(defaults)
  const appearance = values.theme === 'system' ? (system.matches ? 'dark' : 'light') : values.theme
  enabled.disabled = false
  enabled.checked = values.enabled
  enabledLabel.textContent = values.enabled ? 'Enabled' : 'Disabled'
  wide.checked = values.wide
  wide.disabled = !values.enabled
  for (const button of themeButtons) {
    const selected = button.dataset.theme === values.theme
    button.setAttribute('aria-pressed', String(selected))
    button.toggleAttribute('data-highlighted', selected || button.dataset.theme === appearance)
    button.disabled = !values.enabled
  }
}

async function reloadCanvasTab() {
  const [tab] = await chrome.tabs.query({active: true, currentWindow: true})
  if (tab?.url && new URL(tab.url).origin === 'https://uwmil.instructure.com') await chrome.tabs.reload(tab.id)
}

function report() {
  error.hidden = false
  error.textContent = 'Chrome could not apply that setting.'
}

function queue(update) {
  pending = pending.then(update).catch(async () => { await reset(); report() })
}

enabled.addEventListener('change', () => {
  const checked = enabled.checked
  queue(async () => {
    await chrome.declarativeNetRequest.updateEnabledRulesets({
      [checked ? 'enableRulesetIds' : 'disableRulesetIds']: ['canvas_colors']
    })
    await chrome.storage.local.set({enabled: checked})
    await reset()
    await reloadCanvasTab()
  })
})
wide.addEventListener('change', () => {
  const checked = wide.checked
  queue(() => chrome.storage.local.set({wide: checked}))
})
for (const button of themeButtons) {
  button.addEventListener('click', () => queue(() => chrome.storage.local.set({theme: button.dataset.theme})))
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && Object.keys(defaults).some(key => key in changes)) void reset().catch(report)
})
system.addEventListener('change', () => void reset().catch(report))
void reset().catch(report)
