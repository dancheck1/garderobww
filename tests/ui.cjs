const { chromium } = require('playwright')
const path = require('node:path')
const assert = require('node:assert/strict')
const fs = require('node:fs')
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--no-sandbox'],
  })
  try {
    fs.mkdirSync('build', { recursive: true })
    const errors = []
    const page = await browser.newPage({
      viewport: { width: 393, height: 852 },
      isMobile: true,
      hasTouch: true,
    })
    page.on('pageerror', (e) => {
      errors.push(e)
      console.log(e)
    })
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
      console.log(m.text())
    })
    await page.route('**/*', async (r) => {
      const name = path.basename(new URL(r.request().url()).pathname)
      if (!name) return r.abort()
      await r.fulfill({ path: path.resolve('app/src/main/assets', name) })
    })
    page.setDefaultTimeout(3000)
    const shot = async (n) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: 'build/' + n + '.png' })
    }
    await page.goto('https://app.garderob.local/index.html')
    await page.waitForTimeout(350)
    const loc = (s) => page.locator(s).first()
    const act = (a) => loc('[data-a="' + a + '"]').click()
    const prefix = (a) => loc('[data-a^="' + a + ':"]').click()
    const fill = (k, v) => loc('[name=' + k + ']').fill(v)
    const submit = () => loc('form button:not([type])').click()
    const closed = () => page.waitForFunction(() => !document.querySelector('dialog[open],main[aria-busy]'))
    const count = async (s, n) => assert.equal(await page.locator(s).count(), n, s)
    const layout = async () => {
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
      assert.equal(
        await page.evaluate(
          () =>
            !document.querySelector('dialog[open]') ||
            document.querySelector('dialog').scrollWidth <= innerWidth,
        ),
        true,
      )
    }
    for (const [w, h] of [
      [320, 640],
      [360, 780],
      [393, 852],
      [430, 932],
      [810, 1024],
    ]) {
      await page.setViewportSize({ width: w, height: h })
      await count('.slot', 12)
      await layout()
      await shot('home' + w)
    }
    await page.setViewportSize({ width: 393, height: 852 })
    await shot('home')
    await act('cat:1')
    await count('main .card', 3)
    await act('cat:0')
    await act('search')
    await loc('#query').fill('лён')
    await count('#results .card', 2)
    await act('close')
    await act('tab:1')
    await shot('looks')
    await act('random')
    await count('#work .piece', 4)
    await act('turn')
    await act('larger')
    const piece = loc('.piece.focused')
    const rect = await piece.boundingBox()
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
    await page.mouse.down()
    await page.mouse.move(rect.x + rect.width / 2 + 40, rect.y + rect.height / 2 + 16, { steps: 5 })
    await page.mouse.up()
    assert.ok((await piece.boundingBox()).x > rect.x + 30, 'drag')
    await shot('build')
    await fill('name', 'Прогулка')
    await submit()
    await closed()
    await count('.gallery button', 3)
    await prefix('openLook')
    await prefix('schedule')
    await submit()
    await closed()
    await count('[data-a=unplan]', 1)
    await shot('calendar')
    await act('tab:1')
    await act('view:1')
    await act('board')
    await fill('name', 'В отпуск')
    await prefix('pinItem')
    await prefix('pinLook')
    await submit()
    await closed()
    await count('.board', 1)
    await prefix('packing')
    await prefix('packed')
    await act('savePacking')
    await closed()
    await prefix('packing')
    await count('.packed', 1)
    await act('close')
    await act('view:2')
    await act('wish')
    await fill('name', 'Шарф')
    await submit()
    await closed()
    await act('tab:3')
    await shot('laundry')
    await act('batch:basket')
    await closed()
    await act('batch:washing')
    await closed()
    await count('[data-a="tab:3"] b', 0)
    await act('tab:4')
    await shot('stats')
    await act('tab:0')
    await act('add')
    await shot('add')
    const photo = await page.evaluate(() => {
      let c = document.createElement('canvas'),
        x = c.getContext('2d')
      x.fillStyle = 'white'
      x.fillRect(0, 0, 300, 150)
      x.fillStyle = 'red'
      x.fillRect(80, 30, 140, 100)
      return c.toDataURL()
    })
    await loc('#gallery').setInputFiles({
      name: 'shirt.png',
      mimeType: 'image/png',
      buffer: Buffer.from(photo.split(',')[1], 'base64'),
    })
    await loc('#preview .cut').waitFor()
    await fill('name', 'Рубашка "Лето" <b>тест</b>')
    await fill('material', '100% лён')
    await fill('size', 'XL')
    await fill('limit', '1')
    await fill('price', '1299')
    await submit()
    await closed()
    await count('.slot', 1)
    await shot('single')
    await page.reload()
    await loc('.slot img.cut').waitFor()
    await loc('.slot').click()
    await shot('detail')
    assert.equal(await loc('dialog h2').textContent(), 'Рубашка "Лето" <b>тест</b>')
    await prefix('edit')
    await act('display:shape')
    await loc('select[name=style]').selectOption('shirt')
    await submit()
    await closed()
    await count('.slot img', 0)
    await act('log')
    await prefix('toggle')
    await act('saveLog')
    await closed()
    await act('tab:3')
    await count('.row', 1)
    await prefix('set')
    await closed()
    await act('batch:basket')
    await closed()
    await act('batch:washing')
    await closed()
    await act('tab:0')
    await loc('.slot').click()
    assert.deepEqual(await page.locator('dialog strong').allTextContents(), ['1', '0 / 1', '1 299 ₽'])
    await act('close')
    await act('tab:4')
    await act('settings')
    const download = page.waitForEvent('download')
    await act('backup')
    const filename = await (await download).path()
    const backup = JSON.parse(fs.readFileSync(filename))
    assert.equal(backup.items[0].material, '100% лён')
    await loc('#restore').setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{}'),
    })
    await count('[data-a=restore]', 0)
    await loc('#restore').setInputFiles({
      name: 'copy.json',
      mimeType: 'application/json',
      buffer: fs.readFileSync(filename),
    })
    await act('restore')
    await closed()
    await loc('.slot').click()
    await prefix('delete')
    await prefix('remove')
    await closed()
    await count('.slot', 0)
    await page.reload()
    await loc('.wood').waitFor()
    await count('.slot', 0)
    // Restore a photo-heavy collection, verify that logging does not rewrite image rows.
    await act('tab:4')
    await act('settings')
    const big = await page.evaluate(async () => {
      const { blank, item } = await import('./model.js')
      const db = blank()
      const canvas = document.createElement('canvas'),
        ctx = canvas.getContext('2d')
      canvas.width = 450
      canvas.height = 450
      const pix = ctx.createImageData(450, 450)
      for (let n = 0; n < pix.data.length; n++) pix.data[n] = n % 4 === 3 ? 255 : Math.random() * 255
      ctx.putImageData(pix, 0, 0)
      const photo = canvas.toDataURL('image/jpeg', 0.65)
      for (let n = 0; n < 100; n++) {
        const row = item(['tee', 'pants', 'shoe'][n % 3], '#a2b3c4', 'Вещь ' + n)
        row.view = 'photo'
        row.photo = photo
        db.items.push(row)
      }
      return JSON.stringify(db)
    })
    await loc('#restore').setInputFiles({
      name: 'large.json',
      mimeType: 'application/json',
      buffer: Buffer.from(big),
    })
    await act('restore')
    await closed()
    await count('.slot', 100)
    await layout()
    await loc('.slot').click()
    await prefix('wear')
    await closed()
    await page.reload()
    await loc('.slot img').waitFor()
    await count('.slot .done', 1)
    await count('.slot img.photo', 100)
    await page
      .locator('.rail')
      .first()
      .evaluate((el) => {
        el.scrollLeft = el.scrollWidth
      })
    assert.ok(
      await page
        .locator('.rail')
        .first()
        .evaluate((el) => el.scrollLeft > 0),
    )
    const pictures = await page.evaluate(async () => {
      const db = await new Promise((resolve) => {
        let r = indexedDB.open('garderob')
        r.onsuccess = () => resolve(r.result)
      })
      const tx = db.transaction(['images', 'wardrobe'])
      return Promise.all([
        new Promise((res) => {
          let c = tx.objectStore('images').count()
          c.onsuccess = () => res(c.result)
        }),
        new Promise((res) => {
          let c = tx.objectStore('wardrobe').get('current')
          c.onsuccess = () => res(JSON.stringify(c.result).length)
        }),
      ])
    })
    assert.equal(pictures[0], 100)
    assert.ok(pictures[1] < 100000)
    console.log('100 photos:', big.length, 'bytes, journal:', pictures[1], 'bytes')
    assert.deepEqual(errors, [])
    console.log(
      'OK: 5 viewports, search, looks, drag, calendar, boards, wishes, laundry, photo, edit, wear, backup/restore, delete, restart',
    )
  } finally {
    await browser.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
