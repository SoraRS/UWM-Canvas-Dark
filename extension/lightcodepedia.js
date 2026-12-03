import {canvasOrigin, isEmbeddedReader, readerThemeAttribute} from './lightcodepedia-theme.js'

if (isEmbeddedReader()) {
  const forced = matchMedia('(forced-colors: active)')
  let canvasDark = false

  function paint() {
    const root = document.documentElement
    root?.toggleAttribute(readerThemeAttribute, canvasDark && !forced.matches &&
      root.getAttribute('data-theme') !== 'contrast')
  }

  window.addEventListener('message', event => {
    if (event.source !== window.parent || event.origin !== canvasOrigin ||
        event.data?.type !== 'uwd-lightcodepedia:theme' || typeof event.data.dark !== 'boolean') return
    canvasDark = event.data.dark
    paint()
  })
  forced.addEventListener('change', paint)
  new MutationObserver(paint).observe(document, {
    subtree: true, attributes: true, attributeFilter: ['data-theme']
  })
  if (!document.documentElement) document.addEventListener('DOMContentLoaded', paint, {once: true})
  window.parent.postMessage({type: 'uwd-lightcodepedia:request'}, canvasOrigin)
}
