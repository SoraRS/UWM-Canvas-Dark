import {createHash} from 'node:crypto'
import {copyFile, mkdir, readFile, readdir, rename, rm, unlink, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import postcss from 'postcss'
import parseValue from 'postcss-value-parser'
import {brandButtonTokens, discoverColorVariables, normalizeAssetURL, paintRole, themeInlineGlyph, transformCSS} from './paint.mjs'
import {readerOrigin, readerPalette, readerThemeAttribute} from './extension/lightcodepedia-theme.js'

const root = path.dirname(fileURLToPath(import.meta.url))
const desktop = path.join(process.env.USERPROFILE, 'Desktop')
const sources = path.resolve(process.argv[2] ?? path.join(desktop, 'UWM Brandable'))
const icons = path.resolve(process.argv[3] ?? path.join(desktop, 'ext icons'))
const out = path.join(root, 'build', 'extension')
const cache = path.join(tmpdir(), 'uwm-indexed-css')
const tenant = 'https://uwmil.instructure.com'
const cdn = 'https://du11hjcvx0uqb.cloudfront.net'
const base = tenant + '/dist/brandable_css/'
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const stringify = value => JSON.stringify(value, null, 2) + '\n'
const save = (name, value) => writeFile(path.join(out, name), stringify(value))

// These local interface SVGs match the published files at the pinned URLs.
const interfaceGlyphs = [
  ['icon-arrow-left', '98868663f2', '#000'],
  ['icon-arrow-right', '2bbc032252', '#000'],
  ['breadcrumb-arrow-light', '8702eeae02'],
  ['forms/ic-icon-arrow-down', '0a55c3d1bf']
]
const glyphs = new Map(await Promise.all(interfaceGlyphs.map(async ([name, checksum, implicitFill]) => {
  const file = await readFile(path.join(root, '..', 'public', 'images', name + '.svg'), 'utf8')
  const start = file.indexOf('<svg ')
  if (start < 0) throw new Error(`Missing SVG root for ${name}`)
  const original = `data:image/svg+xml,${encodeURIComponent(file.slice(start))}`
  const themed = themeInlineGlyph(original, {implicitFill})
  if (themed === original) throw new Error(`No themed SVG fill for ${name}`)
  return [`${cdn}/dist/images/${name}-${checksum}.svg`, themed]
})))

async function request(url, contentType) {
  const response = await fetch(url, {signal: AbortSignal.timeout(20000)})
  if (!response.ok || !response.headers.get('content-type')?.startsWith(contentType)) {
    throw new Error(`Unexpected response for ${url} (${response.status})`)
  }
  return Buffer.from(await response.arrayBuffer())
}

function currentBundles(index) {
  const results = new Map()
  for (const [key, entry] of Object.entries(index)) {
    const [file, variant] = key.split('$$$$$$$$$$$')
    if (!variant.startsWith('new_styles_normal_contrast')) continue
    const stem = file.replace(/\.s[ac]ss$/, '')
    const folder = entry.includesNoVariables ? 'no_variables' : variant
    const url = new URL(`${folder}/${stem}-${entry.combinedChecksum}.css`, base).href
    if (new URL(url).origin !== tenant) throw new Error('Unexpected bundle origin')
    results.set(url, {file, variant, url})
  }
  return [...results.values()]
}

async function publishedCSS(url) {
  const file = path.join(cache, sha(url) + '.css')
  try {
    return await readFile(file, 'utf8')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  const data = await request(url, 'text/css')
  await writeFile(file, data)
  return data.toString('utf8')
}

async function inBatches(list, fn) {
  const results = []
  for (let start = 0; start < list.length; start += 12) {
    results.push(...await Promise.all(list.slice(start, start + 12).map(fn)))
  }
  return results
}

function iconDimension(data) {
  if (data.length < 24 || data.toString('hex', 0, 8) !== '89504e470d0a1a0a') return undefined
  if (data.readUInt32BE(16) !== data.readUInt32BE(20)) return undefined
  return data.readUInt32BE(16)
}

async function loadIcons() {
  const result = {}
  for (const size of [16, 32, 48, 64, 128]) {
    const filename = size + '.png'
    const file = path.join(icons, filename)
    if (iconDimension(await readFile(file)) !== size) throw new Error(`Unexpected PNG dimensions: ${file}`)
    result[size] = `icons/${filename}`
    await copyFile(file, path.join(out, result[size]))
  }
  return result
}

function savedDisposition(name, contents, known, bundleStems) {
  if (/^variables-.+\.js$/.test(name)) return 'Canvas branding data consumed by rendered rules'
  if (/\.mjs$/.test(name)) return 'PDF worker, Canvas page paint is outside this file'
  if (/\.js$/.test(name)) return 'Tenant integration script, CSS it creates in the page is evaluated separately'
  if (/^variables-.+\.css$/.test(name)) return 'Account properties mapped by their use in color declarations'
  if (known.has(name)) return 'Indexed stylesheet; see the comparison with the published input'
  if (bundleStems.has(name.replace(/-[\da-f]{10}\.css$/, ''))) return 'Historical capture of an indexed stylesheet'
  const report = {selectors: 0, themed: 0, original: 0, pseudo: {}, originalLiterals: []}
  transformCSS(contents, {report})
  if (report.themed) throw new Error(`Unmapped saved CSS with color declarations: ${name}`)
  return 'Additional account stylesheet, contains no mapped color declarations'
}

function rulesFor(bundle, targetFile, firstID) {
  return [tenant, cdn].map((host, offset) => ({
    id: firstID + offset,
    action: {type: 'redirect', redirect: {extensionPath: '/' + targetFile}},
    condition: {
      urlFilter: '|' + normalizeAssetURL(bundle.url, host) + '|',
      isUrlFilterCaseSensitive: true,
      initiatorDomains: ['uwmil.instructure.com'],
      resourceTypes: ['stylesheet']
    }
  }))
}

function structure(root) {
  const members = []
  root.walk(node => {
    let depth = 0
    for (let ancestor = node.parent; ancestor && ancestor.type !== 'root'; ancestor = ancestor.parent) depth++
    if (node.type === 'rule') members.push([depth, 'rule', node.selector])
    if (node.type === 'atrule') members.push([depth, 'at', node.name, node.name === 'import' ? '' : node.params])
    if (node.type === 'decl') {
      const stable = !paintRole(node.prop) && !/url\(/i.test(node.value)
      members.push([depth, 'decl', node.prop, node.important ?? false, stable ? node.value : ''])
    }
  })
  return sha(JSON.stringify(members))
}

function normalizeSpacing(value) {
  const parsed = parseValue(value)
  parsed.walk(node => {
    if (node.type === 'space') node.value = ' '
    if (node.before !== undefined) node.before = ''
    if (node.after !== undefined) node.after = ''
  })
  return parsed.toString().trim()
}

function normalizeSelector(selector) {
  return normalizeSpacing(selector).replace(/\\[\s\S]|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\s*[>+~]\s*/g, part =>
    /^["'\\]/.test(part) ? part : part.trim())
}

function selectorDeclarations(root) {
  const selectors = new Map()
  root.walkRules(rule => {
    const scope = []
    for (let parent = rule.parent; parent && parent.type !== 'root'; parent = parent.parent) {
      if (parent.type === 'atrule') scope.unshift(`@${parent.name} ${normalizeSpacing(parent.params)}`)
      if (parent.type === 'rule') scope.unshift(normalizeSelector(parent.selector))
    }
    const declarations = rule.nodes.filter(node => node.type === 'decl').map(node =>
      `${node.prop}: ${normalizeSpacing(node.value)}${node.important ? ' !important' : ''}`)
    for (const selector of rule.selectors) {
      const key = [...scope, normalizeSelector(selector)].join(' → ')
      const known = selectors.get(key) ?? new Set()
      for (const declaration of declarations) known.add(declaration)
      selectors.set(key, known)
    }
  })
  return selectors
}

function compareCapture(contents, selectors, published, tree) {
  if (contents === published) return {match: 'exact'}
  if (contents.replace(/^\uFEFF/, '') === published.replace(/^\uFEFF/, '')) return {match: 'byte-order-mark'}

  const current = selectorDeclarations(tree)
  const captureOnly = [...selectors.keys()].filter(selector => !current.has(selector))
  const publishedOnly = [...current.keys()].filter(selector => !selectors.has(selector))
  const declarationDifferences = []
  for (const [selector, declarations] of selectors) {
    const other = current.get(selector)
    if (!other) continue
    const removed = [...declarations].filter(decl => !other.has(decl))
    const added = [...other].filter(decl => !declarations.has(decl))
    if (removed.length || added.length) declarationDifferences.push({selector, captureOnly: removed, publishedOnly: added})
  }
  if (!captureOnly.length && !publishedOnly.length && !declarationDifferences.length) {
    return {match: 'same-scoped-selectors-and-declarations'}
  }
  return {match: 'different', captureOnly, publishedOnly, declarationDifferences}
}

await mkdir(path.join(out, 'icons'), {recursive: true})
await mkdir(path.join(out, 'sheets'), {recursive: true})
await mkdir(cache, {recursive: true})

const index = JSON.parse(await request(base + 'brandable_css_bundles_with_deps.json', 'application/json'))
const bundles = currentBundles(index)
const byFilename = new Set(bundles.map(item => new URL(item.url).pathname.split('/').at(-1)))
const bundleStems = new Set([...byFilename].map(name => name.replace(/-[\da-f]{10}\.css$/, '')))
const saved = []
const capturedStyles = new Map()
const variables = new Set()
const buttonTokens = {}
for (const entry of await readdir(sources, {withFileTypes: true})) {
  if (!entry.isFile()) continue
  const bytes = await readFile(path.join(sources, entry.name))
  const contents = bytes.toString('utf8')
  if (/\.css$/i.test(entry.name)) {
    const tree = postcss.parse(contents)
    capturedStyles.set(entry.name, {contents, selectors: selectorDeclarations(tree)})
    discoverColorVariables(tree, variables)
    if (/^variables-.+\.css$/.test(entry.name)) Object.assign(buttonTokens, brandButtonTokens(tree))
  }
  saved.push({
    file: entry.name, sha256: sha(bytes), bytes: bytes.length,
    disposition: savedDisposition(entry.name, contents, byFilename, bundleStems)
  })
}

const originals = await inBatches(bundles, bundle => publishedCSS(bundle.url))
const trees = originals.map(text => postcss.parse(text))
for (const tree of trees) discoverColorVariables(tree, variables)
const captureMatches = new Map()
for (const [index, bundle] of bundles.entries()) {
  const name = new URL(bundle.url).pathname.split('/').at(-1)
  const capture = capturedStyles.get(name)
  if (!capture) continue
  const matches = captureMatches.get(name) ?? []
  matches.push({url: bundle.url, ...compareCapture(capture.contents, capture.selectors, originals[index], trees[index])})
  captureMatches.set(name, matches)
}
for (const entry of saved) {
  const capture = capturedStyles.get(entry.file)
  if (!capture) continue
  entry.scopedSelectors = [...capture.selectors.keys()]
  entry.publishedMatches = captureMatches.get(entry.file) ?? []
}
const rules = []
const inventory = []
const written = new Map()
for (const [i, bundle] of bundles.entries()) {
  const report = {selectors: 0, themed: 0, original: 0, pseudo: {}, originalLiterals: []}
  const source = normalizeAssetURL(bundle.url, cdn)
  const before = structure(trees[i])
  const css = transformCSS(trees[i], {source, variables, report, glyphs})
  if (before !== structure(postcss.parse(css))) throw new Error(`Changed selectors or non-color declarations in ${bundle.url}`)
  let replacement = null
  if (report.themed) {
    // A running Chrome instance can keep the registered redirect until reload.
    // Derive its target from the stock input and its asset base, not the palette.
    const filename = 'sheets/' + sha(JSON.stringify([originals[i], report.rebasedAssetURLs ?? []])).slice(0, 20) + '.css'
    const themeHash = sha(css)
    const previous = written.get(filename)
    if (previous && previous !== themeHash) throw new Error(`Conflicting replacement for ${bundle.url}`)
    if (!previous) {
      const file = path.join(out, filename)
      const pending = `${file}.${process.pid}.tmp`
      try {
        await writeFile(pending, css)
        await rename(pending, file)
      } finally {
        await rm(pending, {force: true})
      }
      written.set(filename, themeHash)
    }
    rules.push(...rulesFor(bundle, filename, rules.length + 1))
    replacement = filename
  }
  inventory.push({file: bundle.file, url: bundle.url, replacement, structureSha256: before, ...report})
}

for (const current of await readdir(path.join(out, 'sheets'))) {
  if (/^[a-f0-9]{20}\.css$/.test(current) && !written.has('sheets/' + current)) {
    await unlink(path.join(out, 'sheets', current))
  }
}

const iconMap = await loadIcons()
const readerMatch = readerOrigin + '/run.html*'
await save('rules.json', rules)
await save('manifest.json', {
  manifest_version: 3,
  name: 'UWM Canvas Dark',
  version: '1.0.27',
  description: 'A dark color palette for UWM Canvas with Canvas’s original interaction rules.',
  minimum_chrome_version: '131',
  permissions: ['storage', 'declarativeNetRequestWithHostAccess'],
  host_permissions: [tenant + '/*', cdn + '/*'],
  icons: iconMap,
  action: {default_title: 'UWM Canvas Dark', default_popup: 'popup.html', default_icon: iconMap},
  declarative_net_request: {
    rule_resources: [{id: 'canvas_colors', enabled: true, path: 'rules.json'}]
  },
  web_accessible_resources: [{resources: ['sheets/*.css'], matches: [tenant + '/*']}],
  content_scripts: [
    {matches: [tenant + '/*'], js: ['page.js'], css: ['page.css'], run_at: 'document_start', all_frames: true, match_about_blank: true},
    {matches: [tenant + '/*'], js: ['rendered-styles.js'], world: 'MAIN', run_at: 'document_start', all_frames: true, match_about_blank: true},
    {matches: [readerMatch], js: ['lightcodepedia.js'], css: ['lightcodepedia.css'], run_at: 'document_start', all_frames: true},
    {matches: [readerMatch], js: ['rendered-styles.js'], world: 'MAIN', run_at: 'document_start', all_frames: true}
  ]
})

for (const filename of ['page.js', 'popup.html', 'popup.js', 'popup.css']) {
  await copyFile(path.join(root, 'extension', filename), path.join(out, filename))
}
const pageSheet = await readFile(path.join(root, 'extension', 'page.css'), 'utf8')
const tones = Object.entries(buttonTokens).map(([name, tone]) => `  ${name}: ${tone};`)
await writeFile(path.join(out, 'page.css'), pageSheet + `
@media screen {
  :root[data-uwd-theme] {
${tones.join('\n')}
  }
}
`)

const readerTokens = Object.entries(readerPalette).map(([name, value]) => `    ${name}: ${value};`).join('\n')
const readerSheet = await readFile(path.join(root, 'extension', 'lightcodepedia.css'), 'utf8')
await writeFile(path.join(out, 'lightcodepedia.css'), `@media screen and (forced-colors: none) {
  :root[${readerThemeAttribute}] {
${readerTokens}
    --uwd-page: var(--lc-bg);
    color-scheme: dark;
    background-color: var(--lc-bg);
    color: var(--lc-ink);
  }
}
@media print {
  :root[${readerThemeAttribute}] { color-scheme: only light; }
}
${readerSheet}
`)

await build({
  entryPoints: ['rendered-styles.js', 'lightcodepedia.js'].map(file => path.join(root, 'extension', file)),
  outdir: out,
  bundle: true,
  platform: 'browser',
  target: 'chrome131',
  define: {
    __UWD_INDEXED_CDN__: JSON.stringify(bundles.map(item => new URL(item.url).pathname)),
    __UWD_INTERFACE_GLYPHS__: JSON.stringify([...glyphs])
  },
  minify: true,
  legalComments: 'eof'
})

await writeFile(path.join(root, 'build', 'coverage.json'), stringify({saved, stylesheets: inventory}))
console.log(`Accounted for ${saved.length} saved files, ${bundles.length} indexed URLs, and ${written.size} themed CSS files.`)
console.log(`Chrome package: ${out}`)
