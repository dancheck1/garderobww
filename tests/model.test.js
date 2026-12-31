import test from 'node:test'
import assert from 'node:assert/strict'
import {
  upgrade,
  monthlyWear,
  shelfName,
  recordWear,
  removeWear,
  loadHours,
  blank,
  validate,
  item,
  look,
  removeLook,
  removeItem,
  suggest,
  dateKey,
  since,
  due,
  changeStatus,
} from '../app/src/main/assets/model.js'
import { styles, palette, drawing } from '../app/src/main/assets/art.js'

import { outfitFor, parseForecast, locationPoint, skyKind } from '../app/src/main/assets/weather.js'
test('Необязательный вид со спины проверяется так же, как основное фото',()=>{
  const db=blank(),row=item('tee')
  db.items.push(row)
  validate(db)
  row.backCut='data:image/png;base64,Ynll'
  validate(db)
  row.backCut=true
  validate(db,true)
  assert.throws(()=>validate(db))
  row.backCut='https://invalid.example/photo.png'
  assert.throws(()=>validate(db))
})
function sample() {
  const db = blank()
  db.items = ['shirt', 'jumper', 'jeans', 'boot', 'tee', 'shorts', 'shoe', 'down', 'windbreaker'].map((k) =>
    item(k),
  )
  db.looks = [
    look(
      'A',
      db.items.slice(0, 4).map((i) => i.id),
    ),
    look(
      'B',
      db.items.slice(4, 7).map((i) => i.id),
    ),
  ]
  return db
}
test('Пустой и заполненный гардероб переживают экспорт', () => {
  for (const data of [blank(), sample()]) assert.deepEqual(validate(JSON.parse(JSON.stringify(data))), data)
})
test('Носки за день суммируются, их можно менять и удалять', () => {
  const i = item('tee'),
    d = dateKey()
  recordWear(i, d, 4, 'low')
  recordWear(i, d, 3, 'sport')
  assert.equal(i.worn.length, 1)
  assert.equal(since(i), 2)
  assert.equal(loadHours(i), 10.1)
  assert.equal(due(i), true)
  recordWear(i, d, 2, 'normal', i.sessions[0].id)
  assert.equal(loadHours(i), 9.5)
  removeWear(i, i.sessions[1].id)
  assert.equal(due(i), false)
  assert.throws(() => recordWear(i, d, 23, 'high'))
  assert.throws(() => recordWear(i, '2999-01-01', 6, 'normal'))
  assert.throws(() => recordWear(i, d, 0.01, 'low'))
})
test('Носка в день стирки учитывается после сброса', () => {
  const i = item('shirt')
  recordWear(i, dateKey(), 8, 'normal')
  const key = i.sessions[0].id
  changeStatus(i, 'washed')
  recordWear(i, dateKey(), 2, 'sport')
  recordWear(i, dateKey(), 4, 'high', key)
  assert.equal(loadHours(i), 5)
  assert.equal(i.sessions.length, 2)
})
test('Чистый старт, перенос старых данных без поля бренда', () => {
  assert.deepEqual(blank().items, [])
  const old = { ...sample(), demo: false, version: 1 }
  old.items[0].brand = 'test'
  old.items[0].limit = 2
  old.items[0].worn = ['2025-01-01']
  const i = upgrade(old).items[0]
  assert.equal('brand' in i, false)
  assert.equal(i.limit, 16)
  assert.equal(i.sessions[0].estimated, true)
  assert.equal(shelfName(i), 'Рубашки')
  assert.equal(shelfName(item('jumper')), 'Джемперы')
  assert.equal(upgrade({ ...sample(), demo: true, version: 1 }).items.length, 0)
})
test('Свой снимок в старом демошкафу сохраняется вместе со связями', () => {
  const d = { ...sample(), demo: true, version: 1 }
  const i = d.items[0]
  i.photo = 'data:image/jpeg;base64,AAA='
  i.view = 'photo'
  const out = upgrade(d)
  assert.deepEqual(out.items, [i])
  assert.equal(out.looks.length, 1)
  assert.deepEqual(
    out.looks[0].parts.map((p) => p.id),
    [i.id],
  )
})
test('Подсказка не меняет статус, отмена корзины не сбрасывает счётчик', () => {
  const i = item('shirt', palette[0])
  recordWear(i, '2023-02-01', 8, 'normal')
  recordWear(i, '2023-01-01', 8, 'normal')
  assert.equal(due(i), true)
  assert.equal(i.status, 'clean')
  changeStatus(i, 'basket')
  changeStatus(i, 'washing')
  changeStatus(i, 'clean')
  assert.equal(since(i), 2)
  changeStatus(i, 'washed')
  assert.equal(due(i), false)
  assert.equal(since(i), 0)
  assert.deepEqual(i.worn, ['2023-01-01', '2023-02-01'])
  recordWear(i, '2023-03-01', 8, 'normal')
  assert.equal(since(i), 0)
})
test('Удаление вещи очищает пустые образы, планы и доски', () => {
  const db = sample(),
    key = db.items[0].id,
    l = look('один', [key])
  db.looks.push(l)
  db.plans[dateKey()] = l.id
  db.boards.push({
    id: crypto.randomUUID(),
    name: 'Доска',
    items: [key],
    looks: [l.id],
    notes: '',
    photo: '',
  })
  removeItem(db, key)
  assert.equal(db.plans[dateKey()], undefined)
  assert.equal(db.looks.length, 2)
  assert.equal(db.looks[0].parts.length, 3)
  assert.deepEqual(db.boards[0].items, [])
  assert.deepEqual(db.boards[0].looks, [])
  validate(db)
})
test('Снятие плана и удаление образа не затрагивают вещи', () => {
  const db = sample(),
    rows = structuredClone(db.items)
  db.plans[dateKey()] = db.looks[0].id
  removeLook(db, db.looks[0].id)
  assert.deepEqual(db.items, rows)
  assert.deepEqual(db.plans, {})
})
test('Подбор исключает стирку, в каждом комплекте есть верх и низ', () => {
  const db = sample()
  for (let n = 0; n < 100; n++) {
    const ids = suggest(db.items)
    const rows = db.items.filter((x) => ids.includes(x.id))
    assert.ok(rows.every((i) => i.status === 'clean'))
    assert.ok(['Верх', 'Низ'].every((c) => rows.some((i) => styles[i.style][1] === c)))
  }
  assert.deepEqual(suggest([]), [])
})
test('Невалидные копии не импортируются', () => {
  for (const mutate of [
    (d) => (d.items[0].photo = '<script>'),
    (d) => (d.items[0].color = 'red'),
    (d) => (d.items[0].style = 'toString'),
    (d) => (d.items[0].worn = ['2025-02-29']),
    (d) => d.items.push(d.items[0]),
    (d) => (d.plans[dateKey()] = 'unknown'),
    (d) => (d.looks[0].parts[0].w = Infinity),
  ]) {
    const db = sample()
    mutate(db)
    assert.throws(() => validate(db))
  }
})
test('Все типы одежды дают корректные координаты иллюстрации', () => {
  for (const s of Object.keys(styles)) {
    const svg = drawing(item(s, palette[1]), true)
    assert.match(svg, /^<svg/)
    assert.doesNotMatch(svg, /undefined|NaN/)
  }
})
test('Подбор учитывает сезон и отдаёт приоритет свежей одежде', () => {
  const spring = item('shirt', palette[1])
  spring.season = 'Весна'
  const autumn = item('jacket', palette[2])
  autumn.season = 'Осень'
  const used = item('tee', palette[0])
  used.limit = 1
  recordWear(used, '2023-02-01', 8, 'normal')
  const jeans = item('jeans')
  assert.deepEqual(suggest([spring, jeans, autumn, used], 'Весна'), [spring.id, jeans.id])
  assert.deepEqual(suggest([spring, jeans, autumn], 'Осень'), [])
  assert.deepEqual(suggest([spring, autumn], 'Лето'), [])
  assert.deepEqual(suggest([used, jeans]), [])
  assert.deepEqual(suggest([item('shoe')]), [])
})
test('Платье заменяет верх и низ в обоих режимах, включая фильтр стирки', () => {
  const dress = item('dress'), shoes = item('shoe')
  const wardrobe = [dress, shoes, item('tee')]
  const weather = { min: 20, wet: false, wind: 2 }
  assert.deepEqual(suggest(wardrobe), [dress.id, shoes.id])
  assert.deepEqual(outfitFor(wardrobe, weather).map((r) => r.pick), [dress, shoes])
  recordWear(dress, dateKey(), 16, 'normal')
  assert.deepEqual(suggest(wardrobe), [])
  assert.equal(outfitFor(wardrobe, weather).some((r) => r.pick === dress), false)
})
test('В жару выбирает лёгкие вещи, в холод добавляет верхнюю одежду', () => {
  const { items } = sample()
  const hot = outfitFor(items, { min: 28, wind: 2, wet: false })
  assert.deepEqual(
    hot.map((r) => r.pick.style),
    ['tee', 'shorts', 'shoe'],
  )
  const cold = outfitFor(items, { min: -15, wind: 10, wet: true })
  assert.deepEqual(
    cold.map((r) => r.pick.style),
    ['jumper', 'jeans', 'boot', 'down'],
  )
})
test('Во время дождя предпочитает непромокаемую обувь и не предлагает вещи в стирке', () => {
  const { items } = sample()
  const weather = { min: 17, wet: true, wind: 5 }
  const shoe = items.find((i) => i.style === 'shoe')
  shoe.waterproof = true
  assert.equal(outfitFor(items, weather)[2].pick, shoe)
  changeStatus(shoe, 'basket')
  assert.equal(outfitFor(items, weather)[2].pick.style, 'boot')
  const upper = item('shirt')
  recordWear(upper, dateKey(), 8, 'sport')
  assert.equal(outfitFor([upper], weather)[0].pick, undefined)
  assert.equal(outfitFor([], { ...weather, wet: false, wind: 10 }).length, 4)
})
test('Прогноз учитывает изменения за 6 часов и округляет координаты', () => {
  const w = parseForecast({
    current: {
      time: '2026-03-04T10:00',
      is_day: 1,
      temperature_2m: 18,
      apparent_temperature: 16,
      weather_code: 0,
      wind_speed_10m: 36,
    },
    hourly: {
      time: ['2026-03-04T10:00', '2026-03-04T11:00'],
      temperature_2m: [18, 12],
      apparent_temperature: [16, 9],
      precipitation_probability: [0, 70],
      weather_code: [0, 63],
    },
  })
  assert.equal(w.min, 9)
  assert.equal(w.wind, 10)
  assert.ok(w.wet)
  assert.equal(locationPoint('A', 55.7567, 37.6246).lat, 55.76)
  assert.throws(() => parseForecast({}))
  assert.deepEqual(
    [0, 2, 3, 51, 61, 71, 86, 95].map((k) => skyKind(k)),
    ['sun', 'part', 'cloud', 'rain', 'rain', 'snow', 'snow', 'storm'],
  )
  assert.equal(skyKind(0, true), 'night')
})

