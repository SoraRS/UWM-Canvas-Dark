import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {converter, parse} from 'culori'
import postcss from 'postcss'
import {brandButtonTokens, darkColor, PAGE, transformCSS} from './paint.mjs'

const toLab = converter('oklab')
const lightness = color => toLab(parse(color)).l

test('white shares the page color and a stock darker hover mirrors its lightness change', () => {
  assert.equal(darkColor('#fff', 'surface'), `var(--uwd-page, ${PAGE})`)
  const before = '#f2f4f4'
  const after = '#e4e8e8'
  const lightDelta = lightness(before) - lightness(after)
  const darkDelta = lightness(darkColor(after, 'surface')) - lightness(darkColor(before, 'surface'))
  assert.ok(darkDelta > 0 && Math.abs(darkDelta - lightDelta) < .007)
})

test('the original rules, combo states, animation timing and geometry survive the transform', () => {
  const source = `.Button {border-radius: 3px; background: #fff; transition: background .2s ease 20ms}
.Button:not(:disabled):hover {background-color: #e8e8e8}
@media screen {.Button[aria-selected="true"]:hover:focus-visible {outline: 3px solid #12618c; outline-offset: 2px}}
.Button:disabled {background: #e5e5e5}`
  const rules = []
  const output = postcss.parse(transformCSS(source))
  output.walkRules(rule => rules.push(rule.selector))
  assert.deepEqual(rules, ['.Button', '.Button:not(:disabled):hover', '.Button[aria-selected="true"]:hover:focus-visible', '.Button:disabled'])
  assert.match(output.toString(), /transition: background \.2s ease 20ms/)
  assert.match(output.toString(), /outline: 3px solid light-dark\(/)
  assert.match(output.toString(), /outline-offset: 2px/)
})

test('gradient stops are recolored while their placement and external images are kept', () => {
  const url = 'https://du11hjcvx0uqb.cloudfront.net/dist/brandable_css/common.css'
  const source = '.fade { background: linear-gradient(90deg, transparent 0%, #fff 80%), url(../img/photo.png); }'
  const output = transformCSS(source, {source: url})
  assert.match(output, /90deg, transparent 0%, light-dark\(#fff, var\(--uwd-page, #10141a\)\) 80%/)
  assert.match(output, /url\(https:\/\/du11hjcvx0uqb.cloudfront.net\/dist\/img\/photo\.png\)/)
  assert.equal(transformCSS(output, {source: url}), output)
})

test('rebased asset URLs depend on the stock stylesheet location and survive a palette change', () => {
  const root = 'https://cdn.example.test/dist/'
  const input = '@import "./other.css"; .arrow { background: white url(./arrow.svg); cursor: url(../pointer.cur), auto; }'
  const transform = (source, glyph) => {
    const report = {selectors: 0, themed: 0, original: 0, pseudo: {}, originalLiterals: []}
    const glyphs = new Map([[new URL('./arrow.svg', source).href, glyph]])
    const css = transformCSS(input, {source, report, glyphs})
    return {css, assets: report.rebasedAssetURLs}
  }
  const first = transform(root + 'bundle/main.css', 'data:image/svg+xml,new-paint')
  const second = transform(root + 'bundle/main.css', 'data:image/svg+xml,other-paint')
  assert.notEqual(first.css, second.css)
  assert.deepEqual(first.assets, second.assets)
  assert.deepEqual(first.assets, [root + 'bundle/arrow.svg', root + 'pointer.cur', root + 'bundle/other.css'])
  assert.notDeepEqual(first.assets, transform(root + 'other/main.css', 'data:image/svg+xml,new-paint').assets)
})

test('translucent white dialog curtains become dark with their opacity preserved', () => {
  const source = '.ui-widget-overlay {background: rgba(39,53,64,.75); background-color: rgba(255,255,255,.75)}'
  const output = postcss.parse(transformCSS(source))
  const [rule] = output.nodes
  assert.equal(rule.nodes[0].value, 'rgba(39,53,64,.75)')
  assert.match(rule.nodes[1].value, /^light-dark\(rgba\(255,255,255,.75\), oklab\(.+ \/ 0.75\)\)$/)
})

test('an existing color-scheme branch leaves other color tokens eligible', () => {
  const source = '.overlay {background: linear-gradient(light-dark(black,white), #fff)}'
  const output = transformCSS(source)
  assert.match(output, /linear-gradient\(light-dark\(black,white\), light-dark\(#fff, var\(--uwd-page, #10141a\)\)/)
  assert.equal(transformCSS(output), output)
})

test('the Canvas modules arrow retains its SVG geometry in both image choices', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 5"><path fill="#999" d="M2 5L0 2h4z"/></svg>'
  const source = `.module-select {background-image: url('data:image/svg+xml;charset=US-ASCII,${encodeURIComponent(svg)}');background-position:right 12px center;background-size:12px}`
  const output = transformCSS(source)
  const themed = decodeURIComponent(output)
  assert.match(themed, /var\(--uwd-original-glyph, url\(/)
  assert.match(themed, /fill="#999" d="M2 5L0 2h4z"\/>/)
  assert.match(themed, /var\(--uwd-dark-glyph, url\(/)
  assert.match(themed, /fill="#999" d="M2 5L0 2h4z" style="fill:#[0-9a-f]{6}"/)
  assert.match(output, /background-position:right 12px center;background-size:12px/)
  assert.equal(transformCSS(output), output)
})

test('brand button states share an anchor chosen from the stock button color', () => {
  const stock = postcss.parse(':root {--ic-brand-button--primary-bgd: #27729B;}')
  const anchor = brandButtonTokens(stock)['--uwd-primary-button-tone']
  const sum = Number(anchor.match(/calc\(([.\d]+) - l\)/)[1])
  const base = lightness('#27729b')
  const hover = lightness('#266d94')
  assert.ok(Math.abs((sum - base) - lightness(darkColor('#27729b', 'surface'))) <= .002)
  assert.ok(sum - hover > sum - base)
  const output = transformCSS('.Button--primary:hover {background: var(--ic-brand-button--primary-bgd-darkened-5)}')
  assert.match(output, /var\(--uwd-primary-button-tone, calc\(/)
})
