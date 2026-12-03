export const canvasOrigin = 'https://uwmil.instructure.com'
export const readerOrigin = 'https://lightcodepedia.org'
export const readerThemeAttribute = 'data-uwd-lightcodepedia'
export const readerPalette = {
  '--lc-bg': '#10141a',
  '--lc-surface': '#171c22',
  '--lc-surface-2': '#1f2630',
  '--lc-border': '#495664',
  '--lc-border-soft': '#394551',
  '--lc-ink': '#f2f4f5',
  '--lc-ink-soft': '#c7cfd8',
  '--lc-ink-mute': '#aeb8c4',
  '--lc-link': '#9ac5ff',
  '--lc-accent': '#3c659c',
  '--lc-accent-ink': '#b3d2ff'
}

export function isEmbeddedReader() {
  return location.origin === readerOrigin && location.pathname === '/run.html' &&
    window.parent !== window && location.ancestorOrigins[0] === canvasOrigin
}