import { matchingTypes } from '../app/src/main/assets/picker.js'
test('Поиск находит каждый тип по названию и полке', () => {
  for (const [key, [name, , plural]] of Object.entries(styles)) {
    assert.equal(matchingTypes(name)[0], key)
    assert.ok(matchingTypes(plural).includes(key))
  }
  assert.ok(matchingTypes('  ТоЛстовКА ').includes('hoodie'))
  assert.ok(matchingTypes('белье').includes('underwear'))
  assert.deepEqual(matchingTypes('космонавт'), [])
})

import { colorName, dominantColors, matchesStyle, styleTags } from '../app/src/main/assets/traits.js'
test('Палитра объединяет оттенки, пропускает прозрачный фон и мелкие детали', () => {
  const fill = (n, rgb) => Array(n).fill(rgb).flat()
  const pixels = Uint8ClampedArray.from([
    ...fill(80, [255, 255, 255, 0]), ...fill(20, [32, 54, 154, 255]),
    ...fill(16, [35, 67, 169, 255]), ...fill(10, [233, 10, 10, 255]), 30, 240, 20, 255,
  ])
  assert.deepEqual(dominantColors(pixels).map(colorName), ['Синий', 'Красный'])
  assert.deepEqual(dominantColors([0, 0, 0, 90]), [])
  assert.deepEqual(['#111111', '#ececed', '#847e7d'].map(colorName), ['Чёрный', 'Белый', 'Серый'])
})
test('Автоматические стили работают для старых вещей, ручной выбор имеет приоритет', () => {
  const row = item('windbreaker', '#1d1b20')
  assert.ok(matchesStyle(row, 'tech'))
  assert.ok(matchesStyle(row, 'outdoor'))
  row.name = 'Куртка оверсайз'
  assert.ok(matchesStyle(row, 'street'))
  row.fashion = ['y2k']
  assert.deepEqual(styleTags(row), ['y2k'])
  row.fashion = []
  assert.deepEqual(styleTags(row), [])
  assert.ok(matchesStyle(row, ''))
})
test('Проверка копии принимает новые метки, отклоняет неизвестные стили и ссылки на локальные фото', () => {
  const example = sample()
  const row = example.items[0]
  row.fashion = ['casual', 'street']
  row.tones = ['#aa00cc', '#828282']
  assert.deepEqual(validate(structuredClone(example)), example)
  for (const change of [{fashion: ['unknown']}, {tones: ['red']}, {photo: true}, {matte: true}]) {
    const data = structuredClone(example)
    Object.assign(data.items[0], change)
    assert.throws(() => upgrade(data))
  }
})

