import {converter, formatHex, parse} from 'culori'
import postcss from 'postcss'
import parseValue from 'postcss-value-parser'
import selectorParser from 'postcss-selector-parser'

export const PAGE = '#10141a'
const toLab = converter('oklab')
const page = toLab(PAGE)
const toRGB = converter('rgb')
const colorFunctions = /^(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color)$/i
const colorContainers = /(?:gradient|shadow|color-mix|contrast-color)$/
const stylesheetPath = /^\/dist\/brandable_css\//
const colorVariable = /^--(?:ic-(?:brand|link)-|canvas-)/i
const backdrop = /(?:scrim|backdrop|ui-widget-overlay|modal-overlay|dimmer)/i
const dashboardCardHover = /^\.no-touch\s+\.ic-DashboardCard:hover$/
const round = number => Number(number.toFixed(5))
const brandButtonTone = /^--ic-brand-button--(primary|secondary)-bgd(?:-(?:darkened|lightened)-\d+)?$/
const solidBackground = /^background(?:-color)?$/
const literalButton = /\.(?:btn-|Button--)(warning|danger|success|published|unpublished)(?![\w-])/
const restingButton = /^\.(?:btn-|Button--)(warning|danger|success|published|unpublished)$/
const listviewRow = /^\.ui-listview li(?::hover|:active|\.active)?$/
const maxMirroredFillLightness = .53
const statePseudo = /^:(?:hover|active|focus(?:-visible|-within)?|checked|indeterminate|open|popover-open)$/
const stateClass = /(?:^(?:is-|has-|ui-state-)?|--)(?:active|selected|checked|pressed|expanded|open|hover|hovered|focus|focused)$/
const stateAttribute = /^(?:aria-(?:checked|selected|pressed|expanded|current)|data-(?:state|selected|active|expanded|checked))$/
const stateValue = /^(?:true|page|location|active|selected|checked|pressed|expanded|open|on)$/

export function paintRole(property) {
  if (/^(?:background(?:-color|-image)?|flood-color|lighting-color|stop-color)$/.test(property)) return 'surface'
  if (property === 'scrollbar-color') return 'scrollbar'
  if (/^(?:border|outline|column-rule)(?:-.+)?$/.test(property)
      && !/(?:-width|-style|-radius|-image|spacing|collapse|offset)$/.test(property)) return 'edge'
  if (/^(?:color|caret-color|accent-color|text-decoration(?:-color)?|text-emphasis(?:-color)?|fill|stroke|-webkit-text-(?:fill|stroke)(?:-color)?|-webkit-tap-highlight-color)$/.test(property)) return 'ink'
  if (/^(?:box-shadow|text-shadow|filter|-webkit-filter)$/.test(property)) return 'shadow'
}

function parsedColor(value) {
  const color = parse(value)
  if (!color) return null
  const lab = toLab(color)
  return lab && Number.isFinite(lab.l) ? lab : null
}

function surfaceLightness(lightness) {
  // Mirror light surfaces one-for-one. Compress the darkest source
  // colors into a narrow range so an inverted black still reads as dark.
  const distance = 1 - lightness
  return page.l + Math.min(0.23, distance) + Math.max(0, distance - 0.23) * 0.075
}

export function darkColor(value, role, {isBackdrop = false, isInset = false, elevationTone, surfaceTone} = {}) {
  const color = parsedColor(value)
  if (!color || color.alpha === 0) return null
  const {l, a = 0, b = 0, alpha = 1} = color
  if (role === 'surface' && l > .99999 && Math.hypot(a, b) < .0001 && alpha === 1) {
    return `var(--uwd-page, ${PAGE})`
  }
  const darkShadow = role === 'shadow' && !isInset && l < .32 && Math.hypot(a, b) < .03
  if ((isBackdrop && l < .55) || (darkShadow && (elevationTone === undefined || alpha === 1))) return null
  let dark
  if (role === 'surface') {
    const lightness = surfaceTone === undefined || alpha !== 1 ? surfaceLightness(l)
      : Math.max(page.l, Math.min(maxMirroredFillLightness, surfaceTone - l))
    dark = l < .25 && alpha < 1
      ? {l: .64, a: a * .4, b: b * .4}
      : {l: lightness, a: page.a + a * .38, b: page.b + b * .38}
  } else if (role === 'edge' || role === 'shadow') {
    dark = {l: darkShadow ? elevationTone : .51 + (1 - l) * .19, a: a * .65, b: b * .65}
  } else {
    dark = {l: .80 + .16 * Math.abs(2 * l - 1), a: a * .68, b: b * .68}
  }
  if (alpha === 1) return formatHex(toRGB({mode: 'oklab', ...dark}))
  return `oklab(${round(dark.l)} ${round(dark.a)} ${round(dark.b)} / ${round(alpha)})`
}

