const selectType = require('./picker.cjs')
const { chromium } = require('playwright')
const path = require('node:path')
const assert = require('node:assert/strict')
const fs = require('node:fs')
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    fs.mkdirSync('build', { recursive: true })
    const errors = []
    const page = await browser.newPage({
      viewport: { width: 393, height: 852 },
      isMobile: true,
      locale: 'ru-RU',
      reducedMotion: 'reduce',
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
    await page.route('https://app.garderob.local/**', async (r) => {
      const name = path.basename(new URL(r.request().url()).pathname)
      if (!name) return r.abort()
      await r.fulfill({ path: path.resolve('app/src/main/assets', name) })
    })
    page.setDefaultTimeout(15000)
    const shot = async (n) => {
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(250)
      await page.screenshot({ path: 'build/' + n + '.png' })
    }
    await page.goto('https://app.garderob.local/index.html')
    await page.waitForSelector('.scene canvas')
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
      await count('.rail', 0)
      await count('.first', 1)
      await layout()
      await shot('home' + w)
    }
    await page.setViewportSize({ width: 393, height: 852 })
    await shot('home')
    for (const [type, name] of [
      ['shirt', 'Синяя'],
      ['jumper', 'Шерсть'],
      ['shirt', 'Белая'],
      ['pants', 'Чиносы'],
      ['shoe', 'Белые кеды'],
      ['bag', 'Рюкзак'],
    ]) {
      await act('add')
      await count('[name=brand]', 0)
      await selectType(page, type)
      if (type === 'shirt') await page.click('#item summary')
      if (type === 'shirt') await fill('material', 'лён')
      await fill('name', name)
      await submit()
      await closed()
    }
    await count('.rail', 5)
    assert.equal(await loc('section.shelf:has-text("Рубашки") .rail').locator('.card').count(), 2)
    await loc('.chips button:text-is("Рубашки")').click()
    await count('main .card', 2)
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
    await count('.gallery button', 1)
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

    await act('tab:0')
    await act('add')
    await shot('add')
    const photo = await page.evaluate(() => {
      const c = document.createElement('canvas'),
        x = c.getContext('2d')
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
    await act('touchup')
    const brush = loc('#brush canvas')
    await brush.click()
    await loc('[data-tool=undo]').click()
    await loc('[data-tool=done]').click()
    await selectType(page, 'shirt')
    await fill('name', 'Рубашка "Лето" <b>тест</b>')
    await page.click('#item summary')
    await fill('material', '100% лён')
    await fill('size', 'XL')
    await fill('limit', '9')
    await fill('price', '1299')
    await submit()
    await closed()
    await count('.rail .card', 7)
    await page.reload()
    await loc('.rail .card:has(img.cut)').click()
    await shot('detail')
    assert.equal(await loc('dialog h2').textContent(), 'Рубашка "Лето" <b>тест</b>')
    await prefix('edit')
    await act('touchup')
    await page.waitForFunction(
      () =>
        document.querySelector('#brush canvas').height === 150 &&
        document.querySelector('#brush canvas').width === 300 &&
        document.querySelector('#brush').onclick,
    )
    assert.equal(
      (await brush.evaluate((c) => c.getContext('2d').getImageData(9, 9, 1, 1).data[3])) < 100,
      true,
    )
    await loc('[data-tool=add]').click()
    await brush.click({ position: { x: 10, y: 10 } })
    assert.equal(await brush.evaluate((c) => c.getContext('2d').getImageData(9, 9, 1, 1).data[3]), 255)
    await loc('[data-tool=done]').click()
    await act('display:photo')
    await submit()
    await closed()
    await count('.rail img.photo', 1)
    await act('log')
    await prefix('toggle')
    await act('duration:4')
    await loc('input[value=sport]').check()
    await count('.washHint', 1)
    await shot('wear')
    await submit()
    await closed()
    await act('tab:2')
    await prefix('editWear')
    await act('duration:2')
    await submit()
    await closed()
    await count('[data-a="tab:3"] b', 0)
    await prefix('editWear')
    await act('duration:4')
    await submit()
    await closed()
    await count('[data-a="tab:3"] b', 1)
    await act('tab:3')
    await shot('laundry')
    await prefix('set')
    await closed()
    await act('batch:basket')
    await closed()
    await act('batch:washing')
    await closed()
    await act('tab:0')
    await loc('.rail .card:has(img.photo)').click()
    assert.deepEqual(await page.locator('dialog strong').allTextContents(), ['1', '4 ч', '1 299 ₽'])
    assert.match(await loc('.care').textContent(), /0 ч из 9 ч/)
    await act('close')
    await act('tab:2')
    await act('stats')
    await shot('stats')
    await act('settings')
    const download = page.waitForEvent('download')
    await act('backup')
    const filename = await (await download).path()
    const backup = JSON.parse(fs.readFileSync(filename))
    assert.equal(backup.items[0].material, '100% лён')
    assert.equal('brand' in backup.items[0], false)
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
    await loc('.rail .card:has(img.photo)').click()
    await prefix('delete')
    await prefix('remove')
    await closed()
    await count('.rail .card', 6)
    await page.reload()
    await loc('.shelf').waitFor()
    await count('.rail .card', 6)
    // Restore a photo-heavy collection, verify that logging does not rewrite image rows.
    await act('tab:2')
    await act('stats')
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
    await count('.rail .card', 100)
    await layout()
    await loc('.rail .card').click()
    await prefix('wear')
    await act('duration:2')
    await submit()
    await closed()
    await page.reload()
    await loc('.rail .card img').waitFor()
    await count('.rail .card .done', 1)
    await count('.rail .card img.photo', 100)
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