import { addReaction, candidates, explanation, rankLooks, signature } from '../app/src/main/assets/recommend.js'
import { captions } from '../app/src/main/assets/captions.js'
import { aesthetics } from '../app/src/main/assets/traits.js'

const wardrobe = (...kinds) => ({...blank(), items:kinds.map((kind) => item(kind))})

test('Ограничения подбора исключают стирку, бельё, чужой сезон и скрытые вещи', () => {
  const db = wardrobe('tee','long','shirt','knit','jeans','skirt','socks','underwear','loafer','boot')
  const [tee,long,shirt,knit,jeans,skirt,,,loafer,boot] = db.items
  long.status = 'basket'
  knit.season = 'Зима'
  recordWear(shirt, dateKey(), 18, 'normal')
  const query = { pinned:[skirt.id], excluded:[boot.id], season:'Лето' }
  const pool = candidates(db,query)
  assert.deepEqual(pool.ranked.map(({items}) => items),[[tee,skirt,loafer]])
  for (const pinned of [[shirt.id],[knit.id],[long.id],[boot.id],[jeans.id,skirt.id],['missing']])
    assert.ok(candidates(db,{...query,pinned}).error)
  assert.ok(candidates(db,{...query,tag:'tech'}).error)
  assert.ok(candidates(blank(),{}).error)
})