function literalSurfaceFamily(rule) {
  if (rule.type !== 'rule') return undefined
  const button = literalButton.exec(rule.selector)?.[1]
  if (button) return button
  if (rule.selector.startsWith('.ui-listview li') && rule.selectors.every(selector => listviewRow.test(selector))) {
    return 'listview-row'
  }
}

function literalSurfaceTones(root) {
  const families = new Map()
  root.walkDecls(solidBackground, declaration => {
    const rule = declaration.parent
    const name = literalSurfaceFamily(rule)
    if (!name) return
    const color = parsedColor(declaration.value)
    if (!color || (color.alpha ?? 1) !== 1) return
    const family = families.get(name) ?? {minimum: 1}
    family.minimum = Math.min(family.minimum, color.l)
    const hasRest = name === 'listview-row' ? rule.selectors.includes('.ui-listview li')
      : rule.selectors.some(selector => restingButton.exec(selector)?.[1] === name)
    if (hasRest) family.rest = color.l
    families.set(name, family)
  })
  const result = new Map()
  for (const [name, {rest, minimum}] of families) {
    if (rest === undefined) continue
    // Reserve room above the resting fill for the darkest stock interaction.
    result.set(name, Math.min(rest + surfaceLightness(rest), maxMirroredFillLightness + minimum))
  }
  return result
}

