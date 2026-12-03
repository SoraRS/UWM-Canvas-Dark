import {strict as assert} from 'node:assert'
import {converter, wcagContrast} from 'culori'
import {createRequire} from 'node:module'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const require = createRequire(import.meta.url)
const {chromium} = require(process.env.PW_PATH ?? 'playwright')
const extension = path.join(path.dirname(fileURLToPath(import.meta.url)), 'build', 'extension')
const canvasURL = 'https://uwmil.instructure.com/courses/1/pages/reader-fixture'
const readerURL = 'https://lightcodepedia.org/run.html?fixture=1'
const gridStyles = 'https://cdn.jsdelivr.net/npm/ag-grid-community@31/styles/ag-theme-alpine.css'
const site = `<!doctype html><link rel="stylesheet" href="${gridStyles}"><style>
  :root { --lc-bg: #fff; --lc-ink: #111; }
  body { background-color: var(--lc-bg, #fff); color: var(--lc-ink, #111); }
  #hover { background: var(--missing, #fff); transition: background-color .32s ease-out .04s; }
  #hover:hover { background: var(--other, #eef7ff); }
  .lc-agent-auth button[type="submit"] { background: #0066cc; color: white; }
  .lc-agent-auth button[type="submit"]:hover { background: #0052a3; }
  .lc-avatar-trigger { display: inline-flex; background: #0066cc; color: #fff; }
  .lc-avatar-trigger a, .lc-avatar-trigger a:visited { color: #fff !important; }
  .lc-avatar-trigger:hover { background: #0052a3; }
  .lc-avatar-trigger.playing { background: #64748b; }
  .lc-form-grid .ag-cell.lc-form-label-cell { background: #fafbfc; }
  @keyframes pulse {
    from {background-color: #fff; opacity: .7; transform: scale(1)}
    to {background-color: #e8edf1; opacity: 1; transform: scale(1.03)}
  }
  .run { animation: pulse 1.2s ease-in .15s both; }
</style>
<button id="hover">Hover</button><div id="pulse">Animation</div>
<div class="lc-agent-auth"><button type="submit">Save</button></div>
<p class="lc-avatar-trigger"><a href="#guide">Ask Doc for a tour!</a></p>
<div id="inline" style="background: var(--missing, #fff) !important; width: 140px">Inline</div>
<div contenteditable="true"><span id="editing" style="color: #111">Editable</span></div>
<div class="lc-form-grid ag-theme-alpine">
  <div class="ag-root-wrapper">
    <div class="ag-header">Header</div>
    <div class="ag-row"><select class="lc-form-select" aria-label="Scenario"><option>Draft</option><option>Ready</option></select></div>
    <div class="ag-row ag-row-odd"><span class="ag-cell lc-form-label-cell">Locked field</span><select class="lc-form-select" aria-label="Locked field" disabled><option>Draft</option></select></div>
  </div>
</div><button id="after-form">After form</button>`
const context = await chromium.launchPersistentContext('', {
  executablePath: process.env.CHROMIUM_BIN, headless: true, ignoreDefaultArgs: ['--disable-extensions'],
  args: ['--load-extension=' + extension, '--disable-extensions-except=' + extension]
})
try {
  await context.route(canvasURL, route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><p id="parent-inline" style="color: rgb(32, 32, 32)">Canvas</p><iframe src="${readerURL}"></iframe>`
  }))
  await context.route(readerURL, route => route.fulfill({contentType: 'text/html', body: site}))
  await context.route(gridStyles, route => route.fulfill({
    contentType: 'text/css',
    body: `.ag-theme-alpine {
      --ag-background-color: #fff;
      --ag-foreground-color: #181d1f;
      --ag-odd-row-background-color: #fcfcfc;
      --ag-header-background-color: #f8f8f8;
    }
    .ag-root-wrapper, .ag-row { background: var(--ag-background-color); color: var(--ag-foreground-color); }
    .ag-header { background: var(--ag-header-background-color); }
    .ag-row-odd { background: var(--ag-odd-row-background-color); }`
  }))
  const canvas = context.pages()[0]
  const admin = await context.newPage()
  await admin.goto('chrome://extensions/')
  const id = await admin.locator('extensions-item').filter({hasText: 'UWM Canvas Dark'}).getAttribute('id')
  await admin.goto(`chrome-extension://${id}/popup.html`)
  const configure = changes => admin.evaluate(changes => chrome.storage.local.set(changes), changes)

  await canvas.bringToFront()
  const readerLoaded = canvas.waitForEvent('framenavigated', {
    predicate: frame => frame.url() === readerURL, timeout: 5000
  })
  await canvas.goto(canvasURL)
  const reader = await readerLoaded
  const waitColor = async (frame, selector, property, color) => {
    try {
      await frame.waitForFunction(({selector, property, color}) =>
        getComputedStyle(document.querySelector(selector))[property] === color,
      {selector, property, color}, {timeout: 5000})
    } catch (error) {
      const actual = await frame.locator(selector).evaluate((el, property) => getComputedStyle(el)[property], property)
      throw new Error(`${selector} ${property}: expected ${color}, received ${actual}`, {cause: error})
    }
  }
  const dark = 'rgb(16, 20, 26)'
  const white = 'rgb(255, 255, 255)'
  const darkHover = 'rgb(20, 27, 35)'
  const lightHover = 'rgb(238, 247, 255)'
  await waitColor(reader, 'body', 'backgroundColor', dark)
  await waitColor(reader, '#inline', 'backgroundColor', dark)
  await waitColor(reader, '.ag-root-wrapper', 'backgroundColor', dark)
  await waitColor(reader, '.ag-row', 'color', 'rgb(242, 244, 245)')
  await waitColor(reader, '.ag-row-odd', 'backgroundColor', 'rgb(18, 22, 28)')
  await waitColor(reader, '.lc-form-label-cell', 'backgroundColor', 'rgb(18, 23, 29)')
  await waitColor(reader, '.ag-header', 'backgroundColor', 'rgb(31, 38, 48)')
  const field = reader.getByRole('combobox', {name: 'Scenario'})
  const fieldSelector = 'select[aria-label="Scenario"]'
  const controlShape = () => field.evaluate(el => {
    const css = getComputedStyle(el)
    return [css.appearance, css.width, css.height, css.borderTopWidth, css.borderRadius]
  })
  const darkShape = await controlShape()
  assert.equal(darkShape[0], 'auto')
  await waitColor(reader, fieldSelector, 'backgroundColor', dark)
  await waitColor(reader, fieldSelector, 'borderTopColor', 'rgb(94, 107, 121)')
  await waitColor(reader, fieldSelector, 'color', 'rgb(242, 244, 245)')
  await waitColor(reader, 'select:disabled', 'color', 'rgb(174, 184, 196)')
  await field.hover()
  await waitColor(reader, fieldSelector, 'borderTopColor', 'rgb(174, 184, 196)')
  await reader.locator('#after-form').press('Shift+Tab')
  assert.ok(await field.evaluate(el => el.matches(':focus-visible')))
  await waitColor(reader, fieldSelector, 'borderTopColor', 'rgb(154, 197, 255)')
  await field.press('ArrowDown')
  assert.equal(await field.inputValue(), 'Ready')
  const save = reader.getByRole('button', {name: 'Save'})
  const saveSelector = '.lc-agent-auth button'
  await waitColor(reader, saveSelector, 'backgroundColor', 'rgb(51, 83, 126)')
  await save.hover()
  await waitColor(reader, saveSelector, 'backgroundColor', 'rgb(118, 166, 237)')
  await waitColor(reader, saveSelector, 'color', dark)
  const tour = reader.getByRole('link', {name: 'Ask Doc for a tour!'})
  const tourSelector = '.lc-avatar-trigger'
  await waitColor(reader, tourSelector, 'backgroundColor', 'rgb(51, 83, 126)')
  await tour.hover()
  await waitColor(reader, tourSelector, 'backgroundColor', 'rgb(118, 166, 237)')
  await waitColor(reader, tourSelector + ' a', 'color', dark)
  const trigger = reader.locator(tourSelector)
  const playingColor = await trigger.evaluate(el => {
    el.classList.add('playing')
    return getComputedStyle(el).backgroundColor
  })
  assert.notEqual(playingColor, 'rgb(118, 166, 237)')
  await waitColor(reader, tourSelector + ' a', 'color', 'rgb(242, 242, 242)')
  await reader.locator('#inline').hover()
  await waitColor(reader, tourSelector, 'backgroundColor', playingColor)
  await trigger.evaluate(el => el.classList.remove('playing'))
  assert.equal(await reader.locator('#editing').evaluate(el => el.style.color), 'rgb(17, 17, 17)')
  assert.match(await canvas.locator('#parent-inline').evaluate(el => el.style.color), /^light-dark\(/)

  const button = reader.locator('#hover')
  const transitionStyle = () => button.evaluate(el => {
    const style = getComputedStyle(el)
    return [style.transitionProperty, style.transitionDuration, style.transitionDelay, style.transitionTimingFunction]
  })
  const hoverTransition = () => button.evaluate(async el => {
    const transition = el.getAnimations().find(animation => animation.transitionProperty === 'background-color')
    transition.pause()
    await transition.ready
    const {duration, delay} = transition.effect.getTiming()
    transition.currentTime = delay
    const start = getComputedStyle(el).backgroundColor
    transition.currentTime = delay + duration / 2
    const middle = getComputedStyle(el).backgroundColor
    transition.finish()
    return {duration, delay, start, middle, end: getComputedStyle(el).backgroundColor}
  })
  assert.deepEqual(await transitionStyle(), ['background-color', '0.32s', '0.04s', 'ease-out'])
  await waitColor(reader, '#hover', 'backgroundColor', dark)
  await button.hover()
  const darkTransition = await hoverTransition()
  assert.deepEqual([darkTransition.duration, darkTransition.delay, darkTransition.start, darkTransition.end],
    [320, 40, dark, darkHover])
  assert.notEqual(darkTransition.middle, darkTransition.start)
  assert.notEqual(darkTransition.middle, darkTransition.end)
  await waitColor(reader, '#hover', 'backgroundColor', darkHover)
  await reader.locator('#inline').hover()
  await waitColor(reader, '#hover', 'backgroundColor', dark)

  const auto = '#automatic-state'
  await reader.evaluate(() => {
    const style = document.createElement('style')
    style.id = 'runtime-state-pair'
    document.head.append(style)
    const control = document.createElement('button')
    control.id = 'automatic-state'
    control.textContent = 'New control'
    document.body.prepend(control)
    style.sheet.insertRule('#automatic-state {background-color:#0066cc;color:white;transition:background-color .2s ease 30ms}')
  })
  const autoControl = reader.locator(auto)
  const fill = () => autoControl.evaluate(el => getComputedStyle(el).backgroundColor)
  const stockBlue = 'rgb(0, 102, 204)'
  const stockHover = 'rgb(0, 82, 163)'
  const themeBlue = 'rgb(51, 83, 126)'
  const themeHover = 'rgb(76, 105, 143)'
  await waitColor(reader, auto, 'backgroundColor', themeBlue)
  await reader.evaluate(() => {
    const {sheet} = document.querySelector('#runtime-state-pair')
    for (const rule of [
      '#automatic-state:hover:not(:disabled) {background-color:#0052a3}',
      '#automatic-state:focus-visible {background-color:#0052a3}',
      '#automatic-state[aria-pressed="true"] {background-color:#003d7a}'
    ]) sheet.insertRule(rule, sheet.cssRules.length)
  })
  await autoControl.hover()
  await waitColor(reader, auto, 'backgroundColor', themeHover)
  const {ink, timing} = await autoControl.evaluate(el => {
    const css = getComputedStyle(el)
    return {ink: css.color, timing: [css.transitionDuration, css.transitionDelay, css.transitionTimingFunction]}
  })
  assert.deepEqual(timing, ['0.2s', '0.03s', 'ease'])
  assert.ok(wcagContrast(ink, await fill()) >= 4.5)
  const oklab = converter('oklab')
  assert.ok(oklab(themeHover).l - oklab(themeBlue).l >= .06)
  await reader.locator('#inline').hover()
  await autoControl.press('Tab')
  await canvas.keyboard.press('Shift+Tab')
  assert.equal(await autoControl.evaluate(el => el.matches(':focus-visible')), true)
  await waitColor(reader, auto, 'backgroundColor', themeHover)
  await autoControl.evaluate(el => el.blur())
  await autoControl.evaluate(el => el.setAttribute('aria-pressed', 'true'))
  await waitColor(reader, auto, 'backgroundColor', 'rgb(85, 110, 142)')
  await autoControl.evaluate(el => el.removeAttribute('aria-pressed'))

  const motion = () => reader.locator('#pulse').evaluate(async el => {
    el.classList.add('run')
    const [animation] = el.getAnimations()
    animation.pause()
    await animation.ready
    const {duration, delay} = animation.effect.getTiming()
    const computed = getComputedStyle(el)
    animation.currentTime = delay
    const start = computed.backgroundColor
    animation.currentTime = delay + duration / 2
    const middle = computed.backgroundColor
    animation.currentTime = delay + duration
    const end = computed.backgroundColor
    const result = {duration, delay, easing: computed.animationTimingFunction, start, middle, end,
      opacity: computed.opacity, transform: computed.transform}
    el.classList.remove('run')
    return result
  })
  const darkMotion = await motion()
  assert.equal(darkMotion.start, dark)
  assert.notEqual(darkMotion.middle, darkMotion.start)
  assert.notEqual(darkMotion.middle, darkMotion.end)

  const inline = reader.locator('#inline')
  await inline.evaluate(el => {
    el.style.setProperty('background', 'var(--missing, #eef7ff)', 'important')
    el.style.width = '160px'
  })
  await waitColor(reader, '#inline', 'backgroundColor', darkHover)
  await reader.evaluate(() => document.documentElement.setAttribute('data-theme', 'contrast'))
  await waitColor(reader, 'body', 'backgroundColor', white)
  await waitColor(reader, '#inline', 'backgroundColor', lightHover)
  await reader.evaluate(() => document.documentElement.removeAttribute('data-theme'))
  await waitColor(reader, 'body', 'backgroundColor', dark)
  await configure({theme: 'light'})
  await waitColor(reader, 'body', 'backgroundColor', white)
  await waitColor(reader, '#inline', 'backgroundColor', lightHover)
  await waitColor(reader, '.ag-root-wrapper', 'backgroundColor', white)
  await waitColor(reader, '.ag-row-odd', 'backgroundColor', 'rgb(252, 252, 252)')
  await waitColor(reader, '.lc-form-label-cell', 'backgroundColor', 'rgb(250, 251, 252)')
  await waitColor(reader, fieldSelector, 'backgroundColor', white)
  assert.deepEqual(await controlShape(), darkShape)
  assert.equal(await field.inputValue(), 'Ready')
  await waitColor(reader, auto, 'backgroundColor', stockBlue)
  await autoControl.hover()
  await waitColor(reader, auto, 'backgroundColor', stockHover)
  await save.hover()
  await waitColor(reader, saveSelector, 'backgroundColor', 'rgb(0, 82, 163)')
  await waitColor(reader, saveSelector, 'color', white)
  await tour.hover()
  await waitColor(reader, tourSelector, 'backgroundColor', 'rgb(0, 82, 163)')
  await waitColor(reader, tourSelector + ' a', 'color', white)
  assert.deepEqual(await inline.evaluate(el => [el.style.width, el.style.getPropertyPriority('background')]), ['160px', 'important'])
  await waitColor(canvas, '#parent-inline', 'color', 'rgb(32, 32, 32)')
  await waitColor(reader, '#hover', 'backgroundColor', white)
  await button.hover()
  const lightTransition = await hoverTransition()
  assert.deepEqual([lightTransition.duration, lightTransition.delay, lightTransition.start, lightTransition.end],
    [320, 40, white, lightHover])
  await waitColor(reader, '#hover', 'backgroundColor', lightHover)
  assert.deepEqual(await transitionStyle(), ['background-color', '0.32s', '0.04s', 'ease-out'])
  const lightMotion = await motion()
  assert.equal(lightMotion.start, white)
  assert.deepEqual(
    [darkMotion.duration, darkMotion.delay, darkMotion.easing, darkMotion.opacity, darkMotion.transform],
    [lightMotion.duration, lightMotion.delay, lightMotion.easing, lightMotion.opacity, lightMotion.transform]
  )
  assert.deepEqual([darkMotion.duration, darkMotion.delay, darkMotion.easing], [1200, 150, 'ease-in'])
  assert.notEqual(darkMotion.end, lightMotion.end)

  await configure({theme: 'dark'})
  await waitColor(reader, 'body', 'backgroundColor', dark)
  const standalone = await context.newPage()
  await standalone.goto(readerURL)
  assert.equal(await standalone.locator('html').getAttribute('data-uwd-lightcodepedia'), null)
  await waitColor(standalone, 'body', 'backgroundColor', white)
  console.log('Passed reader scope, theme switching, native contrast, embedded grids and form dropdowns, automatic state colors, inline updates, and animation timing.')
} finally {
  await context.close()
}