test('Для маленького шкафа подбор охватывает все допустимые комбинации двух основ', () => {
  const db = wardrobe('tee','shirt','pants','jeans','dress','shoe','boot')
  const [a,b,c,d,e,f,g] = db.items
  const expected = [[a,c],[a,d],[b,c],[b,d],[e]].flatMap((base) => [f,g].map((s) => signature([...base,s])))
  const { ranked } = candidates(db,{})
  assert.deepEqual(ranked.map((r) => signature(r.items)).sort(),expected.sort())
  assert.equal(new Set(rankLooks(ranked).map((r) => r.base)).size,3)
  assert.ok(candidates(db,{pinned:[a.id,e.id]}).error)
  const fixed = candidates(db,{pinned:[e.id,g.id]})
  assert.deepEqual(fixed.ranked.map((r) => r.items),[[e,g]])
})

test('Мороз и осадки ограничивают подбор и дают проверяемое объяснение', () => {
  const warm = wardrobe('tee','shorts','scarf','cap','shoe')
  for (const q of [{season:'Лето'},{weather:{min:28,wet:false,wind:0}}])
    assert.deepEqual(candidates(warm,q).ranked[0].items.map((i) => i.style),['tee','shorts','shoe'])
  const db = wardrobe('tee','knit','jeans','shorts','boot','sandal','down','bag')
  const query = {weather:{min:-4,wind:4,wet:true}}
  const result = candidates(db,query)
  assert.deepEqual(result.ranked[0].items.map((i) => i.style),['knit','jeans','boot','down','bag'])
  assert.match(explanation(result.ranked[0],query,result.coat),/защиту от дождя/)
  assert.ok(candidates(db,{...query,pinned:[db.items[0].id]}).error)
  const noShoes = candidates(wardrobe('knit','jeans'),query)
  assert.match(explanation(noShoes.ranked[0],query,noShoes.coat),/обувь.*верхний слой/)
})