function selectorStates(selectorText) {
  const states = []
  selectorParser(selectors => selectors.each(selector => {
    const current = selector.toString()
    const resting = selector.clone()
    let changed = false
    resting.each(node => {
      if ((node.type === 'pseudo' && statePseudo.test(node.value)) ||
          (node.type === 'class' && stateClass.test(node.value)) ||
          (node.type === 'attribute' && node.operator === '=' && stateAttribute.test(node.attribute) && stateValue.test(node.value))) {
        changed = true
        node.remove()
      }
    })
    if (!changed) {
      states.push({current})
      return
    }
    resting.each(node => {
      if (node.type === 'pseudo' && /^:not\((?::disabled|\[aria-disabled=['"]?true['"]?\])\)$/.test(node.toString())) node.remove()
    })
    const nodes = resting.nodes.filter(node => node.type !== 'comment')
    const valid = nodes.length && nodes[0].type !== 'combinator' && nodes.at(-1).type !== 'combinator' &&
      !nodes.some((node, i) => node.type === 'combinator' && nodes[i + 1]?.type === 'combinator')
    const base = valid ? resting.toString() : null
    if (valid) resting.each(node => {
      if (node.type === 'pseudo' && /^:not\((?::disabled|\[aria-disabled=(?:"true"|'true'|true)\])\)$/.test(node.toString())) node.remove()
    })
    states.push({current, resting: base ? [base, resting.toString()] : null})
  })).processSync(selectorText, {lossless: false})
  return states
}

function stateSurfaceTone(rest, state) {
  const gap = rest.lightness - state.lightness
  if (Math.abs(gap) < .024) return undefined
  const direction = Math.sign(gap)
  const desired = Math.max(.065, Math.min(.15, Math.abs(gap)))
  const existing = direction * (state.darkLightness - rest.darkLightness)
  if (existing >= Math.abs(gap) * .8) return undefined
  const target = Math.max(page.l, Math.min(maxMirroredFillLightness, rest.darkLightness + direction * desired))
  if (direction * (target - state.darkLightness) < .012) return undefined
  return round(target + state.lightness)
}

// Index authored solid fills by selector and cascade scope. Only strengthen
// states whose resting declaration is identifiable without guessing.
export function interactiveSurfaceTones(entries) {
  const scopes = new Map()
  const candidates = []
  for (const {key, scope, selector, value, important} of entries) {
    const stock = parsedColor(value)
    if (!stock || (stock.alpha ?? 1) !== 1) continue
    const themed = darkColor(value, 'surface', {isBackdrop: backdrop.test(selector)})
    if (!themed) continue
    const dark = themed.startsWith('var(--uwd-page,') ? page : parsedColor(themed)
    if (!dark) continue
    let selectors
    try {
      selectors = selectorStates(selector)
    } catch {
      continue
    }
    const index = scopes.get(scope) ?? new Map()
    scopes.set(scope, index)
    const fill = {lightness: stock.l, darkLightness: dark.l, important}
    for (const {current, resting} of selectors) {
      if (resting === undefined) {
        const previous = index.get(current)
        if (!previous?.important || important) index.set(current, fill)
      }
    }
    if (selectors.length && selectors.every(item => item.resting)) candidates.push({key, fill, index, selectors})
  }
  const tones = new Map()
  for (const {key, fill, index, selectors} of candidates) {
    const paired = selectors.map(({resting}) => {
      const rest = resting.map(base => index.get(base)).find(Boolean)
      return rest ? stateSurfaceTone(rest, fill) : undefined
    })
    if (paired[0] !== undefined && paired.every(tone => tone === paired[0])) tones.set(key, paired[0])
  }
  return tones
}

export function brandButtonTokens(root) {
  const results = {}
  root.walkDecls(/^--ic-brand-button--(?:primary|secondary)-bgd$/, declaration => {
    const lightness = parsedColor(declaration.value)?.l
    if (lightness == null) return
    const name = brandButtonTone.exec(declaration.prop)[1]
    results[`--uwd-${name}-button-tone`] =
      `clamp(${round(page.l)}, calc(${round(lightness + surfaceLightness(lightness))} - l), .54)`
  })
  return results
}

function relativeDark(variable, role, name) {
  const a = round(page.a)
  const b = round(page.b)
  if (role === 'surface') {
    const l = round(page.l)
    const fallback = `calc(${l} + min(.23, calc(1 - l)) + .075 * max(0, calc(.77 - l)))`
    const family = brandButtonTone.exec(name)?.[1]
    const surface = family ? `var(--uwd-${family}-button-tone, ${fallback})` : fallback
    return `oklab(from ${variable} ${surface} calc(${a} + a * .38) calc(${b} + b * .38) / alpha)`
  }
  if (role === 'edge' || role === 'shadow') {
    return `oklab(from ${variable} calc(.51 + (1 - l) * .19) calc(a * .65) calc(b * .65) / alpha)`
  }
  return `oklab(from ${variable} calc(.80 + .16 * abs(calc(2 * l - 1))) calc(a * .68) calc(b * .68) / alpha)`
}

export function themeInlineGlyph(url, {implicitFill} = {}) {
  const prefix = url?.match(/^data:image\/svg\+xml(?:;charset=[a-z0-9-]+)?,/i)?.[0]
  if (!prefix) return url
  let svg
  try {
    svg = decodeURIComponent(url.slice(prefix.length))
  } catch {
    return url
  }
  // Carry over the original geometry and paint attributes in the light branch.
  if (!/^<svg\b/i.test(svg) || /<style\b|\sstyle\s*=|<(?:image|use)\b/i.test(svg)) return url
  const themed = svg.replace(/<(?:path|polygon|polyline|line|circle|ellipse|rect)\b[^<>]*>/gi, tag => {
    const styles = []
    for (const [, property, , original] of tag.matchAll(/\s(fill|stroke)=(["'])(.*?)\2/gi)) {
      const dark = darkColor(original, 'ink')
      if (dark) styles.push(`${property}:${dark}`)
    }
    return styles.length ? tag.replace(/(\/?>)$/, ` style="${styles.join(';')}"$1`) : tag
  })
  const inheritedFill = implicitFill && darkColor(implicitFill, 'ink')
  if (themed === svg && !inheritedFill) return url
  const variant = inheritedFill ? themed.replace(/^<svg\b[^>]*>/i, `$&<style>:root{fill:${inheritedFill}}</style>`) : themed
  return prefix + encodeURIComponent(variant).replace(/['()]/g, character =>
    '%' + character.charCodeAt(0).toString(16))
}

function chooseGlyph(node, darkURL) {
  const original = parseValue.stringify(node)
  // One variable supplies an empty value. The other expands its URL fallback.
  Object.assign(node, {type: 'word', value: `var(--uwd-original-glyph, ${original}) var(--uwd-dark-glyph, url("${darkURL}"))`})
}

function paintNode(node, role, context, variables) {
  if (node.type !== 'word' && node.type !== 'function') return
  const original = parseValue.stringify(node)
  const fn = node.type === 'function' ? node.value.toLowerCase() : ''
  if (fn === 'url' && role === 'surface') {
    const url = node.nodes[0]?.value
    if (url && !context.deferGlyphs) {
      const themed = themeInlineGlyph(url)
      if (themed !== url) chooseGlyph(node, themed)
    }
    return false
  }
  if (fn === 'var') {
    const name = node.nodes.find(value => value.type === 'word')?.value
    const knownColor = variables?.has(name) || colorVariable.test(name)
    if (/logo|image|opacity|icon-url|watermark/i.test(name) || /--ic-brand-global-nav-bgd$/i.test(name)) return false
    if (knownColor && !context.preserveVariables?.has(name)) {
      const dark = relativeDark(original, role, name)
      Object.assign(node, {type: 'word', value: `light-dark(${original}, ${dark})`})
    } else {
      const comma = node.nodes.findIndex(part => part.type === 'div' && part.value === ',')
      if (comma !== -1) {
        const fallback = {...context, deferGlyphs: true}
        parseValue.walk(node.nodes.slice(comma + 1), part => paintNode(part, role, fallback, variables))
      }
    }
    return false
  }
  if (fn && !colorFunctions.test(fn)) return colorContainers.test(fn)
  const dark = darkColor(original, role, context)
  if (dark) Object.assign(node, {type: 'word', value: `light-dark(${original}, ${dark})`})
  return false
}

function paintBoxShadow(parsed, context, variables, tone) {
  const layers = [[]]
  for (const node of parsed.nodes) {
    if (node.type === 'div' && node.value === ',') layers.push([])
    else layers.at(-1).push(node)
  }
  for (const layer of layers) {
    const isInset = layer.some(node => node.type === 'word' && /^inset$/i.test(node.value))
    const dimensions = layer.filter(node => node.type === 'word')
      .map(node => parseValue.unit(node.value))
      .filter(unit => unit && (unit.unit || Number(unit.number) === 0))
    const [, , blur, spread] = dimensions
    // A large spread can be a dark mask, as in Canvas's avatar cropper.
    const dynamicGeometry = layer.some(node => node.type === 'function' && /^(?:var|env|calc|min|max|clamp)$/i.test(node.value))
    const softEdge = !dynamicGeometry && Number(blur?.number) > 0 && (!spread || Number(spread.number) <= 0 ||
      (spread.unit === blur.unit && Number(spread.number) <= Number(blur.number)))
    const elevationTone = !isInset && softEdge ? tone : undefined
    parseValue.walk(layer, node => paintNode(node, 'shadow', {...context, isInset, elevationTone}, variables))
  }
}

export function paintValue(property, value, selector = '', variables, options) {
  const role = paintRole(property)
  if (!role) return value
  if (role === 'surface' && /--ic-brand-global-nav-logo-bgd\b/.test(value)) return value
  const parsed = parseValue(value)
  const context = {
    isBackdrop: role === 'surface' && backdrop.test(selector),
    ...options
  }
  if (property === 'box-shadow') {
    paintBoxShadow(parsed, context, variables, dashboardCardHover.test(selector) ? .7 : .55)
  } else if (role === 'scrollbar') {
    const paints = parsed.nodes.filter(node => node.type === 'word' || node.type === 'function')
    if (paints.length === 2) {
      paintNode(paints[0], 'edge', context, variables)
      paintNode(paints[1], 'surface', context, variables)
    }
  } else {
    parsed.walk(node => paintNode(node, role, context, variables))
  }
  return parsed.toString()
}

export function discoverColorVariables(root, names = new Set()) {
  root.walkDecls(/^--/, declaration => {
    if (parsedColor(declaration.value) || colorVariable.test(declaration.prop)) names.add(declaration.prop)
  })
  return names
}

function resolveAssetUrl(value, originalURL, rebasedAssets) {
  const resolved = new URL(value, originalURL).href
  if (resolved !== value) rebasedAssets?.add(resolved)
  return resolved
}

function rewriteAssetUrls(value, originalURL, rewriteAsset, rebasedAssets) {
  const parsed = parseValue(value)
  parsed.walk(node => {
    if (node.type === 'function' && node.value === 'var' && /^--uwd-(?:original|dark)-glyph$/.test(node.nodes[0]?.value)) return false
    if (node.type !== 'function' || node.value.toLowerCase() !== 'url') return
    const asset = node.nodes[0]
    if (asset?.value && !/^(?:[a-z][a-z\d+.-]*:|#)/i.test(asset.value)) {
      asset.value = resolveAssetUrl(asset.value, originalURL, rebasedAssets)
    }
    const themed = asset?.value && rewriteAsset?.(asset.value)
    if (themed) chooseGlyph(node, themed)
    return false
  })
  return parsed.toString()
}

export function normalizeAssetURL(url, origin) {
  const parsed = new URL(url)
  if (stylesheetPath.test(parsed.pathname) || /^\/gems\/plugins\//.test(parsed.pathname)) {
    return new URL(parsed.pathname, origin).href
  }
  return parsed.href
}

export function transformCSS(input, {source, variables, report, glyphs, preserveVariables, deferGlyphs} = {}) {
  const root = typeof input === 'string' ? postcss.parse(input) : input
  const surfaceTones = source ? literalSurfaceTones(root) : undefined
  const fills = []
  root.walkDecls(solidBackground, declaration => {
    const rule = declaration.parent
    if (rule.type === 'rule') fills.push({
      key: declaration, scope: rule.parent, selector: rule.selector, value: declaration.value, important: declaration.important
    })
  })
  const interactiveTones = interactiveSurfaceTones(fills)
  const rebasedAssets = source && report ? new Set() : undefined
  if (report) {
    root.walkRules(rule => {
      report.selectors += 1
      for (const state of new Set(rule.selector.match(/:{1,2}[a-z-]+/gi) ?? [])) {
        report.pseudo[state] = (report.pseudo[state] ?? 0) + 1
      }
    })
  }
  root.walkDecls(declaration => {
    const selector = declaration.parent.selector ?? ''
    const role = paintRole(declaration.prop)
    const original = declaration.value
    const family = surfaceTones?.size && /^background(?:-(?:color|image))?$/.test(declaration.prop) && literalSurfaceFamily(declaration.parent)
    const surfaceTone = (family ? surfaceTones.get(family) : undefined) ?? interactiveTones.get(declaration)
    const painted = paintValue(declaration.prop, original, selector, variables, {
      surfaceTone, preserveVariables, deferGlyphs: deferGlyphs ?? Boolean(source)
    })
    let glyphChanged = false
    if (source && /url\(/i.test(painted)) {
      const rewriteImage = role === 'surface' ? url => {
        const variant = glyphs?.get(url) ?? themeInlineGlyph(url)
        const glyph = variant !== url ? variant : undefined
        if (glyph) glyphChanged = true
        if (report && /^data:/i.test(url)) {
          report.embeddedImages = (report.embeddedImages ?? 0) + 1
        } else if (report && !url.startsWith('#')) {
          const images = report.backgroundImages ??= {}
          const selectors = images[url] ??= []
          if (!selectors.includes(selector)) selectors.push(selector)
          if (glyph) {
            const themed = report.themedBackgroundImages ??= []
            if (!themed.includes(url)) themed.push(url)
          }
        }
        return glyph
      } : undefined
      declaration.value = rewriteAssetUrls(painted, source, rewriteImage, rebasedAssets)
    } else {
      declaration.value = painted
    }
    if (report && role) {
      const disposition = painted === original && !glyphChanged ? 'original' : 'themed'
      report[disposition] += 1
      if (disposition === 'original' && /#[0-9a-f]{3,8}\b|(?:rgb|hsl)a?\(/i.test(original)) {
        report.originalLiterals.push([selector, declaration.prop, original])
      }
    }
  })
  if (source) root.walkAtRules('import', rule => {
    if (/^["']/.test(rule.params)) {
      rule.params = rule.params.replace(/^(["'])([^"']+)\1/, (_, quote, href) =>
        `${quote}${resolveAssetUrl(href, source, rebasedAssets)}${quote}`)
    } else {
      rule.params = rewriteAssetUrls(rule.params, source, undefined, rebasedAssets)
    }
  })
  if (rebasedAssets?.size) report.rebasedAssetURLs = [...rebasedAssets]
  return root.toString()
}
