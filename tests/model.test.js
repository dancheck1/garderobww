import test from 'node:test'
import assert from 'node:assert/strict'
import {
  sample,
  blank,
  validate,
  item,
  look,
  removeLook,
  removeItem,
  suggest,
  dateKey,
  toggleWear,
  since,
  due,
  changeStatus,
} from '../app/src/main/assets/model.js'
import { styles, palette, drawing } from '../app/src/main/assets/art.js'

test('Демо и пустой гардероб переживают экспорт', () => {
  for (const data of [blank(), sample()]) assert.deepEqual(validate(JSON.parse(JSON.stringify(data))), data)
})
test('Одна отметка в день, повторное нажатие отменяет её', () => {
  const i = item('tee', palette[1])
  toggleWear(i, dateKey())
  assert.equal(since(i), 1)
  toggleWear(i, dateKey())
  assert.equal(since(i), 0)
  assert.throws(() => toggleWear(i, '2999-01-01'))
})
test('Подсказка не меняет статус, отмена корзины не сбрасывает счётчик', () => {
  const i = item('shirt', palette[0])
  toggleWear(i, '2023-02-01')
  toggleWear(i, '2023-01-01')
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
  toggleWear(i, '2023-03-01')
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
  toggleWear(used, '2023-02-01')
  assert.deepEqual(suggest([spring, autumn, used], 'Весна'), [spring.id])
  assert.deepEqual(suggest([spring, autumn], 'Осень'), [autumn.id])
  assert.deepEqual(suggest([spring, autumn], 'Лето'), [])
})