test('Меняются рейтинги с оценкой модели, примером по фото и явной обратной связью', () => {
  const db = wardrobe('tee','tee','jeans')
  const [a,b] = db.items
  const { ranked } = candidates(db,{})
  const fit = new Map([[ranked[0].items,0.1],[ranked[1].items,0.9]])
  assert.equal(rankLooks(ranked,{fit})[0].items[0],b)
  const referenceScores = new Map([[a.id,0.72],[b.id,0.94]])
  assert.equal(rankLooks(ranked,{referenceScores})[0].items[0],b)
  addReaction(db,'wear',ranked[1].items)
  const first = () => rankLooks(candidates(db,{}).ranked)[0].items[0]
  assert.equal(first(),b)
  addReaction(db,'skip',ranked[1].items)
  addReaction(db,'like',ranked[0].items)
  assert.equal(first(),a)
  assert.equal(signature([a,b]),signature([b,a]))
})

test('Оценки стилей и тепла влияют на разные компоненты подбора', () => {
  const db = wardrobe('tee','tee','skirt')
  const [a,b] = db.items
  a.fashion = ['street']
  b.fashion = ['smart']
  db.taste = {votes:{smart:1,street:-1},events:[]}
  assert.equal(rankLooks(candidates(db,{}).ranked)[0].items[0],b)
  delete db.taste
  b.fashion = [...a.fashion]
  b.warmth = 3
  const query = {weather:{min:17,wind:0,wet:false}}
  const order = () => rankLooks(candidates(db,query).ranked)[0].items[0]
  addReaction(db,'cold',[a])
  assert.equal(order(),b)
  addReaction(db,'warm',[b])
  addReaction(db,'warm',[b])
  assert.equal(order(),a)
})

test('История ограничена, переносится с копией и очищается при удалении вещи', () => {
  const db = wardrobe('tee','jeans')
  for (let k=0;k<200;k++) addReaction(db,'shown',db.items)
  assert.equal(db.taste.events.length,180)
  assert.deepEqual(upgrade(structuredClone(db)),db)
  for (const patch of [{action:'unknown'},{ids:['missing']},{ids:[db.items[0].id,db.items[0].id]},{time:null}]) {
    const copy = structuredClone(db)
    Object.assign(copy.taste.events[0],patch)
    assert.throws(() => upgrade(copy))
  }
  removeItem(db,db.items[0].id)
  assert.equal(db.taste.events.length,0)
  assert.doesNotThrow(() => validate(db))
})

test('Словарь FashionCLIP покрывает стили и каждый тип одежды для подбора', () => {
  for (const tag of Object.keys(aesthetics)) assert.ok(captions.includes(tag))
  for (const [type,[,group]] of Object.entries(styles)) {
    if (group === 'Бельё') continue
    for (const hex of palette) assert.ok(captions.includes(type+'/'+colorName(hex)))
  }
})

test('monthly wear counts days, filters dates and weighs activity against individual limits', () => {
  const a = item('shirt'), b = item('pants'), c = item('tee')
  a.limit = 10
  b.limit = 4
  recordWear(a, '2025-01-03', 1, 'normal')
  recordWear(a, '2025-01-03', 1, 'normal')
  recordWear(a, '2025-01-05', 1, 'normal')
  recordWear(b, '2025-01-03', 1, 'sport')
  recordWear(c, '2024-12-31', 12, 'sport')
  a.washes.push('2025-01-08', '2025-02-01')
  const report = monthlyWear([a, b, c], '2025-01')
  assert.equal(report.days, 2)
  assert.equal(report.washes, 1)
  assert.deepEqual(report.used.map(r => r.count), [2, 1])
  assert.deepEqual(report.unused, [c])
  assert.equal(report.highest.item, b)
  assert.equal(report.highest.ratio, 0.625)
  b.limit = 0
  assert.equal(monthlyWear([b], '2025-01').highest, null)
  assert.equal(monthlyWear([a], '2025-02').days, 0)
})
