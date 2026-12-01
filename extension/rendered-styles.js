import {paintRole, paintValue, transformCSS} from '../paint.mjs'

// Canvas and InstUI insert actual CSS rules into their stylesheets. Convert
// their declarations once, before they participate in a hover or transition.
if (!/^\/(?:login|logout|oauth2?|saml2?|auth)(?:[/.]|$)/i.test(location.pathname)) {
  const {prototype} = CSSStyleSheet
  const hasTheme = () => document.documentElement?.hasAttribute('data-uwd-theme') === true
  const isEmotion = sheet => sheet?.ownerNode?.hasAttribute('data-emotion') === true
  const isPageStyle = sheet => {
    const owner = sheet?.ownerNode
    if (owner?.nodeName === 'STYLE') {
      return owner.parentElement === document.head || isEmotion(sheet) ||
        sheet.cssRules[0]?.selectorText === '.canvas-rce__skins--root'
    }
    if (owner?.nodeName !== 'LINK' || !owner.relList.contains('stylesheet')) return false
    const url = new URL(owner.href, location.href)
    return url.origin === location.origin && url.pathname.startsWith('/dist/brandable_css/')
  }
  let watched = new WeakMap()
  let originalInsert

  function modifyDeclaration(style, selector) {
    for (const property of Array.from(style)) {
      if (!paintRole(property)) continue
      const original = style.getPropertyValue(property)
      const dark = paintValue(property, original, selector)
      if (dark !== original) style.setProperty(property, dark, style.getPropertyPriority(property))
    }
  }

  function modifyRule(rule, emotion, selector = '') {
    const scope = rule.selectorText ?? selector
    if (rule.style) {
      if (emotion && /\.css-[a-z0-9]+-/.test(scope)) {
        // InstUI's `all: initial` resets the inherited color scheme too.
        const property = rule.style.getPropertyValue('color-scheme') ? 'color-scheme' : 'all'
        if (rule.style.getPropertyValue(property) === 'initial') {
          rule.style.setProperty('color-scheme', 'inherit', rule.style.getPropertyPriority(property))
        }
      }
      modifyDeclaration(rule.style, scope)
    }
    for (const nested of rule.cssRules ?? []) modifyRule(nested, emotion, scope)
  }

  function modifySheet(sheet) {
    if (!isPageStyle(sheet)) return
    let existing
    try {
      existing = sheet.cssRules
    } catch {
      return
    }
    if (watched.get(sheet) === existing.length) return
    const emotion = isEmotion(sheet)
    for (const rule of existing) modifyRule(rule, emotion)
    watched.set(sheet, existing.length)
  }

  function insertCanvasRule(text, index) {
    const convert = typeof text === 'string' && hasTheme() && isPageStyle(this)
    if (convert) {
      try {
        text = transformCSS(text)
      } catch {
        // Let Chrome validate the original CSS and preserve its own errors.
      }
    }
    const position = arguments.length > 1
      ? Reflect.apply(originalInsert.value, this, [text, index])
      : Reflect.apply(originalInsert.value, this, [text])
    if (convert && isEmotion(this)) modifyRule(this.cssRules[position], true)
    return position
  }

  function setInsertHook(active) {
    if (!active) {
      if (prototype.insertRule === insertCanvasRule) Object.defineProperty(prototype, 'insertRule', originalInsert)
      return
    }
    if (prototype.insertRule === insertCanvasRule) return
    const current = Object.getOwnPropertyDescriptor(prototype, 'insertRule')
    // Another script may have wrapped our previous hook. Let the existing
    // chain call it rather than replacing upstream and introducing a loop.
    if (originalInsert && current.value !== originalInsert.value) return
    originalInsert = current
    Object.defineProperty(prototype, 'insertRule', {...current, value: insertCanvasRule})
  }

  function refresh() {
    const enabled = hasTheme()
    setInsertHook(enabled)
    if (!enabled) {
      // The page can replace rules while its native CSSOM methods are active.
      watched = new WeakMap()
      return
    }
    for (const sheet of document.styleSheets) modifySheet(sheet)
  }

  function watchRoot() {
    const root = document.documentElement
    if (!root) return false
    const rootObserver = new MutationObserver(refresh)
    rootObserver.observe(root, {attributes: true, attributeFilter: ['data-uwd-theme']})
    refresh()
    return true
  }
  if (!watchRoot()) {
    const setup = new MutationObserver(() => { if (watchRoot()) setup.disconnect() })
    setup.observe(document, {childList: true})
  }

  function watchStyles() {
    if (!document.head) return false
    const sheets = new MutationObserver(records => {
      if (!hasTheme()) return
      for (const record of records) {
        const owner = record.target.nodeName === 'STYLE' ? record.target : record.target.parentElement
        if (owner?.nodeName === 'STYLE') {
          watched.delete(owner.sheet)
          modifySheet(owner.sheet)
        }
        for (const item of record.addedNodes) {
          if (item.nodeName === 'STYLE') modifySheet(item.sheet)
          else if (item.childElementCount) {
            for (const style of item.querySelectorAll('style')) modifySheet(style.sheet)
          }
        }
      }
    })
    const options = {childList: true, subtree: true, characterData: true}
    sheets.observe(document.head, options)
    function watchBody() {
      sheets.observe(document.body, options)
      refresh()
    }
    if (document.body) watchBody()
    else document.addEventListener('DOMContentLoaded', watchBody, {once: true})
    refresh()
    return true
  }
  if (!watchStyles()) {
    const setup = new MutationObserver(() => { if (watchStyles()) setup.disconnect() })
    setup.observe(document, {childList: true, subtree: true})
  }

  document.addEventListener('load', event => {
    if (hasTheme() && event.target.nodeName === 'LINK') modifySheet(event.target.sheet)
  }, true)
}
