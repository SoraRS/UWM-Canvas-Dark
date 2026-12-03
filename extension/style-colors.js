import postcss from 'postcss'
import {paintRole, paintValue} from '../paint.mjs'

export function styleProperties(style) {
  const properties = Array.from(style).filter(paintRole)
  if (properties.every(name => style.getPropertyValue(name))) return properties
  // CSSOM lists longhands for a shorthand containing var(), but reports their
  // values as pending substitution. Read the original shorthand in that case.
  return postcss.parse(`a{${style.cssText}}`).first.nodes
    .filter(node => node.type === 'decl' && paintRole(node.prop))
    .map(node => node.prop)
}

export function watchInlineStyles(hasTheme, themeAttribute, options, skip) {
  const changed = new Map()
  const seen = new WeakMap()

  function restore(element) {
    for (const [name, state] of changed.get(element) ?? []) {
      if (element.style.getPropertyValue(name) === state.applied &&
          element.style.getPropertyPriority(name) === state.priority) {
        element.style.setProperty(name, state.original, state.priority)
      }
    }
    changed.delete(element)
    seen.delete(element)
  }

  function paint(element) {
    const style = element.style
    if (!style) return
    if (!element.isConnected || document.designMode === 'on' || element.isContentEditable ||
        element.closest('[contenteditable]:not([contenteditable="false"])') || skip?.(element)) {
      restore(element)
      return
    }
    if (seen.get(element) === style.cssText) return
    const states = changed.get(element) ?? new Map()
    for (const [name, state] of states) {
      if (style.getPropertyValue(name) !== state.applied || style.getPropertyPriority(name) !== state.priority) {
        states.delete(name)
      }
    }
    for (const name of styleProperties(style)) {
      if (states.has(name)) continue
      const original = style.getPropertyValue(name)
      const priority = style.getPropertyPriority(name)
      const dark = paintValue(name, original, '', undefined, options)
      if (dark === original) continue
      style.setProperty(name, dark, priority)
      const applied = style.getPropertyValue(name)
      if (applied !== original) states.set(name, {original, applied, priority})
    }
    seen.set(element, style.cssText)
    if (states.size) changed.set(element, states)
    else changed.delete(element)
  }

  function visit(node, action) {
    if (node.matches?.('[style]')) action(node)
    for (const element of node.querySelectorAll?.('[style]') ?? []) action(element)
  }

  new MutationObserver(records => {
    if (!hasTheme()) {
      for (const element of changed.keys()) restore(element)
      return
    }
    if (records.some(record => record.attributeName === themeAttribute &&
        record.target === document.documentElement)) {
      visit(document, paint)
    }
    for (const record of records) {
      if (record.attributeName === 'style') paint(record.target)
      if (record.attributeName === 'contenteditable') visit(record.target, paint)
      for (const node of record.addedNodes) visit(node, paint)
      for (const node of record.removedNodes) {
        if (!node.isConnected) visit(node, restore)
      }
    }
  }).observe(document, {
    childList: true, subtree: true, attributes: true,
    attributeFilter: [themeAttribute, 'style', 'contenteditable']
  })
  if (hasTheme()) visit(document, paint)
}
