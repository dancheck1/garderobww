const selectType = require('./picker.cjs')
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const page = await b.newPage({ viewport: { width: 393, height: 852 } })
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 350))
    })
    page.on('pageerror', console.error)
    page.setDefaultTimeout(20000)
    await page.route('https://app.garderob.local/', (r) => r.fulfill({ path: 'build/Garderob.html' }))
    await page.goto('https://app.garderob.local/')
    await page.waitForSelector('.first')
    await page.waitForSelector('.scene canvas')
    assert.equal(await page.locator('.rail').count(), 0)
    await page.locator('[data-a="add"]').click()
    if (process.env.TEST_PHOTO) {
      await page.locator('#gallery').setInputFiles(process.env.TEST_PHOTO)
      await page.waitForSelector('#preview .cut')
      await page.waitForSelector('#guesses [data-type]')
    }
    await selectType(page, 'jumper')
    await page.fill('input[name=name]', 'Пример')
    await page.locator('form button:not([type])').click()
    await page.locator('dialog').waitFor({ state: 'hidden' })
    await page.reload()
    await page.locator('.rail .card').first().waitFor()
    assert.equal(await page.locator('.rail .card').count(), 1)
    if (process.env.TEST_PHOTO) await page.waitForSelector('.rail img.cut')
    console.log('Offline HTML saved a new item and reloaded')
  } finally {
    await b.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
