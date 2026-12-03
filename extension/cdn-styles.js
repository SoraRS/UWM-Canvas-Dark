import postcss from 'postcss'
import {discoverColorVariables, transformCSS} from '../paint.mjs'

const indexed = new Set(__UWD_INDEXED_CDN__)
const glyphs = new Map(__UWD_INTERFACE_GLYPHS__)
const cdn = 'https://du11hjcvx0uqb.cloudfront.net'
const bundle = /^\/dist\/brandable_css\/(?:no_variables|new_styles_normal_contrast(?:_dyslexic)?(?:_rtl)?)\/(?:[\w-]+\/)*[\w-]+-[\da-f]{10}\.css$/
const links = 'link[rel~="stylesheet"][href]'

function colorSheet(sheet, source) {
  const tree = postcss.parse(Array.from(sheet.cssRules, rule => rule.cssText).join('\n'))
  if (tree.nodes.length !== sheet.cssRules.length) return false
  const original = tree.nodes.map(rule => rule.toString())
  transformCSS(tree, {source, variables: discoverColorVariables(tree), glyphs})
  let changed = false
  for (const [index, rule] of tree.nodes.entries()) {
    // Imports retain the browser's original URL base, loading, and media.
    if (rule.type === 'atrule' && rule.name === 'import') continue
    const css = rule.toString()
    if (css === original[index]) continue
    sheet.insertRule(css, index)
    sheet.deleteRule(index + 1)
    changed = true
  }
  return changed
}

export function watchCDNStyles(hasTheme) {
  const entries = new Map()
  const copies = new WeakSet()
  const unavailable = new WeakMap()

  function remove(link, entry) {
    if (entry.active && !link.disabled) entry.stock.disabled = false
    entry.copy.remove()
    entries.delete(link)
  }

  function eligible(link) {
    if (copies.has(link) || link.disabled || link.relList.contains('alternate')) return false
    if (!link.href.startsWith(cdn + '/')) return false
    const {pathname} = new URL(link.href)
    return bundle.test(pathname) && !indexed.has(pathname)
  }

  function prepare(link) {
    const stock = link.sheet
    const href = link.href
    if (!stock || stock.disabled || unavailable.get(link) === stock) return
    const copy = document.createElement('link')
    copy.rel = 'stylesheet'
    copy.crossOrigin = 'anonymous'
    copy.media = 'not all'
    copy.href = href
    copy.integrity = link.integrity
    copy.referrerPolicy = link.referrerPolicy
    copy.nonce = link.nonce
    copies.add(copy)
    const entry = {stock, href, copy, active: false}
    entries.set(link, entry)

    function fail() {
      if (entries.get(link) !== entry) return
      unavailable.set(link, stock)
      remove(link, entry)
    }

    copy.addEventListener('error', fail, {once: true})
    copy.addEventListener('load', () => {
      if (entries.get(link) !== entry) return
      if (!hasTheme() || !link.isConnected || link.href !== href || link.sheet !== stock ||
        !eligible(link) || stock.disabled || link.nextElementSibling !== copy) {
        scan()
        return
      }
      try {
        if (!copy.sheet || !colorSheet(copy.sheet, href)) {
          fail()
          return
        }
        copy.media = link.media
        stock.disabled = true
        entry.active = true
      } catch {
        // Keep Canvas's original link active if CORS, CSP, or CSSOM rejects the copy.
        fail()
      }
    }, {once: true})
    link.after(copy)
  }

  function scan() {
    const candidates = new Set(hasTheme() ? Array.from(document.querySelectorAll(links)).filter(eligible) : [])
    for (const [link, entry] of entries) {
      if (!candidates.has(link) || link.href !== entry.href || link.sheet !== entry.stock ||
        link.nextElementSibling !== entry.copy || (entry.active && !entry.stock.disabled)) {
        remove(link, entry)
      } else if (entry.active && entry.copy.media !== link.media) {
        entry.copy.media = link.media
      }
    }
    for (const link of candidates) {
      if (!entries.has(link)) prepare(link)
    }
  }

  const relevant = node => node?.nodeType === Node.ELEMENT_NODE &&
    (node.matches('link, style') || node.querySelector('link, style'))
  const observer = new MutationObserver(records => {
    if (records.some(record => record.type === 'attributes'
      ? record.attributeName === 'data-uwd-theme' || (record.target.localName === 'link' && !copies.has(record.target))
      : Array.from(record.removedNodes).some(relevant) ||
        Array.from(record.addedNodes).some(node => relevant(node) && !copies.has(node)))) scan()
  })
  observer.observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['data-uwd-theme', 'href', 'rel', 'media', 'disabled']
  })
  document.addEventListener('load', event => {
    if (event.target.localName === 'link' && !copies.has(event.target)) scan()
  }, true)
  scan()
}
