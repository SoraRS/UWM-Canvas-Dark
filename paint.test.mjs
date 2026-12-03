import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {converter, parse, wcagContrast} from 'culori'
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
  const input = `.button{background:${before}}.button:hover{background:${after}}`
  assert.equal(transformCSS(input),
    `.button{background:light-dark(${before}, ${darkColor(before, 'surface')})}` +
    `.button:hover{background:light-dark(${after}, ${darkColor(after, 'surface')})}`)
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

test('literal variable fallbacks adapt without replacing their variable references', () => {
  const source = '.plain{background:var(--missing,#fff)}' +
    '.nested:hover{background:var(--base,var(--next,linear-gradient(#fff,#eef7ff)))}' +
    '.reader{color:var(--lc-ink,#111);transition:color .2s ease 30ms}'
  const options = {variables: new Set(['--lc-ink']), preserveVariables: new Set(['--lc-ink'])}
  const output = transformCSS(source, options)
  assert.match(output, /var\(--missing,light-dark\(#fff, var\(--uwd-page, #10141a\)\)\)/)
  assert.match(output, /\.nested:hover\{background:var\(--base,var\(--next,linear-gradient\(light-dark\(/)
  assert.match(output, /var\(--lc-ink,light-dark\(#111, #[a-f0-9]{6}\)\)/)
  assert.match(output, /transition:color \.2s ease 30ms/)
  assert.equal(transformCSS(output, options), output)
})

test('paired interaction fills preserve a visible change and the original state selectors', () => {
  const source = `@media screen {
    .nav > .control {background:#0066cc;transition:background .2s ease 30ms}
    .nav>.control:hover:not(:disabled) {background:#0052a3}
    .nav>.control:focus-visible {background:#0052a3}
    .nav>.control:active {background:#003d7a}
    .nav>.control[aria-selected="true"] {background:#003d7a}
    .nav>.control.is-pressed {background:#003d7a}
    .nav>.control.control--selected {background:#003d7a}
    .nav>.control:checked {background:#003d7a}
  }
  .nav>.control:hover {background:#0052a3}
  .unpaired:active {background:#003d7a}`
  const output = postcss.parse(transformCSS(source))
  const fills = []
  output.walkDecls('background', decl => fills.push(decl.value.match(/light-dark\((#[0-9a-f]+), (#[0-9a-f]+)\)/i)?.slice(1)))
  const [rest, ...states] = fills
  assert.deepEqual(rest, ['#0066cc', darkColor('#0066cc', 'surface')])
  for (const [, dark] of states.slice(0, 7)) {
    assert.ok(lightness(dark) - lightness(rest[1]) >= .06)
    assert.ok(wcagContrast(dark, '#f2f4f5') >= 4.5)
  }
  assert.equal(states[0][1], states[1][1])
  assert.ok(lightness(states[2][1]) > lightness(states[0][1]))
  assert.deepEqual(states.slice(-2), ['#0052a3', '#003d7a'].map(stock => [stock, darkColor(stock, 'surface')]))
  assert.match(output.toString(), /\.nav>\.control:hover:not\(:disabled\)/)
  assert.match(output.toString(), /transition:background \.2s ease 30ms/)
  assert.equal(transformCSS(output.toString()), output.toString())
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

test('Dashboard card shadows keep their geometry and alpha, with greater emphasis on hover', () => {
  const source = '.ic-DashboardCard{box-shadow:0 2px 5px rgba(0,0,0,.3)}' +
    '.no-touch .ic-DashboardCard:hover{box-shadow:0 4px 10px rgba(0,0,0,.35)}'
  const output = transformCSS(source)
  assert.equal(output, '.ic-DashboardCard{box-shadow:0 2px 5px light-dark(rgba(0,0,0,.3), oklab(0.55 0 0 / 0.3))}' +
    '.no-touch .ic-DashboardCard:hover{box-shadow:0 4px 10px light-dark(rgba(0,0,0,.35), oklab(0.7 0 0 / 0.35))}')
  assert.equal(transformCSS(output), output)
})

test('soft elevation layers adapt independently of masks, hard edges, and other shadow uses', () => {
  const source = '.new-surface{box-shadow:rgba(0,0,0,.2) 0 1px .5rem, 0 2px 6px rgba(0,0,0,.15);' +
    'text-shadow:0 1px 1px rgba(0,0,0,.4);filter:drop-shadow(0 1px 2px rgba(0,0,0,.3))}' +
    '.cropper{box-shadow:0 0 1px 270px rgba(0,0,0,.7), 0 1px 0 rgba(0,0,0,.2), 0 0 8px #000}' +
    '.dynamic-mask{box-shadow:0 calc(1px + 2px) 0 40px rgba(0,0,0,.5)}' +
    '.mixed{box-shadow:inset 0 0 2px rgba(0,0,0,.5), 0 0 1px 30px rgba(0,0,0,.5)}'
  const output = transformCSS(source)
  assert.equal(output, source
    .replace('rgba(0,0,0,.2) 0 1px .5rem', 'light-dark(rgba(0,0,0,.2), oklab(0.55 0 0 / 0.2)) 0 1px .5rem')
    .replace('0 2px 6px rgba(0,0,0,.15)', '0 2px 6px light-dark(rgba(0,0,0,.15), oklab(0.55 0 0 / 0.15))')
    .replace('inset 0 0 2px rgba(0,0,0,.5)', 'inset 0 0 2px light-dark(rgba(0,0,0,.5), oklab(0.7 0 0 / 0.5))'))
  assert.equal(transformCSS(output), output)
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
