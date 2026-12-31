import { styles } from './art.js'
import { available } from './model.js'
import { climate, fitsWeather } from './weather.js'
import { styleTags, colorName, aesthetics } from './traits.js'

export const occasions = {
  any: 'На каждый день', study: 'Учёба', walk: 'Прогулка', business: 'Деловая встреча',
  active: 'Активный отдых', evening: 'Вечер',
}
const occasionTags = {
  any: [], study: ['smart','preppy','casual'], walk: ['street','casual','outdoor'],
  business: ['formal','smart','classic'], active: ['sport','outdoor','tech'],
  evening: ['y2k','grunge','classic','smart','minimal'],
}
const neutral = new Set(['Белый','Чёрный','Серый','Графитовый','Бежевый','Тёмно-синий'])
const baseSlots = ['Верх','Низ','Платья']
const slot = (i) => styles[i.style][1]
const average = (xs) => xs.length ? xs.reduce((sum,v) => sum + v, 0) / xs.length : 0
const clamp01 = (v) => Math.min(1,Math.max(0,v))
export const signature = (items) => items.map((i) => i.id).sort().join('/')

export function addReaction(db, action, items) {
  const profile = db.taste || { votes:{}, events:[] }
  const ids = items.map((i) => i.id)
  const event = { action, ids, time: Date.now() }
  db.taste = { ...profile, events: profile.events.concat(event).slice(-180) }
}

function preferences(db) {
  const taste = db.taste || { votes:{}, events:[] }
  const tags = { ...taste.votes }, items = new Map(), combos = new Map()
  const byId = new Map(db.items.map((row) => [row.id, row]))
  let heat = 0
  for (const event of taste.events) {
    const age = Math.max(0,Date.now()-event.time) / 86400000
    const weight = Math.pow(0.5,age / 60)
    if (event.action === 'warm' || event.action === 'cold') {
      heat += weight * (event.action === 'warm' ? -1 : 1)
      continue
    }
    const value = { like:1.6, wear:2, save:1.2, skip:-1.6, replace:-0.8, shown:-0.08 }[event.action] * weight
    const key = [...event.ids].sort().join('/')
    combos.set(key,(combos.get(key) || 0) + value)
    if (event.action === 'shown') continue
    for (const id of event.ids) {
      const row = byId.get(id)
      if (!row) continue
      items.set(id,(items.get(id) || 0) + value)
      for (const tag of styleTags(row)) tags[tag] = (tags[tag] || 0) + value / event.ids.length
    }
  }
  return { tags, items, combos, heat:Math.sign(heat) * Math.min(Math.abs(heat)/2,1) }
}

function describe(item, query, profile, targets) {
  const tags = styleTags(item), event = occasionTags[query.occasion] || []
  const style = query.tag ? Number(tags.includes(query.tag)) : 0.6
  const context = event.length ? Number(event.some((t) => tags.includes(t))) : 0.6
  const taste = average(tags.map((t) => profile.tags[t] || 0)) + (profile.items.get(item.id) || 0)
  const personal = clamp01(0.5 + 0.42*Math.tanh(taste/2) + (item.fav ? 0.1 : 0))
  const target = targets[slot(item)]
  let comfort = target ? 1 - 0.38 * Math.abs(item.warmth - target - profile.heat) : 0.7
  if (query.weather?.wet && ['Обувь','Верхняя одежда'].includes(slot(item)) && !item.waterproof)
    comfort *= 0.45
  const novelty = 1 / (1 + item.sessions.length * 0.2)
  const relevance = query.tag && event.length ? 0.65*style + 0.35*context : query.tag ? style : context
  const priority = 0.45*relevance + 0.25*personal + 0.2*comfort + 0.1*novelty
  return { item, tags, personal, comfort, novelty, relevance, priority, color:colorName(item.color) }
}

function compatibility(rows) {
  const pairs = []
  for (const [k, a] of rows.entries()) {
    for (const b of rows.slice(k+1)) {
      const close = a.tags.some((t) => b.tags.includes(t))
      const mix = a.color === b.color || neutral.has(a.color) || neutral.has(b.color)
      pairs.push(0.2 + 0.45*Number(close) + 0.35*Number(mix))
    }
  }
  return pairs.length ? average(pairs) : 0.6
}

function scoreBase(rows, profile) {
  const items = rows.map((r) => r.item)
  const affinity = profile.combos.get(signature(items)) || 0
  const personal = clamp01(average(rows.map((r) => r.personal)) + 0.22*Math.tanh(affinity))
  const context = 0.25*average(rows.map((r) => r.relevance)) + 0.20*personal +
    0.10*average(rows.map((r) => r.comfort)) + 0.05*average(rows.map((r) => r.novelty))
  const match = compatibility(rows)
  return { items, context, match, score:context + 0.4*match }
}

