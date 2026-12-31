const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    fs.mkdirSync('build', { recursive: true })
    const p = await b.newPage({
      viewport: { width: 393, height: 852 },
      hasTouch: true,
      isMobile: true,
      locale: 'ru-RU',
    })
    p.setDefaultTimeout(20000)
    const errors = [],
      external = []
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e)
    })
    p.on('console', (m) => {
      if (m.type() === 'warning' && !m.text().includes('GPU')) console.log(m.text().slice(0, 200))
    })
    const base = 'https://app.garderob.local/'
    await p.route('**/*', (r) => {
      const url = r.request().url()
      if (url.startsWith(base))
        return r.fulfill({ path: path.resolve('app/src/main/assets', path.basename(url)) })
      external.push(url)
      return r.abort()
    })
    const shot = async (n) => {
      await p.waitForTimeout(600)
      await p.screenshot({ path: 'build/' + n + '.png' })
    }
    await p.goto(base + 'index.html')
    await p.waitForSelector('.studio canvas')
    await shot('studioHome')
    const act = (a) => p.click('[data-a="' + a + '"]')
    await act('tab:4')
    await p.waitForSelector('.coming canvas')
    await shot('ideas')
    const before = await p.locator('.studio').screenshot()
    await p.waitForTimeout(500)
    assert.notDeepEqual(before, await p.locator('.studio').screenshot())
    await act('tab:0')
    await act('add')
    await p.fill('[name=name]', 'Тест')
    await p.click('#item summary')
    await p.fill('[name=limit]', '37')
    await p.click('#chooseType')
    await shot('types')
    await p.click('[data-group="Верх"]')
    await shot('tops')
    await p.evaluate(() => window.goBack())
    assert.equal(await p.inputValue('[name=name]'), 'Тест')
    await p.click('#chooseType')
    await p.fill('#types input', 'толсто')
    await p.click('#types [data-type=hoodie]')
    assert.equal(await p.inputValue('[name=style]'), 'hoodie')
    assert.equal(await p.inputValue('[name=limit]'), '37')
    await act('close')
    await p.setViewportSize({ width: 320, height: 640 })
    await p.waitForTimeout(300)
    assert.ok(
      await p.evaluate(
        () =>
          document.querySelector('.first .textlink').getBoundingClientRect().bottom <=
          document.querySelector('nav').getBoundingClientRect().top,
      ),
    )
    await act('add')
    await p.click('#chooseType')
    await shot('types320')
    for (const group of ['Верх', 'Низ', 'Обувь', 'Верхняя одежда', 'Аксессуары', 'Бельё']) {
      await p.click('[data-group="' + group + '"]')
      assert.ok(await p.evaluate(() => document.querySelector('#types').scrollWidth <= innerWidth))
      await p.click('.allGroups')
    }
    await p.click('[data-group="Платья"]')
    await act('close')
    await p.setViewportSize({ width: 393, height: 852 })
    if (process.env.TEST_PHOTO) {
      await act('add')
      await p.click('#chooseType')
      await p.click('[data-group="Низ"]')
      await p.click('[data-type="skirt"]')
      await p.locator('#gallery').setInputFiles(process.env.TEST_PHOTO)
      await p.waitForSelector('#guesses [data-type]', { timeout: 44000 })
      assert.equal(await p.inputValue('[name=style]'), 'skirt')
      await p.click('.sampleColor')
      assert.equal(
        await p.inputValue('[name=color]'),
        (await p.locator('.sampleColor').first().getAttribute('data-a')).split(':')[1],
      )
      const first = p.locator('#guesses [data-type]').first()
      const key = await first.getAttribute('data-type')
      if (process.env.EXPECT_TYPE) assert.equal(key, process.env.EXPECT_TYPE)
      await first.click()
      await p.evaluate(() => (document.querySelector('#sheet').scrollTop = 0))
      await shot('detected')
      assert.equal(await p.inputValue('[name=style]'), key)
      await p.click('#item button:not([type])')
      await p.waitForSelector('.rail .cut')
      await shot('savedPhoto')
      await p.reload()
      await p.waitForSelector('.rail .cut')
      await act('add')
      await p.click('#chooseType')
      await p.waitForSelector('#types .guessRow [data-type="' + key + '"]')
    }
    assert.deepEqual(errors, [])
    assert.deepEqual(external, [])
    console.log(
      'OK: 3D, ideas, picker, synonyms, back, overrides, offline',
      process.env.TEST_PHOTO ? 'and photo hints' : '',
    )
  } finally {
    await b.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
