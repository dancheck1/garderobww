// Run python build_web.py first. Only the generated site is served on loopback.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const selectType = require('./picker.cjs')

const types = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
  '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm',
  '.png': 'image/png', '.woff2': 'font/woff2',
}
const server = http.createServer((req, res) => {
  const name = path.basename(new URL(req.url, 'http://localhost').pathname) || 'index.html'
  if (!/^[\w.-]+\.[a-z0-9]+$/i.test(name)) return res.writeHead(404).end()
  fs.readFile(path.join('build/web', name), (error, data) => {
    if (error) return res.writeHead(404).end()
    res.setHeader('Content-Type', types[path.extname(name)] || 'application/octet-stream')
    res.end(data)
  })
})

async function checkWeb() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args:['--enable-unsafe-swiftshader'] })
  try {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    const url = 'http://127.0.0.1:' + server.address().port + '/'
    await page.goto(url)
    await page.waitForSelector('.first')
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await page.screenshot({path:'build/desktop.png'})
    await context.setOffline(true)
    await page.goto(url + 'index.html')
    await page.click('[data-a=fitting]')
    await page.waitForSelector('#fitting canvas')
    await page.click('[data-fit=exit]')
    await page.waitForSelector('#fitting',{state:'detached'})
    await page.click('[data-a=add]')
    await selectType(page, 'shirt')
    await page.click('#item button:not([type])')
    await page.waitForSelector('.rail .card')
    await page.setViewportSize({width: 390, height: 844})
    await page.goto(url)
    await page.waitForSelector('.rail .card')
    const cached = await page.evaluate(async () => {
      const models = ['types.onnx', 'u2netp.onnx', 'engine.wasm', 'fitcheck.onnx', 'captions.bin',
        ...Array.from({ length:5 }, (_,i) => 'fashion-' + i + '.bin')]
      return Promise.all(models.map(async (name) => (await (await fetch(name)).arrayBuffer()).byteLength))
    })
    assert.ok(cached.every((bytes) => bytes > 1000000))
    const second = await context.newPage()
    await second.goto(url)
    await second.waitForSelector('.rail .card')
    await page.click('[data-a=add]')
    await selectType(page, 'pants')
    await page.click('#item button:not([type])')
    await page.waitForSelector('dialog', {state:'hidden'})
    await second.click('[data-a=add]')
    await selectType(second, 'shoe')
    await second.click('#item button:not([type])')
    await second.waitForSelector('#toast:has-text("другой вкладке")')
    await second.reload()
    await second.waitForSelector('.rail .card')
    assert.equal(await second.locator('.rail .card').count(), 2)
    await second.click('[data-a="tab:4"]')
    await second.click('[data-a="ai-start"]')
    await second.waitForSelector('.proposal')
    assert.match(await second.locator('.proposalMeta').innerText(),/свойствам/)
    await second.locator('#inspiration').setInputFiles('docs/activity.png')
    await second.waitForSelector('.inspiration img')
    await second.click('[data-a="ai-start"]')
    await second.waitForSelector('.proposal',{timeout:60000})
    assert.match(await second.locator('#aiProgress').innerText(),/сходство/)
    await second.evaluate(() => { window.Worker = class { constructor() { throw Error('simulate low memory') } } })
    // The same photo and crop stay usable even if no more workers can start.
    await second.click('[data-a="ai-start"]')
    await second.waitForSelector('#aiProgress:has-text("Учтено сходство")')
    // A different crop requires a new embedding and must fall back to rules.
    const framing=second.locator('[name=ai-framing]')
    await framing.selectOption(await framing.inputValue()==='right'?'left':'right')
    await second.click('[data-a="ai-start"]')
    await second.waitForSelector('#aiProgress:has-text("Анализ фото недоступен")')
    assert.equal(await second.locator('.proposal').count(),1)
    assert.deepEqual(errors, [])
    console.log('OK: desktop, offline start, cached models, offline writes, stale tab protection')
  } finally { await browser.close() }
}
checkWeb().catch((e) => {
  console.error(e)
  process.exitCode = 1
}).finally(() => server.close())
