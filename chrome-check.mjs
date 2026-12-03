import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {converter, parse, wcagContrast} from 'culori'
import postcss from 'postcss'
import {darkColor} from './paint.mjs'

const require = createRequire(import.meta.url)
const {chromium} = require(process.env.PW_PATH ?? 'playwright')
const tenant = 'https://uwmil.instructure.com'
const cdn = 'https://du11hjcvx0uqb.cloudfront.net'
const basePath = '/dist/brandable_css/new_styles_normal_contrast/bundles/'
const dashboard = cdn + basePath + 'dashboard_card-7ef7335416.css'
const contentNext = cdn + basePath + 'content_next-e727fdceef.css'
const listview = cdn + basePath + 'ui_listview-e1288a26b3.css'
const unknown = cdn + basePath + 'fixture-only.css'
const sameOrigin = tenant + basePath + 'late-fixture-only.css'
const evaluations = 'https://uwm-integration.bluera.com'
const footerImage = cdn + '/dist/images/footer-logo-878a92a06f.png'
const dateArrows = [
  ['prev', 'left', '98868663f2'],
  ['next', 'right', '2bbc032252']
]
const legacyGlyphs = [
  ['breadcrumb-arrow-light', '8702eeae02'],
  ['forms/ic-icon-arrow-down', '0a55c3d1bf']
]
const statusButtons = ['success', 'warning', 'danger', 'unpublished', 'published']
const root = path.dirname(fileURLToPath(import.meta.url))
const extension = path.join(root, 'build', 'extension')
const {stylesheets} = JSON.parse(await readFile(path.join(root, 'build', 'coverage.json'), 'utf8'))
const common = stylesheets.find(({url}) => url.startsWith(tenant + basePath + 'common-'))
const bundle = new URL(new URL(common.url).pathname, cdn).href
const source = process.argv[2] ?? path.join(process.env.USERPROFILE, 'Desktop', 'UWM Brandable')
const toLab = converter('oklab')
const lightness = value => toLab(parse(value)).l
const rgbGradientStops = image => [...image.matchAll(/rgb\(\d+, \d+, \d+\)/g)].map(match => match[0])
const html = `<!doctype html>
<html lang="en">
<head>
  <link rel="stylesheet" href="${bundle}">
  <link rel="stylesheet" href="${dashboard}">
  <link rel="stylesheet" href="${contentNext}">
  <link rel="stylesheet" href="${listview}">
  <link rel="stylesheet" href="${unknown}">
  <style id="system-widget-style">#system-widget { background-color: white; color: #202020; }</style>
  <style>
    :root {
      --ic-brand-font-color-dark: #202020;
      --ic-brand-global-nav-bgd: #333333;
      --ic-brand-button--primary-bgd: #27729b;
      --ic-brand-button--primary-bgd-darkened-5: #266d94;
      --ic-brand-button--primary-bgd-darkened-15: #226184;
      --ic-brand-button--primary-text: white;
    }
    .ic-Layout-wrapper { max-width: 760px; }
    .demo-disabled:disabled { background: #eee; }
    .tester:focus-visible { outline: solid 3px #27729b; outline-offset: 3px; }
    .fixture-group button[aria-expanded="true"] + .fixture-menu { display: block; }
    .fixture-menu { display: none; background-color: white; }
    #check:checked + span { background: #e5f2f8; }
    #check + span { background: #fff; }
    #tab { background: white; transition: background-color 0.15s linear 20ms; }
    #tab[aria-selected="true"] { background: #ececec; }
    #tab[aria-selected="true"]:hover { background: #dedede; }
    .module-selector {width: 200px;}
    .fixture-field { all: initial; display: block; }
    .fixture-formFieldLayout__label { all: initial; color: #202020; }
    .fixture-input { all: initial; color: #202020; }
    .fixture-facade { background: #fff; }
  </style>
</head>
<body>
<nav id="breadcrumbs" aria-label="Breadcrumbs"><ol>
  <li><a href="#main">Home</a></li><li><a href="#main">Course</a></li>
  <li id="legacy-crumb" aria-current="page"><span class="screenreader-only">Details</span></li>
</ol></nav>
<main class="ic-Layout-wrapper" id="main">
  <div class="ic-DashboardCard" id="card">A dashboard card</div>
  <div id="dashboard_header_container"><div id="responsive-header" style="background-color: white">Dashboard</div></div>
  <button class="btn tester" id="today">Today</button>
  <button class="btn demo-disabled" id="disabled" disabled>Disabled</button>
  <label><input type="checkbox" id="check"><span id="checkbox-label">Mark</span></label>
  <div class="fixture-group">
    <button class="btn" aria-expanded="false" id="menu-button">Open menu</button>
    <div class="fixture-menu" id="menu" role="menu"><button role="menuitem">Example</button></div>
  </div>
  <div id="late-widget">Dynamic Canvas widget</div>
  <div id="system-widget">System theme widget</div>
  <label class="css-calendar-formFieldLayout" for="calendar-input">
    <span class="css-calendar-formFieldLayout__label">Calendar</span>
    <span class="css-calendar-textInput__facade"><input id="calendar-input"></span>
  </label>
  <div id="calendar-editor"></div>
  <div id="calendar_color_style_overrides"><style>
    .group_calendar_green, .group_calendar_green:hover, .group_calendar_green:focus {
      color: #008559; border-color: #008559; background-color: #008559;
    }
    .group_calendar_pale, .group_calendar_pale:hover, .group_calendar_pale:focus {
      color: #efefef; border-color: #efefef; background-color: #efefef;
    }
  </style></div>
  <span id="calendar-event-marker" class="group_calendar_green" aria-hidden="true">●</span>
  <div id="edit_event" class="fixture-calendar-dialog group_calendar_green">
    <div id="edit_event_tabs">
      <a id="calendar-dialog-tab" href="#calendar-dialog-label">Event</a>
      <label id="calendar-dialog-label" for="calendar-context">Calendar</label>
      <select id="calendar-context"><option value="green">Personal</option><option value="pale">Course</option></select>
    </div>
  </div>
  <button id="tab" role="tab" aria-selected="true">Selected tab</button>
  <button id="primary" class="Button Button--primary">Save</button>
  ${statusButtons.map(kind => `<button id="status-${kind}" class="btn btn-${kind}">${kind}</button>`).join('')}
  <ul class="ui-listview ui-listview-no-rounded-bottom">
    <li id="listview-row"><span class="ui-listview-text">Module-link preview</span></li>
  </ul>
  <div id="context_modules_sortable_container">
    <div class="module-selector-container">
      <div class="module-selector">
        <select class="module-select" id="module-picker" aria-label="Module"><option>Module</option></select>
      </div>
    </div>
  </div>
  <select class="ic-Input" id="legacy-select" aria-label="Legacy option">
    <option value="first">First</option><option value="second">Second</option>
  </select>
  <div id="inbox-row" style="background-color: rgb(229, 242, 248); box-shadow: rgb(0, 142, 226) -4px 0px 0px 0px inset;"><div data-testid="conversation">Inbox row</div></div>
  <div id="unknown">Unknown CSS asset</div>
  <div id="late-linked-sheet">Late linked Canvas stylesheet</div>
  <div id="assignment_show">
    <div class="description user_content enhanced">
      <p><span id="assignment-brand-text" style="color: var(--ic-brand-font-color-dark);"><strong>Assignment details</strong></span></p>
      <p><span id="assignment-custom-text" style="color: #eb6ba0;">Author's accent color</span></p>
    </div>
  </div>
  <div id="GradeSummarySelectMenuGroup">
    ${[['course_select_menu', 'Course'], ['assignment_sort_order_select_menu', 'Arrange By']].map(([id, title]) => `
      <label class="fixture-field" for="${id}">
        <span class="fixture-formFieldLayout__label">${title}</span>
        <span class="fixture-facade"><input class="fixture-input" id="${id}" role="combobox" aria-expanded="false"
          aria-controls="${id}_options" value="Example" readonly></span>
      </label>
      <ul id="${id}_options" role="listbox" hidden><li role="option">Example</li></ul>
    `).join('')}
  </div>
  <table id="grades_summary"><tbody><tr><td>
    <svg viewBox="0 0 160 30" width="160" height="30" aria-hidden="true">
      <line id="grade-guide" class="median" x1="20" y1="3" x2="20" y2="27" stroke="#556572" stroke-width="2"/>
      <rect id="grade-score" class="myScore" x="43" y="8" width="14" height="14" stroke="#224488" stroke-width="2" rx="3" fill="#aabbdd"/>
    </svg>
  </td></tr></tbody></table>
  <script>
    document.querySelector('#calendar-context').addEventListener('change', event => {
      document.querySelector('#edit_event').className = 'group_calendar_' + event.target.value + ' fixture-calendar-dialog';
    });
    document.querySelector('#menu-button').addEventListener('click', e => {
      const button = e.currentTarget;
      button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') === 'false'));
    });
    for (const input of document.querySelectorAll('#GradeSummarySelectMenuGroup [role=combobox]')) {
      const options = document.getElementById(input.getAttribute('aria-controls'));
      const open = value => {
        input.setAttribute('aria-expanded', String(value));
        options.hidden = !value;
      };
      input.addEventListener('click', () => open(true));
      input.addEventListener('keydown', event => {
        if (event.key === 'ArrowDown') open(true);
        if (event.key === 'Escape') open(false);
      });
    }
  </script>
</main>
<div class="ui-datepicker" style="display:block">
  <div class="ui-datepicker-header ui-widget-header">
    <a class="ui-datepicker-prev" href="#month" aria-label="Previous month"></a>
    <a class="ui-datepicker-next" href="#month" aria-label="Next month"></a>
    <div id="month" class="ui-datepicker-title">Calendar month</div>
  </div>
</div>
<footer id="footer" class="ic-app-footer">
  <a class="footer-logo ic-app-footer__logo-link" href="https://www.instructure.com/" aria-label="By Instructure"></a>
</footer>
</body></html>`

