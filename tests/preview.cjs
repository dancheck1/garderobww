const { chromium } = require('playwright')
const assert = require('node:assert/strict')
;(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' })
  try {
    const page = await b.newPage({ viewport: { width: 393, height: 852 } })
    page.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text())
    })
    page.on('pageerror', console.error)
    page.setDefaultTimeout(5000)
    await page.route('https://app.garderob.local/', (r) => r.fulfill({ path: 'build/Garderob.html' }))
    await page.goto('https://app.garderob.local/')
    await page.locator('.slot').first().waitFor()
    assert.equal(await page.locator('.slot').count(), 12)
    await page.locator('[data-a="add"]').click()
    await page.fill('input[name=name]', 'Пример')
    await page.locator('form button:not([type])').click()
    await page.locator('dialog').waitFor({ state: 'hidden' })
    await page.reload()
    await page.locator('.slot').first().waitFor()
    assert.equal(await page.locator('.slot').count(), 1)
    console.log('Offline HTML saved a new item and reloaded')
  } finally {
    await b.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
