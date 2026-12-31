import { styles, palette } from './art.js'
import { aesthetics } from './traits.js'
export const id = () => crypto.randomUUID()
export function dateKey(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export function blank() {
  return { version: 2, items: [], looks: [], plans: {}, boards: [], wishes: [] }
}
export const shelfName = (i) => i.customType || styles[i.style][2]
export function item(style, color = palette[0], name = styles[style][0]) {
  return {
    id: id(),
    name,
    style,
    color,
    customType: '',
    size: '',
    material: '',
    season: 'Любой',
    price: 0,
    notes: '',
    limit: styles[style][3],
    warmth: styles[style][4],
    waterproof: false,
    worn: [],
    sessions: [],
    washes: [],
    status: 'clean',
    fav: false,
    stripe: false,
    photo: '',
    cut: '',
    view: 'shape',
  }
}
export const activity = {
  low: ['Спокойно', 0.65],
  normal: ['Обычно', 1],
  high: ['Активно', 1.6],
  sport: ['Спорт', 2.5],
}
export const lastWash = (i) => i.washes.at(-1) || ''
export const currentSessions = (i) => i.sessions.filter((s) => !s.washed && s.day >= lastWash(i))
export const since = (i) => currentSessions(i).length
export const loadHours = (i) => currentSessions(i).reduce((sum, s) => sum + s.hours * activity[s.level][1], 0)
export const due = (i) => !!i.limit && loadHours(i) >= i.limit
export function recordWear(i, day, hours, level, ref) {
  if (!validDay(day) || day > dateKey()) throw Error('Для будущих дат запланируйте образ')
  if (!Number.isFinite(hours) || hours < 0.25 || hours > 24 || !Object.hasOwn(activity, level))
    throw Error('Укажите длительность от 15 минут до суток')
  const old = ref && i.sessions.find((s) => s.id === ref)
  const duration = i.sessions.filter((s) => s.day === day && s !== old).reduce((a, s) => a + s.hours, 0)
  if (duration + hours > 24) throw Error('У вещи уже есть отметки. За сутки можно указать до 24 часов.')
  const row = {
    id: old?.id || id(),
    day,
    hours,
    level,
    washed: day < lastWash(i) || (day === old?.day && !!old.washed),
  }
  if (old) Object.assign(old, row, { estimated: false })
  else i.sessions.push(row)
  syncDays(i)
}
function syncDays(i) {
  i.sessions.sort((a, b) => a.day.localeCompare(b.day))
  i.worn = [...new Set(i.sessions.map((s) => s.day))]
}
export function removeWear(i, ref) {
  i.sessions = i.sessions.filter((s) => s.id !== ref)
  syncDays(i)
}
export function changeStatus(i, status) {
  if (status === 'washed') {
    i.washes.push(dateKey())
    for (const s of i.sessions) s.washed = true
    status = 'clean'
  }
  i.status = status
}
function validDay(d) {
  return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && dateKey(new Date(d + 'T12:00')) === d
}
export function upgrade(db, stored = false) {
  if (db?.version !== 1) return validate(db, stored)
  // Only v1's built-in example had demo=true. Preserve user-created boards and wish lists.
  if (db.demo === true) {
    // A user could have replaced the picture on an example in v1.
    for (const i of db.items) {
      if (!i.photo && !i.cut) removeItem(db, i.id)
    }
  }
  for (const i of db.items) {
    i.sessions = i.worn.map((day) => ({
      id: id(),
      day,
      hours: 8,
      level: 'normal',
      washed: day <= lastWash(i),
      estimated: true,
    }))
    i.limit = i.limit * 8
    i.warmth = styles[i.style][4]
    i.waterproof = false
    i.customType = ''
    delete i.brand
  }
  delete db.demo
  db.version = 2
  return validate(db, stored)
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
export function available(i, season = 'Любой') {
  return i.status === 'clean' && !due(i) &&
    (season === 'Любой' || i.season === 'Любой' || i.season === season)
}
export function hasBase(items) {
  const groups = new Set(items.map((i) => styles[i.style][1]))
  return groups.has('Платья') || (groups.has('Верх') && groups.has('Низ'))
}
export function suggest(items, season = 'Любой') {
  const eligible = items.filter((i) => available(i, season))
  if (!hasBase(eligible)) return []
  function pick(group) {
    let choices = eligible.filter((i) => styles[i.style][1] === group)
    if (choices.length > 1 && Math.random() < 0.6)
      choices = choices.sort((a, b) => a.worn.length - b.worn.length).slice(0, Math.ceil(choices.length / 2))
    return choices[Math.floor(Math.random() * choices.length)]
  }
  const top = pick('Верх'), bottom = pick('Низ'), dress = pick('Платья')
  const base = dress && (!top || !bottom || Math.random() < 0.35) ? [dress] : [top, bottom]
  const outer = ['Зима', 'Осень'].includes(season) && pick('Верхняя одежда')
  return [...base, pick('Обувь'), outer || pick('Аксессуары')].filter(Boolean).map((i) => i.id)
}
export function removeLook(db, key) {
  db.looks = db.looks.filter((l) => l.id !== key)
  for (const [d, ref] of Object.entries(db.plans)) if (ref === key) delete db.plans[d]
  for (const b of db.boards) b.looks = b.looks.filter((k) => k !== key)
}
export function removeItem(db, key) {
  db.items = db.items.filter((i) => i.id !== key)
  if (db.taste) db.taste = { ...db.taste, events:db.taste.events.filter((e) => !e.ids.includes(key)) }
  for (const l of [...db.looks]) {
    l.parts = l.parts.filter((p) => p.id !== key)
    if (!l.parts.length) removeLook(db, l.id)
  }
  for (const b of db.boards) {
    b.items = b.items.filter((k) => k !== key)
    if (b.packed) b.packed = b.packed.filter((k) => k !== key)
  }
}
export function validate(data, stored = false) {
  const assert = (x) => {
    if (!x) throw Error('Не удалось прочитать копию гардероба')
  }
  const string = (x) => typeof x === 'string'
  const list = (xs) => Array.isArray(xs) && xs.every(string)
  const date = (d) => string(d) && /^\d{4}-\d{2}-\d{2}$/.test(d) && dateKey(new Date(d + 'T12:00')) === d
  const image = (x) =>
    (stored && x === true) || x === '' || (string(x) && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(x))
  assert(data?.version === 2 && data.plans && Object.getPrototypeOf(data.plans) === Object.prototype)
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
      string(i.style) &&
        Object.hasOwn(styles, i.style) &&
        string(i.color) &&
        /^#[0-9a-f]{6}$/i.test(i.color) &&
        ['clean', 'basket', 'washing'].includes(i.status),
    )
    assert(
      [i.notes, i.customType, i.size, i.material, i.season].every(string) &&
        [i.price, i.limit].every((x) => Number.isFinite(x) && x >= 0),
    )
    assert(
      image(i.photo) && image(i.cut) && image(i.matte ?? '') && image(i.backCut ?? '') && ['photo', 'shape', 'cut'].includes(i.view),
    )
    for (const ds of [i.worn, i.washes]) assert(list(ds) && ds.every(date))
    if (i.silhouette !== undefined)
      assert(['','slim','regular','relaxed','oversize'].includes(i.silhouette))
    if (i.fashion !== undefined)
      assert(list(i.fashion) && new Set(i.fashion).size === i.fashion.length &&
        i.fashion.every((tag) => Object.hasOwn(aesthetics, tag)))
    if (i.tones !== undefined)
      assert(list(i.tones) && i.tones.length <= 3 && i.tones.every((c) => /^#[0-9a-f]{6}$/i.test(c)))
    assert(typeof i.waterproof === 'boolean' && Number.isInteger(i.warmth) && i.warmth >= 1 && i.warmth <= 5)
    assert(Array.isArray(i.sessions))
    for (const s of i.sessions) {
      assert(
        string(s.id) &&
          /^[a-f0-9-]{36}$/.test(s.id) &&
          !seen.has(s.id) &&
          date(s.day) &&
          Number.isFinite(s.hours) &&
          s.hours >= 0.25 &&
          s.hours <= 24 &&
          string(s.level) &&
          Object.hasOwn(activity, s.level) &&
          typeof s.washed === 'boolean',
      )
      seen.add(s.id)
    }
    delete i.brand
    syncDays(i)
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
  if (data.taste !== undefined) {
    const { votes, events } = data.taste
    assert(votes && Object.getPrototypeOf(votes) === Object.prototype)
    for (const [key, value] of Object.entries(votes))
      assert(Object.hasOwn(aesthetics,key) && [-1,1].includes(value))
    if (data.taste.photoVotes !== undefined) {
      const photos = data.taste.photoVotes
      assert(photos && Object.getPrototypeOf(photos)===Object.prototype)
      for (const [k,v] of Object.entries(photos)) assert(Object.hasOwn(votes,k) && votes[k]===v)
    }
    assert(Array.isArray(events) && events.length <= 180)
    for (const e of events) {
      assert(['shown','like','wear','save','replace','skip','warm','cold'].includes(e.action))
      assert(Number.isFinite(e.time) && list(e.ids) && e.ids.length > 0 && e.ids.length <= 5)
      assert(new Set(e.ids).size === e.ids.length && e.ids.every(hasItem))
    }
  }
  return data
}

// Count calendar days once, even when a garment was worn twice on the same day.
export function monthlyWear(items, month) {
  const days = new Set(), used = [], unused = []
  let washes = 0, highest = null
  for (const item of items) {
    const sessions = item.sessions.filter((s) => s.day.startsWith(month + '-'))
    washes += item.washes.filter((d) => d.startsWith(month + '-')).length
    if (!sessions.length) {
      unused.push(item)
      continue
    }
    const dates = new Set(sessions.map((s) => s.day))
    for (const date of dates) days.add(date)
    used.push({ item, count: dates.size })
    if (!item.limit) continue
    const hours = sessions.reduce((sum, s) => sum + s.hours * activity[s.level][1], 0)
    const ratio = hours / item.limit
    if (!highest || ratio > highest.ratio) highest = { item, ratio }
  }
  used.sort((a, b) => b.count - a.count)
  return { days: days.size, used, unused, washes, highest }
}