const toolPage = `<!doctype html><body class="ic-framed-lti-tool">
  <form id="launch" action="${evaluations}/launch" method="post" target="tool_content"></form>
  <iframe name="tool_content" class="tool_launch" title="Course Evaluations" src="about:blank" style="border:0"></iframe>
  <iframe class="tool_launch" title="Other tool" src="${evaluations}/launch" style="border:0"></iframe>
  <script>document.querySelector('#launch').submit()</script>
</body>`
const toolDocument = `<!doctype html><body style="background-color:white;color:black">
  <label>Comment <input></label><button onclick="this.textContent='Saved'">Save</button>
</body>`

const context = await chromium.launchPersistentContext('', {
  executablePath: process.env.CHROMIUM_BIN,
  headless: true,
  ignoreDefaultArgs: ['--disable-extensions'],
  args: ['--load-extension=' + extension, '--disable-extensions-except=' + extension]
})

const pauseFor = (page, condition, arg) => page.waitForFunction(condition, arg, {timeout: 5000})
async function hasRenderedColor(page, selector, color, fromRight, tolerance = 1) {
  const pixels = await page.locator(selector).screenshot()
  return page.evaluate(async ({image, color, fromRight, tolerance}) => {
    const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + image)).blob())
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const context = canvas.getContext('2d')
    context.drawImage(bitmap, 0, 0)
    const width = fromRight ?? bitmap.width
    const {data} = context.getImageData(bitmap.width - width, 0, width, bitmap.height)
    const expanded = /^#[\da-f]{3}$/i.test(color)
      ? '#' + color.slice(1).split('').map(part => part.repeat(2)).join('')
      : color
    const rgb = expanded.slice(1).match(/../g).map(part => parseInt(part, 16))
    for (let i = 0; i < data.length; i += 4) {
      if (rgb.every((component, j) => Math.abs(data[i + j] - component) <= tolerance)) return true
    }
    return false
  }, {image: pixels.toString('base64'), color, fromRight, tolerance})
}
async function checkStylesheetSyntax(page) {
  const inventory = JSON.parse(await readFile(path.join(root, 'build', 'coverage.json'), 'utf8'))
  const seen = new Set()
  const changed = []
  function declarations(css) {
    const values = []
    postcss.parse(css).walkDecls(decl => values.push([decl.prop, decl.value]))
    return values
  }
  for (const source of inventory.stylesheets.filter(entry => entry.replacement)) {
    const key = createHash('sha256').update(source.url).digest('hex')
    const stock = await readFile(path.join(tmpdir(), 'uwm-indexed-css', key + '.css'), 'utf8')
    const stableId = createHash('sha256').update(JSON.stringify([stock, source.rebasedAssetURLs ?? []])).digest('hex')
    assert.equal(source.replacement, `sheets/${stableId.slice(0, 20)}.css`)
    const original = declarations(stock)
    const replacement = declarations(await readFile(path.join(extension, source.replacement), 'utf8'))
    for (const [index, [property, dark]] of replacement.entries()) {
      const value = original[index][1]
      if (value === dark || !/light-dark\(|var\(--uwd-original-glyph,/.test(dark)) continue
      const fingerprint = JSON.stringify([property, value, dark])
      if (seen.has(fingerprint)) continue
      seen.add(fingerprint)
      changed.push([property, value, dark])
    }
  }
  const invalid = await page.evaluate(declarations => declarations.filter(([property, original, dark]) =>
    CSS.supports(property, original) && !CSS.supports(property, dark)), changed)
  assert.deepEqual(invalid, [])
  return changed.length
}
try {
  const commonKey = createHash('sha256').update(common.url).digest('hex')
  const listviewKey = createHash('sha256').update(listview.replace(cdn, tenant)).digest('hex')
  const files = new Map([
    [bundle, await readFile(path.join(tmpdir(), 'uwm-indexed-css', commonKey + '.css'))],
    [dashboard, await readFile(path.join(source, path.basename(dashboard)))],
    [contentNext, await readFile(path.join(source, path.basename(contentNext)))],
    [listview, await readFile(path.join(tmpdir(), 'uwm-indexed-css', listviewKey + '.css'))],
    [unknown, Buffer.from('#unknown {background: white}')]
  ])
  await context.route('https://du11hjcvx0uqb.cloudfront.net/**', route => {
    const file = files.get(route.request().url())
    return file ? route.fulfill({contentType: 'text/css', body: file}) : route.abort()
  })
  await context.route(footerImage, async route => route.fulfill({
    contentType: 'image/png', body: await readFile(path.join(root, '..', 'public', 'images', 'footer-logo.png'))
  }))
  for (const [, side, sha] of dateArrows) {
    await context.route(`${cdn}/dist/images/icon-arrow-${side}-${sha}.svg`, async route => route.fulfill({
      contentType: 'image/svg+xml', body: await readFile(path.join(root, '..', 'public', 'images', `icon-arrow-${side}.svg`))
    }))
  }
  for (const [name, sha] of legacyGlyphs) {
    await context.route(`${cdn}/dist/images/${name}-${sha}.svg`, async route => route.fulfill({
      contentType: 'image/svg+xml', body: await readFile(path.join(root, '..', 'public', 'images', `${name}.svg`))
    }))
  }
  await context.route(tenant + '/**', route => {
    if (route.request().url() === sameOrigin) {
      return route.fulfill({contentType: 'text/css', body: '#late-linked-sheet{background:white;transition:background-color .17s}#late-linked-sheet:hover{background:#e8e8e8}'})
    }
    if (route.request().url() === tenant + '/courses/1/external_tools/fixture') {
      return route.fulfill({contentType: 'text/html', body: toolPage})
    }
    return route.request().resourceType() === 'document'
      ? route.fulfill({contentType: 'text/html', body: html})
      : route.abort()
  })
  await context.route(evaluations + '/launch', route =>
    route.fulfill({contentType: 'text/html', body: toolDocument}))

  const page = context.pages()[0]
  const admin = await context.newPage()
  await admin.goto('chrome://extensions/')
  const extensionId = await admin.locator('extensions-item').filter({hasText: 'UWM Canvas Dark'}).getAttribute('id')
  await admin.emulateMedia({reducedMotion: 'reduce'})
  await admin.goto(`chrome-extension://${extensionId}/popup.html`)
  const configure = settings => admin.evaluate(value => chrome.storage.local.set(value), settings)
  const masterSwitch = admin.getByRole('switch', {name: 'Apply Canvas changes'})
  const wideSwitch = admin.getByRole('switch', {name: 'Full page width'})
  const lightButton = admin.getByRole('button', {name: 'Light', exact: true})
  const darkButton = admin.getByRole('button', {name: 'Dark', exact: true})
  const systemButton = admin.getByRole('button', {name: 'System theme', exact: true})
  const popupColor = (selector, property = 'color') => admin.locator(selector).evaluate((node, property) =>
    getComputedStyle(node).getPropertyValue(property), property)
  const popupState = (selector, predicate, expected) => pauseFor(admin, ({selector, predicate, expected}) => {
    const control = document.querySelector(selector)
    const actual = predicate === 'disabled' ? control.disabled : control.getAttribute(predicate)
    return actual === expected
  }, {selector, predicate, expected})
  await popupState('#enabled', 'disabled', false)
  const {width: popupWidth, height: popupHeight} = await admin.locator('main').boundingBox()
  assert.deepEqual([popupWidth, popupHeight], [200, 222])
  assert.equal(await popupColor('#wide', 'transition-duration'), '0s')
  assert.equal(await popupColor('[data-theme="light"]', 'transition-duration'), '0s')
  assert.equal(await popupColor('[data-theme="light"] .theme-badge', 'transition-duration'), '0s')
  assert.equal(await popupColor('#enabled-label'), 'rgb(3, 237, 69)')
  assert.equal(await popupColor('#wide', 'border-top-color'), 'rgb(134, 55, 61)')
  assert.equal(await popupColor('#wide + span'), 'rgb(255, 119, 111)')
  await lightButton.press('Space')
  await popupState('[data-theme="light"]', 'aria-pressed', 'true')
  assert.equal(await popupColor('[data-theme="light"]'), 'rgb(255, 255, 255)')
  assert.equal(await popupColor('[data-theme="light"] .sun'), 'rgb(255, 191, 35)')
  assert.equal(await popupColor('[data-theme="dark"]'), 'rgb(73, 87, 98)')
  await admin.emulateMedia({colorScheme: 'light'})
  await systemButton.press('Enter')
  await popupState('[data-theme="system"]', 'aria-pressed', 'true')
  assert.equal(await lightButton.getAttribute('aria-pressed'), 'false')
  assert.equal(await popupColor('[data-theme="light"]'), 'rgb(255, 255, 255)')
  assert.equal(await popupColor('[data-theme="light"] .sun'), 'rgb(255, 191, 35)')
  assert.equal(await popupColor('[data-theme="dark"]'), 'rgb(73, 87, 98)')
  await admin.emulateMedia({colorScheme: 'dark'})
  await popupState('[data-theme="dark"]', 'data-highlighted', '')
  assert.equal(await popupColor('[data-theme="dark"]'), 'rgb(255, 255, 255)')
  assert.equal(await popupColor('[data-theme="light"]'), 'rgb(73, 87, 98)')
  assert.equal(await systemButton.getAttribute('aria-pressed'), 'true')
  assert.equal(await darkButton.getAttribute('aria-pressed'), 'false')
  assert.equal(await admin.evaluate(async () => (await chrome.storage.local.get('theme')).theme), 'system')
  await lightButton.click()
  await popupState('[data-theme="light"]', 'aria-pressed', 'true')
  assert.equal(await popupColor('[data-theme="light"]'), 'rgb(255, 255, 255)')
  assert.equal(await popupColor('[data-theme="dark"]'), 'rgb(73, 87, 98)')
  await wideSwitch.check()
  assert.equal(await popupColor('#wide + span'), 'rgb(3, 237, 69)')
  await masterSwitch.uncheck()
  await popupState('#wide', 'disabled', true)
  assert.equal(await masterSwitch.isChecked(), false)
  assert.equal(await wideSwitch.isChecked(), true)
  assert.equal(await lightButton.getAttribute('aria-pressed'), 'true')
  assert.equal(await darkButton.isDisabled(), true)
  assert.equal(await systemButton.isDisabled(), true)
  assert.equal(await popupColor('#enabled', 'border-top-color'), 'rgb(134, 55, 61)')
  assert.equal(await popupColor('#wide', 'border-top-color'), 'rgb(97, 112, 128)')
  assert.equal(await popupColor('#wide + span'), 'rgb(163, 163, 163)')
  assert.equal(await popupColor('[data-theme="light"]'), await popupColor('[data-theme="dark"]'))
  await masterSwitch.check()
  await popupState('#wide', 'disabled', false)
  assert.equal(await wideSwitch.isChecked(), true)
  assert.equal(await lightButton.getAttribute('aria-pressed'), 'true')
  assert.equal(await popupColor('#wide + span'), 'rgb(3, 237, 69)')
  await wideSwitch.uncheck()
  assert.equal(await popupColor('#wide + span'), 'rgb(255, 119, 111)')
  await admin.emulateMedia({reducedMotion: 'no-preference'})
  const switchAnimation = await wideSwitch.evaluate(control => {
    const trackColor = () => getComputedStyle(control).getPropertyValue('--track-top')
    const startColor = trackColor()
    control.click()
    const duration = getComputedStyle(control, '::before').transitionDuration
    const animations = document.getAnimations()
    for (const animation of animations) {
      animation.pause()
      animation.currentTime = 75
    }
    const midpoint = new DOMMatrix(getComputedStyle(control, '::before').transform).m41
    const midColor = trackColor()
    for (const animation of animations) animation.finish()
    return {duration, midpoint, startColor, midColor, endColor: trackColor()}
  })
  assert.equal(switchAnimation.duration, '0.15s')
  assert.ok(switchAnimation.midpoint > 0 && switchAnimation.midpoint < 24)
  assert.notEqual(switchAnimation.midColor, switchAnimation.startColor)
  assert.notEqual(switchAnimation.midColor, switchAnimation.endColor)
  await wideSwitch.uncheck()
  await admin.waitForFunction(async () => (await chrome.storage.local.get('wide')).wide === false)

  for (const [theme, fadingModes] of [
    ['dark', ['light', 'dark']],
    ['system', ['system']],
    ['light', ['light', 'dark', 'system']]
  ]) {
    const {start, midpoint, end} = await admin.evaluate(async ({theme, fadingModes}) => {
      const buttonFor = mode => document.querySelector(`[data-theme="${mode}"]`)
      const readColors = () => fadingModes.flatMap(mode => {
        const button = buttonFor(mode)
        const badge = getComputedStyle(button.querySelector('.theme-badge'))
        return [getComputedStyle(button).color, badge.color, badge.borderColor, badge.boxShadow, badge.backgroundImage]
      })
      const start = readColors()
      const button = buttonFor(theme)
      const selected = new Promise(resolve => {
        const observer = new MutationObserver(() => {
          if (button.getAttribute('aria-pressed') === 'true') {
            observer.disconnect()
            resolve()
          }
        })
        observer.observe(button, {attributeFilter: ['aria-pressed']})
      })
      button.click()
      await selected
      const animations = document.getElementById('theme').getAnimations({subtree: true})
      for (const animation of animations) {
        animation.pause()
        animation.currentTime = 75
      }
      const midpoint = readColors()
      for (const animation of animations) animation.finish()
      return {start, midpoint, end: readColors()}
    }, {theme, fadingModes})
    for (const [index, color] of midpoint.entries()) {
      assert.notEqual(color, start[index], `${theme} midpoint differs from start for color ${index}`)
      assert.notEqual(color, end[index], `${theme} midpoint differs from end for color ${index}`)
    }
  }

  const color = selector => page.locator(selector).evaluate(node => getComputedStyle(node).backgroundColor)
  const textColor = selector => page.locator(selector).evaluate(node => getComputedStyle(node).color)
  const svgPaint = selector => page.locator(selector).evaluate(node => {
    const css = getComputedStyle(node)
    return {stroke: css.stroke, fill: css.fill, width: css.strokeWidth}
  })
  const darkFlag = enabled => pauseFor(page, value =>
    document.documentElement.hasAttribute('data-uwd-theme') === value, enabled)
  const lightFlag = enabled => pauseFor(page, value =>
    document.documentElement.hasAttribute('data-uwd-light') === value, enabled)
  const nativeInsert = native => pauseFor(page, expected =>
    CSSStyleSheet.prototype.insertRule.toString().includes('[native code]') === expected, native)
  const {width} = page.viewportSize() ?? {width: 1200}

  await page.emulateMedia({colorScheme: 'dark'})
  await configure({theme: 'light'})
  await page.goto(tenant + '/courses/1/pages/test')
  await darkFlag(false)
  await lightFlag(true)
  const editDialogLayout = () => page.locator('#edit_event').evaluate(node => {
    const style = getComputedStyle(node)
    return [style.width, style.height, style.padding, style.borderRadius, style.transition]
  })
  const stockEditDialogLayout = await editDialogLayout()
  const calendarMarkerColor = 'rgb(0, 133, 89)'
  assert.equal(await color('#edit_event'), calendarMarkerColor)
  assert.equal(await color('#calendar-event-marker'), calendarMarkerColor)
  const legacyGlyphLayout = (selector, pseudo) => page.locator(selector).evaluate((element, pseudo) => {
    const css = getComputedStyle(element, pseudo)
    return [css.display, css.width, css.height, css.backgroundPosition, css.backgroundSize, css.backgroundRepeat, css.transitionDuration]
  }, pseudo)
  const crumbLayout = await legacyGlyphLayout('#legacy-crumb', '::before')
  const selectLayout = await legacyGlyphLayout('#legacy-select')
  assert.equal(crumbLayout[0], 'inline-block')
  assert.ok(await hasRenderedColor(page, '#legacy-crumb', '#777', undefined, 45), 'Legacy breadcrumb separator in stock colors')
  assert.ok(await hasRenderedColor(page, '#legacy-select', '#333', 30), 'Legacy dropdown caret in stock colors')
  const footer = page.getByRole('link', {name: 'By Instructure'})
  const footerStyle = () => footer.evaluate(node => {
    const {width, height, backgroundImage, transitionDuration, transitionTimingFunction} = getComputedStyle(node)
    return {width, height, backgroundImage, transitionDuration, transitionTimingFunction, href: node.href}
  })
  const originalFooter = await footerStyle()
  assert.equal(await footer.evaluate(node => getComputedStyle(node).filter), 'none')
  assert.ok(await hasRenderedColor(page, '.footer-logo', '#257ca1'), 'Canvas footer logo in stock colors')
  const dateArrowLayout = selector => page.locator(selector).evaluate(node => {
    const css = getComputedStyle(node)
    return [css.width, css.height, css.backgroundPosition, css.backgroundSize, css.transitionDuration, css.opacity, node.hash]
  })
  const lightArrowLayouts = []
  for (const [direction] of dateArrows) {
    const selector = `.ui-datepicker-${direction}`
    lightArrowLayouts.push(await dateArrowLayout(selector))
    assert.ok(await hasRenderedColor(page, selector, '#262626'), `${direction} date arrow in stock colors`)
  }
  await nativeInsert(true)
  assert.equal(await color('#card'), 'rgb(255, 255, 255)')
  assert.equal(await color('#today'), 'rgb(242, 244, 244)')
  const assignmentHtml = await page.locator('#assignment_show .description').innerHTML()
  assert.equal(await textColor('#assignment-brand-text strong'), 'rgb(32, 32, 32)')
  assert.equal(await color('label[for="course_select_menu"] .fixture-facade'), 'rgb(255, 255, 255)')
  assert.equal(await textColor('label[for="course_select_menu"] .fixture-formFieldLayout__label'), 'rgb(32, 32, 32)')
  const gradeGuide = await svgPaint('#grade-guide')
  const score = await svgPaint('#grade-score')
  assert.equal(gradeGuide.stroke, 'rgb(85, 101, 114)')
  assert.equal(score.fill, 'rgb(170, 187, 221)')
  assert.ok(await hasRenderedColor(page, '#module-picker', '#999', 30), 'Modules arrow in stock Light colors')
  const primaryStock = await color('#primary')
  assert.equal(primaryStock, 'rgb(39, 114, 155)')
  await page.locator('#primary').hover()
  await pauseFor(page, () => getComputedStyle(document.querySelector('#primary')).backgroundColor === 'rgb(38, 109, 148)')
  const primaryStockDelta = lightness(primaryStock) - lightness(await color('#primary'))
  async function statusButtonState(kind) {
    const selector = '#status-' + kind
    const button = page.locator(selector)
    await page.mouse.move(width - 3, 5)
    const sample = () => button.evaluate(async node => {
      getComputedStyle(node).backgroundColor
      await Promise.all(node.getAnimations().map(a => a.finished.catch(() => {})))
      const style = getComputedStyle(node)
      return {fill: style.backgroundColor, image: style.backgroundImage, ink: style.color, size: [style.width, style.height],
        transition: [style.transitionProperty, style.transitionDuration, style.transitionTimingFunction, style.transitionDelay]}
    })
    const rest = await sample()
    await button.focus()
    const focus = await sample()
    await button.blur()
    await button.hover()
    const hover = await sample()
    await page.mouse.down()
    try {
      return {rest, focus, hover, pressed: await sample()}
    } finally {
      await page.mouse.up()
    }
  }
  const stockButtonStates = new Map()
  for (const kind of statusButtons) stockButtonStates.set(kind, await statusButtonState(kind))
  async function listviewStates() {
    const row = page.locator('#listview-row')
    const read = async () => {
      const style = await row.evaluate(node => {
        const css = getComputedStyle(node)
        return {fill: css.backgroundColor, gradient: css.backgroundImage, ink: css.color,
          layout: [css.width, css.height, css.borderRadius, css.transition]}
      })
      return {...style, colors: [style.fill, ...rgbGradientStops(style.gradient)]}
    }
    await page.mouse.move(width - 3, 5)
    const rest = await read()
    await row.hover()
    const hover = await read()
    await page.mouse.down()
    let pressed
    try {
      pressed = await read()
    } finally {
      await page.mouse.up()
    }
    await page.mouse.move(width - 3, 5)
    await row.evaluate(node => node.classList.add('active'))
    const active = await read()
    await row.evaluate(node => node.classList.remove('active'))
    assert.deepEqual(active, pressed)
    return {rest, hover, pressed}
  }
  const listStock = await listviewStates()
  const originalButton = await page.locator('#today').evaluate(node => {
    const style = getComputedStyle(node)
    return [style.transitionProperty, style.transitionDuration, style.transitionTimingFunction,
      style.width, style.height, style.padding, style.borderRadius]
  })
  await page.locator('#today').hover()
  await pauseFor(page, () => getComputedStyle(document.querySelector('#today')).backgroundColor === 'rgb(228, 232, 232)')
  const lightHover = await color('#today')
  await page.mouse.move(width - 3, 5)
  await pauseFor(page, () => getComputedStyle(document.querySelector('#today')).backgroundColor === 'rgb(242, 244, 244)')
  const lightRest = await color('#today')

  await configure({theme: 'dark'})
  await darkFlag(true)
  await nativeInsert(false)
  assert.deepEqual(await editDialogLayout(), stockEditDialogLayout)
  const greenDialogFill = await color('#edit_event')
  const checkCalendarContrast = async fill => {
    for (const selector of ['#calendar-dialog-tab', '#calendar-dialog-label']) {
      const ink = await textColor(selector)
      assert.ok(wcagContrast(ink, fill) >= 4.5, JSON.stringify({selector, ink, fill}))
    }
  }
  assert.ok(lightness(greenDialogFill) < lightness(calendarMarkerColor))
  assert.equal(await color('#calendar-event-marker'), calendarMarkerColor)
  await checkCalendarContrast(greenDialogFill)
  await page.locator('#calendar-context').selectOption('pale')
  const paleDialogFill = await color('#edit_event')
  assert.notEqual(paleDialogFill, greenDialogFill)
  await checkCalendarContrast(paleDialogFill)
  await page.locator('#calendar-dialog-tab').hover()
  assert.equal(await color('#edit_event'), paleDialogFill)
  assert.deepEqual(await legacyGlyphLayout('#legacy-crumb', '::before'), crumbLayout)
  assert.deepEqual(await legacyGlyphLayout('#legacy-select'), selectLayout)
  assert.ok(await hasRenderedColor(page, '#legacy-crumb', darkColor('#777', 'ink'), undefined, 45), 'Legacy breadcrumb separator in dark colors')
  assert.ok(await hasRenderedColor(page, '#legacy-select', darkColor('#333', 'ink'), 30), 'Legacy dropdown caret in dark colors')
  await page.locator('#legacy-select').press('ArrowDown')
  assert.equal(await page.locator('#legacy-select').inputValue(), 'second')
  assert.deepEqual(await footerStyle(), originalFooter)
  assert.ok(await hasRenderedColor(page, '.footer-logo', '#298bb4'), 'Canvas footer logo on the dark page')
  for (const [index, [direction]] of dateArrows.entries()) {
    const selector = `.ui-datepicker-${direction}`
    assert.deepEqual(await dateArrowLayout(selector), lightArrowLayouts[index])
    assert.ok(await hasRenderedColor(page, selector, '#d0d1d2'), `${direction} date arrow in dark colors`)
  }
  const ready = await page.evaluate(() => ({
    body: getComputedStyle(document.body).backgroundColor,
    card: getComputedStyle(document.querySelector('#card')).backgroundColor
  }))
  assert.equal(ready.card, ready.body, JSON.stringify(ready))
  assert.equal(ready.body, 'rgb(16, 20, 26)')
  const listDark = await listviewStates()
  for (const state of ['rest', 'hover', 'pressed']) {
    assert.deepEqual(listDark[state].layout, listStock[state].layout)
    assert.equal(listStock[state].colors.length, 3)
    assert.equal(listDark[state].colors.length, 3)
    for (const [index, fill] of listDark[state].colors.entries()) {
      const delta = lightness(listStock.rest.colors[index]) - lightness(listStock[state].colors[index])
      const mirrored = lightness(fill) - lightness(listDark.rest.colors[index])
      assert.ok(Math.abs(delta - mirrored) < .007, JSON.stringify({state, index, delta, mirrored}))
      assert.ok(wcagContrast(fill, listDark[state].ink) >= 4.5, JSON.stringify({state, index, fill}))
    }
  }
  for (const kind of statusButtons) {
    const stock = stockButtonStates.get(kind)
    const dark = await statusButtonState(kind)
    for (const state of ['focus', 'hover', 'pressed']) {
      const delta = lightness(stock.rest.fill) - lightness(stock[state].fill)
      const mirrored = lightness(dark[state].fill) - lightness(dark.rest.fill)
      assert.ok(Math.abs(delta - mirrored) < .007, JSON.stringify({kind, state, delta, mirrored, stock, dark}))
      if (kind === 'published' ? state === 'focus' : state === 'hover') assert.ok(delta > .02)
      assert.ok(wcagContrast(dark[state].ink, dark[state].fill) >= 4.5, JSON.stringify({kind, state, dark}))
      assert.deepEqual(dark[state].size, stock[state].size)
      assert.deepEqual(dark[state].transition, stock[state].transition)
    }
    if (kind === 'unpublished') {
      const stockStops = rgbGradientStops(stock.rest.image)
      const darkStops = rgbGradientStops(dark.rest.image)
      assert.equal(stockStops.length, 2)
      assert.equal(darkStops.length, 2)
      assert.equal(stock.hover.image, 'none')
      assert.equal(dark.hover.image, 'none')
      for (const [index, stop] of stockStops.entries()) {
        const delta = lightness(stop) - lightness(stock.hover.fill)
        const mirrored = lightness(dark.hover.fill) - lightness(darkStops[index])
        assert.ok(Math.abs(delta - mirrored) < .007, JSON.stringify({kind, index, delta, mirrored}))
        assert.ok(wcagContrast(dark.rest.ink, darkStops[index]) >= 4.5)
      }
    }
  }
  assert.equal(await color('#unknown'), 'rgb(255, 255, 255)')
  assert.equal(await color('#responsive-header'), ready.body)
  assert.equal(await textColor('#assignment-brand-text strong'), 'rgb(242, 244, 245)')
  assert.equal(await textColor('#assignment-custom-text'), 'rgb(235, 107, 160)')
  assert.equal(await page.locator('#assignment_show .description').innerHTML(), assignmentHtml)
  for (const id of ['course_select_menu', 'assignment_sort_order_select_menu']) {
    const label = `label[for="${id}"]`
    const input = page.locator('#' + id)
    assert.equal(await color(label + ' .fixture-facade'), ready.body)
    const labelText = page.locator(label + ' > .fixture-formFieldLayout__label')
    assert.equal(await labelText.evaluate(node => getComputedStyle(node).colorScheme), 'dark')
    assert.ok(lightness(await labelText.evaluate(node => getComputedStyle(node).color)) > .79)
    assert.ok(lightness(await textColor('#' + id)) > .79)
    assert.equal(await input.evaluate(node => getComputedStyle(node).colorScheme), 'dark')
    await labelText.click()
    assert.equal(await input.getAttribute('aria-expanded'), 'true')
    assert.equal(await page.locator('#' + id + '_options').isVisible(), true)
    await input.press('Escape')
    assert.equal(await page.locator('#' + id + '_options').isVisible(), false)
    await input.press('ArrowDown')
    assert.equal(await input.getAttribute('aria-expanded'), 'true')
    await input.press('Escape')
  }
  assert.equal((await svgPaint('#grade-guide')).stroke, 'rgb(121, 131, 140)')
  const darkScore = await svgPaint('#grade-score')
  assert.deepEqual(darkScore, {stroke: 'rgb(171, 200, 254)', fill: 'rgb(62, 72, 90)', width: score.width})
  assert.ok(await hasRenderedColor(page, '#module-picker', darkColor('#999', 'ink'), 30), 'Modules arrow in dark colors')
  await pauseFor(page, () => !['rgb(242, 244, 244)', 'rgb(228, 232, 232)'].includes(getComputedStyle(document.querySelector('#today')).backgroundColor))
  await page.locator('#today').evaluate(node => Promise.all(node.getAnimations().map(a => a.finished.catch(() => {}))))
  const darkRest = await color('#today')
  await page.locator('#today').hover()
  await page.locator('#today').evaluate(node => Promise.all(node.getAnimations().map(a => a.finished.catch(() => {}))))
  const darkHover = await color('#today')
  const lightDelta = lightness(lightRest) - lightness(lightHover)
  const darkDelta = lightness(darkHover) - lightness(darkRest)
  assert.ok(darkDelta > 0 && Math.abs(lightDelta - darkDelta) < .007, JSON.stringify({lightRest, lightHover, darkRest, darkHover, lightDelta, darkDelta}))
  const primaryDark = await color('#primary')
  await page.locator('#primary').hover()
  await page.locator('#primary').evaluate(node => Promise.all(node.getAnimations().map(a => a.finished.catch(() => {}))))
  const primaryDarkDelta = lightness(await color('#primary')) - lightness(primaryDark)
  assert.ok(primaryDarkDelta > 0 && Math.abs(primaryStockDelta - primaryDarkDelta) < .007,
    JSON.stringify({primaryStockDelta, primaryDarkDelta}))
  await page.locator('#today').hover()
  assert.deepEqual(await page.locator('#today').evaluate(node => {
    const style = getComputedStyle(node)
    return [style.transitionProperty, style.transitionDuration, style.transitionTimingFunction,
      style.width, style.height, style.padding, style.borderRadius]
  }), originalButton)

  await page.evaluate(() => {
    const style = document.createElement('style')
    style.setAttribute('data-emotion', 'fixture')
    document.head.append(style)
    style.sheet.insertRule('#late-widget { background-color: white; color: var(--ic-brand-font-color-dark); transition: background-color .35s ease; }')
    style.sheet.insertRule('#late-widget:hover { background-color: #e8e8e8; }')
    style.sheet.insertRule('.css-calendar-formFieldLayout { all: initial; display: block; }')
    style.sheet.insertRule('.css-calendar-formFieldLayout__label { all: initial; color: #202020; }')
    style.sheet.insertRule('.css-calendar-textInput__facade { background: white; }')
    style.sheet.insertRule('.css-calendar-textInput__facade:focus-within { outline: 2px solid #27729b; }')
    document.querySelector('#calendar-editor').innerHTML = `<div class="canvas-rce__skins--root">
      <style>
        .canvas-rce__skins--root { background-color: white; }
        .canvas-rce__skins--root button { background-color: white; color: #202020; transition: background-color .21s ease-in; }
        .canvas-rce__skins--root button:hover { background-color: #e7e7e7; }
      </style>
      <button aria-expanded="false">Format</button>
      <div contenteditable="true" role="textbox" aria-label="Description"></div>
    </div>`
    const format = document.querySelector('#calendar-editor button')
    format.addEventListener('click', () => format.setAttribute('aria-expanded', 'true'))
    format.addEventListener('keydown', event => {
      if (event.key === 'Escape') format.setAttribute('aria-expanded', 'false')
    })
  })
  await pauseFor(page, expected => getComputedStyle(document.querySelector('#late-widget')).backgroundColor === expected, ready.body)
  assert.ok(lightness(await page.locator('#late-widget').evaluate(node => getComputedStyle(node).color)) > .79)
  await page.locator('#late-widget').hover()
  await page.locator('#late-widget').evaluate(node => Promise.all(node.getAnimations().map(a => a.finished.catch(() => {}))))
  assert.ok(lightness(await color('#late-widget')) > lightness(ready.body))
  const calendarInput = page.locator('#calendar-input')
  assert.equal(await color('.css-calendar-textInput__facade'), ready.body)
  assert.ok(lightness(await textColor('.css-calendar-formFieldLayout__label')) > .79)
  await calendarInput.fill('Personal')
  assert.equal(await calendarInput.inputValue(), 'Personal')
  assert.equal(await page.locator('.css-calendar-textInput__facade').evaluate(node => getComputedStyle(node).outlineWidth), '2px')
  await pauseFor(page, expected => getComputedStyle(document.querySelector('.canvas-rce__skins--root')).backgroundColor === expected, ready.body)
  const format = page.locator('#calendar-editor button')
  await format.hover()
  await format.evaluate(node => Promise.all(node.getAnimations().map(a => a.finished.catch(() => {}))))
  assert.ok(lightness(await color('#calendar-editor button')) > lightness(ready.body))
  assert.equal(await format.evaluate(node => getComputedStyle(node).transitionDuration), '0.21s')
  await format.press('Enter')
  assert.equal(await format.getAttribute('aria-expanded'), 'true')
  await format.press('Escape')
  assert.equal(await format.getAttribute('aria-expanded'), 'false')
  const description = page.getByRole('textbox', {name: 'Description'})
  await description.fill('Event description')
  assert.equal(await description.textContent(), 'Event description')
  await page.addStyleTag({url: sameOrigin})
  await pauseFor(page, expected => getComputedStyle(document.querySelector('#late-linked-sheet')).backgroundColor === expected, ready.body)
  await page.locator('#late-linked-sheet').hover()
  await page.locator('#late-linked-sheet').evaluate(node => Promise.all(node.getAnimations().map(a => a.finished.catch(() => {}))))
  assert.ok(lightness(await color('#late-linked-sheet')) > lightness(ready.body))
  assert.equal(await page.locator('#late-linked-sheet').evaluate(node => getComputedStyle(node).transitionDuration), '0.17s')
  assert.equal(await color('#checkbox-label'), ready.body)
  await page.locator('#check').check()
  assert.equal(await page.locator('#check').isChecked(), true)
  assert.ok(lightness(await color('#checkbox-label')) > lightness(ready.body))
  assert.equal(await color('#inbox-row'), 'rgb(32, 41, 49)')
  assert.match(await page.locator('#inbox-row').evaluate(node => getComputedStyle(node).boxShadow), /rgb\(255, 189, 0\) -4px 0px 0px 0px inset/)
  const selected = await color('#tab')
  await page.locator('#tab').hover()
  await page.locator('#tab').evaluate(node => Promise.all(node.getAnimations().map(a => a.finished.catch(() => {}))))
  assert.ok(lightness(await color('#tab')) > lightness(selected))
  assert.equal(await page.locator('#tab').getAttribute('aria-selected'), 'true')
  assert.equal(await page.locator('#tab').evaluate(node => getComputedStyle(node).transitionDelay), '0.02s')
  await page.locator('#today').press('Tab')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'check')
  assert.equal(await page.locator('#disabled').isEnabled(), false)
  await page.locator('#menu-button').press('Enter')
  assert.equal(await page.locator('#menu').isVisible(), true)
  assert.equal(await color('#menu'), ready.body)
  await page.locator('#menu-button').press('Enter')
  assert.equal(await page.locator('#menu').isVisible(), false)

  await configure({theme: 'system'})
  await page.emulateMedia({colorScheme: 'light'})
  await darkFlag(false)
  await lightFlag(true)
  await nativeInsert(true)
  assert.equal(await color('#card'), 'rgb(255, 255, 255)')
  assert.ok(await hasRenderedColor(page, '#module-picker', '#999', 30))
  await page.evaluate(() => {
    const stylesheet = document.querySelector('#system-widget-style').sheet
    stylesheet.deleteRule(0)
    stylesheet.insertRule('#system-widget { background-color: white; color: #222; }', 0)
  })
  assert.equal(await color('#system-widget'), 'rgb(255, 255, 255)')
  assert.equal(await textColor('#system-widget'), 'rgb(34, 34, 34)')
  await page.emulateMedia({colorScheme: 'dark'})
  await darkFlag(true)
  await lightFlag(false)
  await nativeInsert(false)
  assert.equal(await color('#system-widget'), ready.body)
  assert.ok(lightness(await textColor('#system-widget')) > .79)
  assert.equal(await page.locator('#check').isChecked(), true)
  assert.equal(await description.textContent(), 'Event description')
  await configure({theme: 'dark'})
  await page.emulateMedia({colorScheme: 'light'})
  await darkFlag(true)
  assert.equal(await color('#card'), ready.body)

  await page.emulateMedia({forcedColors: 'active'})
  await darkFlag(false)
  await lightFlag(false)
  await nativeInsert(true)
  await page.emulateMedia({forcedColors: 'none'})
  await darkFlag(true)
  await configure({wide: true})
  await pauseFor(page, () => getComputedStyle(document.querySelector('.ic-Layout-wrapper')).maxWidth === 'none')

  const tool = await context.newPage()
  const launch = tool.waitForRequest(request => request.url() === evaluations + '/launch' && request.method() === 'POST')
  await tool.goto(tenant + '/courses/1/external_tools/fixture')
  await launch
  const toolFrame = tool.locator('iframe[title="Course Evaluations"]')
  const toolFilter = () => toolFrame.evaluate(node => getComputedStyle(node).filter)
  await pauseFor(tool, () => getComputedStyle(document.querySelector('iframe[title="Course Evaluations"]')).filter !== 'none')
  assert.equal(await tool.locator('iframe[title="Other tool"]').evaluate(node => getComputedStyle(node).filter), 'none')
  const form = tool.frameLocator('iframe[title="Course Evaluations"]')
  const comment = form.getByRole('textbox', {name: 'Comment'})
  await comment.fill('Fixture response')
  assert.equal(await comment.inputValue(), 'Fixture response')
  await comment.press('Tab')
  await form.getByRole('button', {name: 'Save'}).press('Enter')
  assert.equal(await form.getByRole('button', {name: 'Saved'}).count(), 1)
  const screenshot = (await toolFrame.screenshot()).toString('base64')
  const framePixel = await tool.evaluate(async value => {
    const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + value)).blob())
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const paint = canvas.getContext('2d')
    paint.drawImage(bitmap, 0, 0)
    return [...paint.getImageData(5, bitmap.height - 5, 1, 1).data].slice(0, 3)
  }, screenshot)
  assert.ok(framePixel.every(channel => channel < 32), String(framePixel))
  await configure({theme: 'light'})
  await pauseFor(tool, () => !document.documentElement.hasAttribute('data-uwd-theme'))
  assert.equal(await toolFilter(), 'none')
  await tool.close()
  await configure({theme: 'dark'})
  await darkFlag(true)

  const otherCanvas = await context.newPage()
  await otherCanvas.emulateMedia({colorScheme: 'dark'})
  await otherCanvas.goto(tenant + '/courses/1/pages/other-tab')
  const otherDark = value => pauseFor(otherCanvas, expected =>
    document.documentElement.hasAttribute('data-uwd-theme') === expected, value)
  await otherDark(true)
  await otherCanvas.locator('#check').check()
  const runtimeSvg = encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#333"/></svg>')
  await otherCanvas.evaluate(svg => {
    const widget = document.createElement('span')
    widget.id = 'runtime-glyph'
    document.body.append(widget)
    const style = document.createElement('style')
    style.textContent = `#runtime-glyph { display: block; width:16px; height:16px; background-image:url("data:image/svg+xml,${svg}"); }`
    document.head.append(style)
  }, runtimeSvg)
  const darkGlyph = darkColor('#333', 'ink')
  assert.ok(await hasRenderedColor(otherCanvas, '#legacy-select', darkGlyph, 30))
  assert.ok(await hasRenderedColor(otherCanvas, '#runtime-glyph', darkGlyph))

  await page.bringToFront()
  const reload = page.waitForEvent('framenavigated', {predicate: frame => frame === page.mainFrame()})
  await admin.evaluate(() => document.querySelector('#enabled').click())
  await reload
  await darkFlag(false)
  await lightFlag(false)
  await nativeInsert(true)
  assert.deepEqual(await admin.evaluate(() => chrome.declarativeNetRequest.getEnabledRulesets()), [])
  assert.equal(await color('body'), 'rgb(255, 255, 255)')
  assert.equal(await color('#card'), 'rgb(255, 255, 255)')
  assert.equal(await color('#edit_event'), calendarMarkerColor)
  await otherDark(false)
  assert.ok(await hasRenderedColor(otherCanvas, '#legacy-select', '#333', 30))
  assert.ok(await hasRenderedColor(otherCanvas, '#runtime-glyph', '#333'))
  assert.equal(await otherCanvas.locator('#check').isChecked(), true)
  await otherCanvas.close()
  assert.ok(await hasRenderedColor(page, '#legacy-crumb', '#777', undefined, 45), 'Legacy breadcrumb separator with extension disabled')
  assert.ok(await hasRenderedColor(page, '#legacy-select', '#333', 30), 'Legacy dropdown caret with extension disabled')
  for (const [direction] of dateArrows) {
    assert.ok(await hasRenderedColor(page, `.ui-datepicker-${direction}`, '#262626'), `${direction} date arrow with extension disabled`)
  }
  const syntaxCases = await checkStylesheetSyntax(page)
  console.log(JSON.stringify({lightRest, lightHover, darkRest, darkHover, lightDelta, darkDelta, primaryStockDelta, primaryDarkDelta, transition: originalButton.slice(0, 3), syntaxCases, ...ready}))
} finally {
  await context.close()
}