export function candidates(db, query) {
  const pinned = new Set(query.pinned || []), hidden = new Set(query.excluded || [])
  const targets = query.weather ? climate(query.weather) : {}
  const profile = preferences(db)
  const choices = new Map(), locks = new Map()
  for (const i of db.items) {
    const group = slot(i)
    if (group === 'Бельё' || hidden.has(i.id) || !available(i,query.season) ||
        (query.season === 'Лето' && group === 'Аксессуары' && i.warmth >= 4) ||
        !fitsWeather(i,query.weather,targets)) continue
    const row = describe(i,query,profile,targets)
    if (!choices.has(group)) choices.set(group,[])
    choices.get(group).push(row)
    if (pinned.has(i.id)) {
      if (locks.has(group)) return { error:'Оставьте одну закреплённую вещь в каждой категории.' }
      locks.set(group,row)
    }
  }
  if (locks.size !== pinned.size)
    return { error:'Закреплённая вещь недоступна. Проверьте сезон, погоду, стирку и исключения.' }
  if (locks.has('Платья') && (locks.has('Верх') || locks.has('Низ')))
    return { error:'Закрепите платье или верх с низом.' }
  const groups = []
  if (!locks.has('Платья') && choices.has('Верх') && choices.has('Низ')) groups.push(['Верх','Низ'])
  if (!locks.has('Верх') && !locks.has('Низ') && choices.has('Платья')) groups.push(['Платья'])
  if (!groups.length) return { error:'Нужны чистые верх и низ или платье. Проверьте фильтры, сезон и погоду.' }
  const coat = targets['Верхняя одежда'] || (!query.weather && ['Зима','Осень'].includes(query.season))
  const options = (group) => locks.has(group) ? [locks.get(group)] :
    (choices.get(group) || []).sort((a,b) => b.priority-a.priority).slice(0,8)
  const ranked = []
  for (const base of groups) {
    const slots = [...base]
    if (choices.has('Обувь')) slots.push('Обувь')
    if ((coat || locks.has('Верхняя одежда')) && choices.has('Верхняя одежда')) slots.push('Верхняя одежда')
    if (choices.has('Аксессуары')) slots.push('Аксессуары')
    let beam = [[]]
    for (const group of slots) {
      const pool = options(group)
      const next = beam.flatMap((rows) => pool.map((row) => rows.concat(row)))
      beam = next.map((rows) => ({ rows, value:scoreBase(rows,profile).score }))
        .sort((a,b) => b.value-a.value).slice(0,40).map((entry) => entry.rows)
    }
    for (const rows of beam) {
      if (query.tag && !rows.some((r) => r.tags.includes(query.tag))) continue
      ranked.push(scoreBase(rows,profile))
    }
  }
  if (!ranked.length) return { error:'С этим стилем комплект не складывается. Выберите другой стиль или «Любой».' }
  return { ranked, coat:!!coat }
}

function scaled(values) {
  if (!values.size) return new Map()
  const low = Math.min(...values.values()), high = Math.max(...values.values())
  return new Map([...values].map(([key,v]) => [key, high-low < 0.0001 ? 0.5 : (v-low)/(high-low)]))
}

export function rankLooks(ranked, signals = {}, limit = 3) {
  // Image-image and text-image cosines have different ranges.
  const reference = scaled(signals.referenceScores || new Map())
  for (const [id,value] of scaled(signals.referenceText || new Map())) reference.set(id, value)
  const visual = scaled(signals.visualStyle || new Map())
  const pool = ranked.map((entry) => {
    const { items, match, context } = entry
    const fit = signals.fit?.get(items)
    const similarity = average(items.map((i) => reference.get(i.id) ?? 0.5))
    const style = average(items.map((i) => visual.get(i.id) ?? 0.5))
    let score = context + 0.4 * (fit ?? match)
    if (visual.size) score += 0.12 * (style-0.5)
    if (reference.size) score = 0.65*score + 0.35*similarity
    const base = signature(items.filter((i) => baseSlots.includes(slot(i))))
    return { ...entry, score, fit, similarity, base }
  })
  const results = []
  while (pool.length && results.length < limit) {
    for (const option of pool) {
      const overlap = Math.max(0,...results.map((used) =>
        used.items.filter((item) => option.items.includes(item)).length / option.items.length))
      option.adjusted = option.score - overlap*0.18
    }
    pool.sort((a,b) => b.adjusted - a.adjusted)
    const next = pool.find((entry) => !results.some((r) => r.base === entry.base)) || pool[0]
    results.push(next)
    pool.splice(pool.indexOf(next),1)
  }
  return results
}

export function explanation(entry, query, coat) {
  const rows = entry.items
  const reasons = []
  if (query.tag && rows.some((i) => styleTags(i).includes(query.tag))) reasons.push(aesthetics[query.tag])
  const requested = occasionTags[query.occasion] || []
  if (requested.length && rows.some((i) => styleTags(i).some((t) => requested.includes(t))))
    reasons.push(occasions[query.occasion])
  if (rows.some((i) => i.fav)) reasons.push('Есть избранные вещи')
  if (query.weather) reasons.push('По ощущениям ' + Math.round(query.weather.min) + '°')
  if (!rows.some((i) => slot(i) === 'Обувь')) reasons.push('Добавьте подходящую обувь')
  if (coat && !rows.some((i) => slot(i) === 'Верхняя одежда')) reasons.push('Нужен верхний слой')
  if (query.weather?.wet && rows.some((i) => ['Обувь','Верхняя одежда'].includes(slot(i)) && !i.waterproof))
    reasons.push('Проверьте защиту от дождя')
  if (rows.every((i) => !i.sessions.length)) reasons.push('Ещё не носили эти вещи')
  if (!reasons.length && rows.some((i) => neutral.has(colorName(i.color)))) reasons.push('Нейтральные оттенки')
  return reasons.join(' · ')
}
