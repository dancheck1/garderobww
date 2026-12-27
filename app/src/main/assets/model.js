import { styles, palette } from './art.js'
export const id = () => crypto.randomUUID()
export function dateKey(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export function blank() {
  return { version: 1, demo: false, items: [], looks: [], plans: {}, boards: [], wishes: [] }
}
export function item(style, color, name = styles[style][0]) {
  return {
    id: id(),
    name,
    style,
    color,
    brand: '',
    size: '',
    material: '',
    season: 'Любой',
    price: 0,
    notes: '',
    limit: ['tee', 'shirt'].includes(style) ? 2 : 0,
    worn: [],
    washes: [],
    status: 'clean',
    fav: false,
    stripe: false,
    photo: '',
    cut: '',
    view: 'shape',
  }
}
export const lastWash = (i) => i.washes.at(-1) || ''
export const since = (i) => i.worn.filter((d) => d > lastWash(i)).length
export const due = (i) => !!i.limit && since(i) >= i.limit
export function toggleWear(i, day) {
  if (day > dateKey()) throw Error('Для будущих дат запланируйте образ')
  if (i.worn.includes(day)) i.worn = i.worn.filter((d) => day !== d)
  else i.worn.push(day)
  i.worn.sort()
}
export function changeStatus(i, status) {
  if (status === 'washed') {
    if (!i.washes.includes(dateKey())) i.washes.push(dateKey())
    status = 'clean'
  }
  i.status = status
}
export function sample() {
  const db = blank()
  db.demo = true
  const days = (n) => {
    let d = new Date()
    d.setDate(d.getDate() - n)
    return dateKey(d)
  }
  db.items = [
    ['tee', 0, 'Белая футболка'],
    ['shirt', 8, 'Голубая рубашка'],
    ['knit', 0, 'Джемпер в полоску'],
    ['jacket', 6, 'Куртка цвета хаки'],
    ['jeans', 9, 'Джинсы прямые'],
    ['pants', 1, 'Льняные брюки'],
    ['skirt', 13, 'Юбка плиссе'],
    ['shorts', 7, 'Шорты'],
    ['shoe', 0, 'Кеды'],
    ['bag', 2, 'Кожаная сумка'],
    ['boot', 13, 'Ботинки'],
    ['hat', 7, 'Кепка'],
  ].map(([style, p, n], idx) => {
    let i = item(style, palette[p], n)
    i.size = [8, 10].includes(idx) ? '40' : 'M'
    i.material = [
      '100% хлопок',
      '75% хлопок, 25% лён',
      'Шерсть',
      'Хлопок',
      '98% хлопок, 2% эластан',
      'Лён',
      'Вискоза',
      'Хлопок',
      'Текстиль',
      'Кожа',
      'Кожа',
      'Хлопок',
    ][idx]
    i.stripe = idx === 2
    i.worn = idx % 3 === 0 ? [] : [days(idx + 4), days(idx % 4)]
    if (idx === 1 || idx === 7) i.status = 'basket'
    return i
  })
  db.looks = [
    look(
      'На прогулку',
      [0, 4, 8, 11].map((k) => db.items[k].id),
    ),
    look(
      'В город',
      [2, 5, 9, 10].map((k) => db.items[k].id),
    ),
  ]
  return db
}
export function look(name, ids) {
  return {
    id: id(),
    name,
    parts: ids.map((id, k) => ({
      id,
      x: k % 2 ? 73 : 27,
      y: ((Math.floor(k / 2) * 45) % 88) + 25,
      w: 42,
      a: 0,
    })),
  }
}
export function suggest(items, season = 'Любой') {
  const eligible = items.filter(
    (i) => i.status === 'clean' && (season === 'Любой' || i.season === 'Любой' || i.season === season),
  )
  const pick = (cats) => {
    let options = eligible.filter((i) => cats.includes(styles[i.style][1]))
    const fresh = options.filter((i) => !due(i))
    if (fresh.length) options = fresh
    // Prefer little-worn items without excluding favourites.
    if (Math.random() < 0.6)
      options = options.sort((a, b) => a.worn.length - b.worn.length).slice(0, Math.ceil(options.length / 2))
    return options[Math.floor(Math.random() * options.length)]
  }
  let top = pick(['Верх']),
    bottom = pick(['Низ']),
    dress = pick(['Платья'])
  let base = dress && (!top || !bottom || Math.random() < 0.35) ? [dress] : [top, bottom]
  const outer = pick(['Верхняя одежда'])
  const extra = ['Зима', 'Осень'].includes(season) || !base.some(Boolean) ? outer : undefined
  return [...base, pick(['Обувь']), extra || pick(['Аксессуары'])].filter(Boolean).map((i) => i.id)
}
export function removeLook(db, key) {
  db.looks = db.looks.filter((l) => l.id !== key)
  for (const [d, ref] of Object.entries(db.plans)) if (ref === key) delete db.plans[d]
  for (const b of db.boards) b.looks = b.looks.filter((k) => k !== key)
}
export function removeItem(db, key) {
  db.items = db.items.filter((i) => i.id !== key)
  for (const l of [...db.looks]) {
    l.parts = l.parts.filter((p) => p.id !== key)
    if (!l.parts.length) removeLook(db, l.id)
  }
  for (const b of db.boards) {
    b.items = b.items.filter((k) => k !== key)
    if (b.packed) b.packed = b.packed.filter((k) => k !== key)
  }
}
export function validate(data) {
  const assert = (x) => {
    if (!x) throw Error('Не удалось прочитать копию гардероба')
  }
  const string = (x) => typeof x === 'string'
  const list = (xs) => Array.isArray(xs) && xs.every(string)
  const date = (d) => string(d) && /^\d{4}-\d{2}-\d{2}$/.test(d) && dateKey(new Date(d + 'T12:00')) === d
  const image = (x) =>
    x === '' || (string(x) && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(x))
  assert(
    data?.version === 1 &&
      typeof data.demo === 'boolean' &&
      data.plans &&
      Object.getPrototypeOf(data.plans) === Object.prototype,
  )
  const seen = new Set()
  for (const rows of [data.items, data.looks, data.boards, data.wishes]) {
    assert(Array.isArray(rows))
    for (const i of rows) {
      assert(string(i.id) && /^[a-f0-9-]{36}$/.test(i.id) && !seen.has(i.id) && string(i.name))
      seen.add(i.id)
    }
  }
  for (const i of data.items) {
    assert(
      Object.hasOwn(styles, i.style) &&
        /^#[0-9a-f]{6}$/i.test(i.color) &&
        ['clean', 'basket', 'washing'].includes(i.status),
    )
    assert(
      [i.notes, i.brand, i.size, i.material, i.season].every(string) &&
        [i.price, i.limit].every((x) => Number.isFinite(x) && x >= 0),
    )
    assert(image(i.photo) && image(i.cut) && ['photo', 'shape', 'cut'].includes(i.view))
    for (const ds of [i.worn, i.washes]) assert(list(ds) && ds.every(date) && new Set(ds).size === ds.length)
  }
  const hasItem = (k) => data.items.some((i) => i.id === k),
    hasLook = (k) => data.looks.some((i) => i.id === k)
  for (const l of data.looks) {
    assert(
      Array.isArray(l.parts) &&
        l.parts.length &&
        l.parts.every(
          (p) => hasItem(p.id) && [p.x, p.y, p.w, p.a].every((n) => Number.isFinite(n) && Math.abs(n) <= 360),
        ),
    )
  }
  for (const [d, k] of Object.entries(data.plans)) assert(date(d) && hasLook(k))
  for (const b of data.boards)
    assert(
      (b.packed === undefined || list(b.packed)) &&
        list(b.items) &&
        b.items.every(hasItem) &&
        list(b.looks) &&
        b.looks.every(hasLook) &&
        image(b.photo) &&
        string(b.notes),
    )
  for (const w of data.wishes) assert(string(w.notes))
  return data
}
