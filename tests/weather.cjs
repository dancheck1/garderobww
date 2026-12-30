const selectType = require('./picker.cjs')
const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    fs.mkdirSync('build', { recursive: true })
    const ctx = await b.newContext({
      viewport: { width: 393, height: 852 },
      locale: 'ru-RU',
      isMobile: true,
      hasTouch: true,
      geolocation: { latitude: 55.7512345, longitude: 37.6212345 },
      permissions: ['geolocation'],
    })
    const p = await ctx.newPage()
    const errors = [],
      requests = []
    p.on('pageerror', (e) => {
      errors.push(e)
      console.log(String(e))
    })
    await p.route('https://app.garderob.local/**', async (r) =>
      r.fulfill({ path: path.resolve('app/src/main/assets', path.basename(r.request().url())) }),
    )
    let code = 63,
      night = false,
      offline = false
    await p.route('https://geocoding-api.open-meteo.com/**', (r) =>
      r.fulfill({
        json: { results: [{ name: 'Казань', latitude: 55.79, longitude: 49.12, country: 'Россия' }] },
      }),
    )
    await p.route('https://api.open-meteo.com/**', (r) => {
      requests.push(new URL(r.request().url()))
      if (offline) return r.abort()
      const t = code === 71 ? -9 : code === 0 ? 28 : 12
      const wet = code > 50
      const arr = (x) => Array(6).fill(x)
      return r.fulfill({
        json: {
          current: {
            temperature_2m: t,
            apparent_temperature: t - 2,
            is_day: night ? 0 : 1,
            weather_code: code,
            wind_speed_10m: 14,
            time: '2026-03-20T14:00',
          },
          hourly: {
            time: arr(0).map((_, i) => '2026-03-20T' + (14 + i) + ':00'),
            temperature_2m: arr(t),
            apparent_temperature: arr(t - 2),
            precipitation_probability: arr(wet ? 85 : 0),
            weather_code: arr(code),
          },
        },
      })
    })
    p.setDefaultTimeout(15000)
    const act = (a) =>
      p
        .locator('[data-a="' + a + '"]')
        .first()
        .click()
    const shot = async (n) => {
      await p.waitForTimeout(500)
      await p.screenshot({ path: 'build/' + n + '.png' })
    }
    await p.goto('https://app.garderob.local/index.html')
    await p.waitForSelector('.scene canvas')
    assert.equal(requests.length, 0)
    await act('weather')
    await act('locate')
    await p.waitForSelector('dialog .rain canvas')
    assert.equal(requests[0].searchParams.get('latitude'), '55.75')
    assert.equal(requests[0].searchParams.get('longitude'), '37.62')
    await shot('rain')
    await p.waitForTimeout(280)
    await shot('rain2')
    assert.notDeepEqual(fs.readFileSync('build/rain.png'), fs.readFileSync('build/rain2.png'))
    for (const [newCode, kind] of [
      [71, 'snow'],
      [2, 'part'],
      [95, 'storm'],
      [0, 'sun'],
      [0, 'night'],
      [2, 'nightcloud'],
      [3, 'cloud'],
    ]) {
      code = newCode
      night = kind.startsWith('night')
      await act('reloadWeather')
      await p.waitForSelector('dialog .' + kind + ' canvas')
      await shot(kind)
      await p.setViewportSize({ width: 320, height: 640 })
      assert.ok(await p.evaluate(() => document.querySelector('dialog').scrollWidth <= innerWidth))
      await p.setViewportSize({ width: 393, height: 852 })
    }
    await act('location')
    await act('close')
    await p.waitForSelector('main .cloud canvas')
    for (const type of ['shirt', 'pants', 'shoe']) {
      await act('add')
      await selectType(p, type)
      await p.click('#item button:not([type])')
      await p.waitForSelector('dialog', { state: 'hidden' })
    }
    await act('weather')
    await act('location')
    code = 2
    night = false
    await p.fill('[name=city]', 'Казань')
    await p.click('#city button')
    await act('town:0')
    await p.waitForSelector('dialog .forecast:has-text("Казань")')
    assert.equal(requests.at(-1).searchParams.get('longitude'), '49.12')
    await act('weatherLook')
    assert.equal(await p.locator('#work .piece').count(), 3)
    await act('close')
    await p.waitForSelector('main .part canvas')
    await act('weather')
    offline = true
    await act('reloadWeather')
    await p.waitForSelector('dialog small:has-text("сохранённый прогноз")')
    await act('location')
    await act('forgetWeather')
    await p.reload()
    await act('weather')
    await ctx.clearPermissions()
    await act('locate')
    await p.waitForSelector('#weatherError:has-text("Не удалось")')
    await shot('denied')
    assert.equal(await p.evaluate(() => localStorage.getItem('forecast')), null)
    assert.deepEqual(errors, [])
    console.log('OK: GPS, city, no permission, forecast cache, fallback, 8 animated weather scenes')
  } finally {
    await b.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
