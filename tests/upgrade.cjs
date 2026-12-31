const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const path = require('node:path')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--disable-webgl'],
  })
  try {
    const p = await b.newPage({ viewport: { width: 360, height: 720 }, reducedMotion: 'reduce' })
    const issues = []
    p.on('pageerror', (err) => issues.push(err.message))
    const root = 'https://app.garderob.local/'
    await p.route(root + '**', async (r) =>
      r.fulfill({ path: path.resolve('app/src/main/assets', path.basename(r.request().url())) }),
    )
    await p.goto(root + 'index.html')
    await p.waitForSelector('.first')
    await p.waitForTimeout(500)
    assert.equal(await p.locator('.scene canvas').count(), 0)
    assert.equal(await p.locator('.scene svg').count(), 1)
    await p.click('[data-a=fitting]')
    await p.waitForSelector('.noMirror p')
    await p.click('[data-fit=exit]')
    await p.waitForSelector('#fitting',{state:'detached'})
    await p.evaluate(async () => {
      const { save } = await import('./storage.js')
      const i = {
        id: crypto.randomUUID(),
        name: 'Тестовая рубашка',
        style: 'shirt',
        color: '#aabbcc',
        brand: 'old',
        size: 'M',
        material: 'Лён',
        season: 'Любой',
        price: 400,
        notes: '',
        limit: 2,
        worn: ['2024-02-04'],
        washes: [],
        status: 'clean',
        fav: false,
        stripe: false,
        photo: document.createElement('canvas').toDataURL(),
        cut: '',
        view: 'photo',
      }
      await save({ version: 1, demo: false, items: [i], looks: [], plans: {}, boards: [], wishes: [] })
    })
    await p.reload()
    await p.waitForSelector('.rail img.photo')
    await p.click('.rail .card')
    await p.waitForSelector('dialog .session:has-text("оценка")')
    await p.click('dialog .session')
    await p.click('[data-a="duration:4"]')
    await p.click('#wearForm button:not([type])')
    await p.waitForSelector('dialog', { state: 'hidden' })
    await p.reload()
    await p.waitForSelector('.rail img.photo')
    const data = await p.evaluate(async () => {
      const { openDB } = await import('./storage.js')
      return openDB()
    })
    assert.equal(data.version, 2)
    const i = data.items[0]
    assert.equal(i.sessions[0].hours, 4)
    assert.equal(i.sessions[0].estimated, false)
    assert.equal(i.limit, 16)
    assert.ok(i.photo.startsWith('data:image/png'))
    assert.equal('brand' in i, false)
    assert.deepEqual(issues, [])
    console.log('OK: no WebGL fallback, v1 IndexedDB upgrade, photo preserved and estimated hours corrected')
  } finally {
    await b.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
