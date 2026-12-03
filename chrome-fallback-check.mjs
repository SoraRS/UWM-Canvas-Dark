import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const require = createRequire(import.meta.url)
const {chromium} = require(process.env.PW_PATH ?? 'playwright')
const root = path.dirname(fileURLToPath(import.meta.url))
const extension = path.join(root, 'build', 'extension')
const {stylesheets} = JSON.parse(await readFile(path.join(root, 'build', 'coverage.json')))
const common = stylesheets.find(({url}) => /\/new_styles_normal_contrast\/bundles\/common-/.test(url))
const stock = await readFile(path.join(tmpdir(), 'uwm-indexed-css', createHash('sha256').update(common.url).digest('hex') + '.css'))
const cdn = 'https://du11hjcvx0uqb.cloudfront.net'
const indexed = new URL(new URL(common.url).pathname, cdn).href
const fresh = indexed.replace(/-[\da-f]{10}\.css$/, '-0000000000.css')
const withoutCORS = indexed.replace(/-[\da-f]{10}\.css$/, '-0000000001.css')
const modules = 'https://uwmil.instructure.com/courses/1/modules'
const html = href => `<!doctype html><html lang="en">
  <link rel="stylesheet" href="${href}" id="common">
  <div class="context_module item-group-condensed">
    <details open>
      <summary class="ig-header">Module heading</summary>
      <ul class="ig-list"><li><div class="ig-row" tabindex="0">Module item</div></li></ul>
    </details>
  </div>
</html>`

const context = await chromium.launchPersistentContext('', {
  executablePath: process.env.CHROMIUM_BIN,
  headless: true,
  ignoreDefaultArgs: ['--disable-extensions'],
  args: ['--load-extension=' + extension, '--disable-extensions-except=' + extension]
})
try {
  for (const url of [indexed, fresh, withoutCORS]) {
    await context.route(url, route => route.fulfill({
      contentType: 'text/css',
      headers: {'access-control-allow-origin': url === withoutCORS ? 'https://example.invalid' : '*'},
      body: stock
    }))
  }
  await context.route(modules + '*', route => {
    const source = new URL(route.request().url()).searchParams.get('source')
    return route.fulfill({
      contentType: 'text/html',
      headers: {'content-security-policy': `default-src 'none'; style-src ${cdn} chrome-extension:`},
      body: html(source === 'indexed' ? indexed : source === 'no-cors' ? withoutCORS : fresh)
    })
  })

  const page = context.pages()[0]
  const admin = await context.newPage()
  await admin.goto('chrome://extensions/')
  const id = await admin.locator('extensions-item').filter({hasText: 'UWM Canvas Dark'}).getAttribute('id')
  await admin.goto(`chrome-extension://${id}/popup.html`)
  const configure = settings => admin.evaluate(settings => chrome.storage.local.set(settings), settings)
  const row = page.locator('.ig-row')
  const header = page.locator('.ig-header')
  const parts = ['.ig-header', '.ig-row']
  const colors = () => page.evaluate(parts => parts.map(selector => getComputedStyle(document.querySelector(selector)).backgroundColor), parts)
  const waitForColors = expected => page.waitForFunction(({parts, expected}) =>
    parts.every((selector, index) => getComputedStyle(document.querySelector(selector)).backgroundColor === expected[index]),
  {parts, expected}, {timeout: 5000})
  const verifyColors = async expected => {
    await waitForColors(expected)
    assert.deepEqual(await colors(), expected)
  }
  const geometry = () => row.evaluate(node => {
    const style = getComputedStyle(node)
    return [style.width, style.height, style.padding, style.borderWidth, style.transition]
  })
  const links = () => page.locator('link[rel=stylesheet]').count()
  const dark = ['rgb(23, 28, 34)', 'rgb(16, 20, 26)']
  const light = ['rgb(242, 244, 244)', 'rgb(255, 255, 255)']

  await page.goto(modules + '?source=indexed')
  await verifyColors(dark)
  assert.equal(await links(), 1)

  await configure({theme: 'light'})
  await page.goto(modules)
  await verifyColors(light)
  assert.equal(await links(), 1)
  const stockGeometry = await geometry()
  await page.bringToFront()
  await row.hover()
  const stockHover = await colors()
  assert.notEqual(stockHover[1], light[1])
  await page.mouse.move(0, 0)
  await verifyColors(light)

  await configure({theme: 'dark'})
  await verifyColors(dark)
  assert.equal(await links(), 2)
  assert.deepEqual(await page.locator('#common').evaluate(link =>
    [link.sheet.disabled, link.nextElementSibling.sheet.disabled, link.nextElementSibling.crossOrigin]), [true, false, 'anonymous'])
  assert.deepEqual(await geometry(), stockGeometry)
  await row.hover()
  const darkHover = await colors()
  assert.notEqual(darkHover[1], dark[1])
  assert.notEqual(darkHover[1], stockHover[1])
  await page.mouse.move(0, 0)
  await header.press('Tab')
  assert.ok(await row.evaluate(node => node.matches(':focus-visible')))
  assert.deepEqual(await colors(), darkHover)
  await header.press('Enter')
  assert.equal(await row.isVisible(), false)
  await header.click()
  assert.equal(await row.isVisible(), true)

  await page.mouse.move(0, 0)
  await configure({enabled: false})
  await verifyColors(light)
  assert.equal(await links(), 1)
  assert.equal(await page.locator('#common').evaluate(link => link.sheet.disabled), false)

  await configure({enabled: true})
  const blockedCopy = page.waitForEvent('requestfailed', {
    predicate: request => request.url() === withoutCORS, timeout: 5000
  })
  await page.goto(modules + '?source=no-cors')
  await blockedCopy
  await verifyColors(light)
  await page.waitForFunction(() => document.querySelectorAll('link[rel=stylesheet]').length === 1)
  assert.equal(await page.locator('#common').evaluate(link => link.sheet.disabled), false)
  console.log('Passed packaged and fallback Modules colors, hover, keyboard focus, collapse/expand, opt-out and CORS failure.')
} finally {
  await context.close()
}
