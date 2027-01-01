import { personalPatterns, patternScore, silhouettes } from './patterns.js'
import { styles } from './art.js'
import { available } from './model.js'
import { climate, fitsWeather } from './weather.js'
import { styleTags, colorName, rgbOf, aesthetics } from './traits.js'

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

function bumpSeen(map,key,weight) { map.set(key,(map.get(key)||0)+weight) }

function preferences(db) {
  const taste = db.taste || { votes:{}, events:[] }
  const tags = { ...taste.votes }, items = new Map(), combos = new Map()
  const byId = new Map(db.items.map((row) => [row.id, row]))
  const patterns = personalPatterns(taste), seen = new Map(), shown = new Map()
  const recentBases=new Map()
  // Rotating a bag or shoes alone should not count as a fresh outfit.
  // Limit this effect to the most recent suggestions, not the whole journal.
  for(const event of taste.events.filter(e=>e.action==='shown'||e.action==='skip').slice(-12)){
    const parts=event.ids.map(id=>byId.get(id)).filter(i=>i&&baseSlots.includes(slot(i)))
    if(!parts.length)continue
    const age=Math.max(0,Date.now()-event.time)/86400000
    bumpSeen(recentBases,signature(parts),(event.action==='skip'?2:1)*Math.pow(.5,age/3))
  }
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
    if (event.action === 'shown' || event.action === 'wear') {
      bumpSeen(seen,key,weight)
      for (const id of event.ids) bumpSeen(shown,id,weight)
    }
    if (event.action === 'shown') continue
    patterns.learn(event.ids.map((id)=>byId.get(id)).filter(Boolean),value)
    for (const id of event.ids) {
      const row = byId.get(id)
      if (!row) continue
      items.set(id,(items.get(id) || 0) + value)
      for (const tag of styleTags(row)) tags[tag] = (tags[tag] || 0) + value / event.ids.length
    }
  }
  return { tags, items, combos, patterns, seen, shown, recentBases, heat:Math.sign(heat) * Math.min(Math.abs(heat)/2,1) }
}

function paletteFeatures(item){
  const [r,g,b]=rgbOf(item.color)
  const hi=Math.max(r,g,b),delta=hi-Math.min(r,g,b)
  const hue=!delta?0:hi===r?(g-b)/delta:hi===g?2+(b-r)/delta:4+(r-g)/delta
  return {hue:(hue+6)%6,muted:delta<38||hi<72,
    material:(item.material||'').trim().toLowerCase()}
}

function describe(item, query, profile, targets) {
  const tags = styleTags(item), event = occasionTags[query.occasion] || []
  const style = query.tag ? Number(tags.includes(query.tag)) : 0.6
  const context = event.length ? Number(event.some((t) => tags.includes(t))) : 0.6
  const taste = average(tags.map((t) => profile.tags[t] || 0)) + (profile.items.get(item.id) || 0)
  const features = profile.patterns.feature(item)
  const personal = clamp01(0.5 + 0.33*Math.tanh(taste/2) + .29*features.preference + (item.fav ? 0.1 : 0))
  const target = targets[slot(item)]
  let comfort = target ? 1 - 0.38 * Math.abs(item.warmth - target - profile.heat) : 0.7
  if (query.weather?.wet && ['Обувь','Верхняя одежда'].includes(slot(item)) && !item.waterproof)
    comfort *= 0.45
  const explore = query.mode==='explore'
  const rarity = 1 / (1 + item.sessions.length * .25 + (profile.shown.get(item.id)||0)*.6)
  // Explore styles without a verdict. Explicitly rejected styles get no bonus.
  const unfamiliar = tags.some(tag=>profile.tags[tag]<0) ? 0 :
    average(tags.map(tag=>1/(1+Math.abs(profile.tags[tag]||0))))
  const novelty = explore ? .66*rarity + .34*unfamiliar : rarity
  const relevance = query.tag && event.length ? 0.65*style + 0.35*context : query.tag ? style : context
  const reference = query.referenceHints?.get(item.id)
  const priority = .43*relevance + (explore ? .10:.27)*personal + .19*comfort +
    (explore ? .28:.06)*novelty + .38*(reference??.5)
  return { item, tags, personal, comfort, novelty, relevance, priority, ...features, ...paletteFeatures(item), reference }
}

function pairEvidence(a,b,profile) {
  let map = profile.memo.get(a)
  if (!map) profile.memo.set(a,map=new Map())
  if (map.has(b)) return map.get(b)
  const close = a.tags.some((t) => b.tags.includes(t))
  const distance=Math.abs(a.hue-b.hue)
  const gap=Math.min(distance,6-distance)
  const mix=a.muted||b.muted||neutral.has(a.color)||neutral.has(b.color)?1:
    gap<.78?.95:gap>2.65?.75:.27
  const rule = .2 + .45*Number(close) + .35*mix
  const pattern = patternScore(a,b,profile.tag)
  let match = pattern==null ? rule : .24*rule + .76*pattern
  if(a.material&&a.material===b.material&&close)match+=.035
  if(b.group==='Верхняя одежда'&&(a.group==='Верх'||a.group==='Платья')){
    if(b.shape==='slim'&&(a.shape==='oversize'||a.shape==='relaxed'))match-=.24
    if(b.shape==='slim'&&/флис|толст|пух|fleece/.test(a.material))match-=.11
  }
  match=clamp01(match)
  const pair = { match, pattern, preference:profile.patterns.pair(a,b) }
  map.set(b,pair)
  return pair
}

function scoreBase(rows, profile) {
  const items = rows.map((r) => r.item)
  const key = signature(items)
  const affinity = profile.combos.get(key) || 0
  const pairs = []
  for (let k=1;k<rows.length;k++)
    for (let i=0;i<k;i++) pairs.push(pairEvidence(rows[i],rows[k],profile))
  const pattern = pairs.find((p)=>p.pattern!=null)?.pattern
  const match = pairs.length ? average(pairs.map((p)=>p.match)) : .6
  const paired = average(pairs.map((p)=>p.preference))
  // Keep the exact choice meaningful even when all constituent features saturated.
  const personal = .62*average(rows.map((r)=>r.personal)) + .19 + .13*Math.tanh(affinity) + .06*paired
  const mode = profile.mode
  const explore = mode==='explore'
  const core=signature(items.filter(i=>baseSlots.includes(slot(i))))
  const repeats=profile.recentBases.get(core)||0
  const fresh = 1 / (1 + 4*(profile.seen.get(key)||0)+2*repeats)
  const penalty=(explore?.115:.052)*repeats/(1+repeats)
  const novelty = .45*average(rows.map((r)=>r.novelty)) + .55*fresh
  const context = .24*average(rows.map((r)=>r.relevance)) + .10*average(rows.map((r)=>r.comfort)) +
    (explore ? .09*personal + .17*novelty : .23*personal + .03*novelty) - penalty
  const hints = rows.filter(r=>r.reference!=null)
  const photoHint = hints.length ? average(hints.map(r=>r.reference)) : .5
  const tone = rows.find(r=>r.tone>.38)?.color
  const shape = rows.find(r=>r.shapeVote>.38)?.shape
  return { items, core, context, match, pattern, paired, tone, shape, mode, fresh, photoHint,
    score:context + .4*match + .29*(photoHint-.5) }
}

// Preserve strong alternatives before extending the beam with accessories.
// Otherwise 40 variants of one outfit can crowd out all other bases.
function shortlist(rows){
  rows.sort((a,b)=>b.score-a.score)
  if(rows.length<=40)return rows
  const chosen=rows.slice(0,24), bases=new Set(chosen.map(r=>r.core)),rest=[]
  for(let i=24;i<rows.length&&chosen.length<40;i++){
    const row=rows[i]
    if(bases.has(row.core))rest.push(row)
    else {bases.add(row.core);chosen.push(row)}
  }
  return chosen.concat(rest.slice(0,40-chosen.length))
}

export function candidates(db, query) {
  const pinned = new Set(query.pinned || []), hidden = new Set(query.excluded || [])
  const targets = query.weather ? climate(query.weather) : {}
  const profile = { ...preferences(db), memo:new Map(), tag:query.tag, mode:query.mode }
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
    let beam=[[]]
    for(const group of slots){
      const pool=options(group),last=group===slots.at(-1),next=[]
      for(const rows of beam)for(const row of pool){
        const full=rows.concat(row)
        if(last&&query.tag&&!full.some(r=>r.tags.includes(query.tag)))continue
        const score=scoreBase(full,profile)
        next.push(last?score:{rows:full,core:score.core,score:score.score})
      }
      const top=shortlist(next)
      if(last)ranked.push(...top)
      else beam=top.map(entry=>entry.rows)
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
  const reference = new Map()
  const bySlot = new Map(ranked.flatMap(r=>r.items.map(i=>[i.id,slot(i)])))
  for (const scores of [signals.referenceScores,signals.referenceText]) {
    const groups = new Map()
    for (const [id,score] of scores || []) {
      const group = bySlot.get(id)
      if (!groups.has(group)) groups.set(group,new Map())
      groups.get(group).set(id,score)
    }
    for (const group of groups.values())
      for (const [id,value] of scaled(group)) reference.set(id,value)
  }
  const visual = scaled(signals.visualStyle || new Map())
  const pool = ranked.map((entry) => {
    const { items, match, context } = entry
    const fit = signals.fit?.get(items)
    const similarity = average(items.map((i) => reference.get(i.id) ?? 0.5))
    const style = average(items.map((i) => visual.get(i.id) ?? 0.5))
    let score = context + (fit==null ? .4*match : .31*fit + .09*match)
    if (visual.size) score += 0.12 * (style-0.5)
    if (reference.size) score = .56*score + .32*similarity + .12*(entry.photoHint??.5)
    else score += .22*((entry.photoHint??.5)-.5)
    const base = entry.core ?? signature(items.filter((i) => baseSlots.includes(slot(i))))
    return { ...entry, score, fit, similarity, base }
  })
  const results = []
  while (pool.length && results.length < limit) {
    for (const option of pool) {
      const overlap = Math.max(0,...results.map((used) =>
        used.items.filter((item) => option.items.includes(item)).length / option.items.length))
      option.adjusted = option.score - overlap*(option.mode==='explore' ? .29 : .18)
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
  if (entry.mode==='explore' && entry.fresh===1) reasons.push('Свежая комбинация')
  if (entry.paired>.19) reasons.push('Похоже на любимые сочетания')
  if (entry.tone) reasons.push('Любимый оттенок — '+entry.tone.toLowerCase())
  if (entry.shape) reasons.push('Знакомый силуэт — '+silhouettes[entry.shape].toLowerCase())
  if (entry.pattern>=.58 && reasons.length<2) reasons.push('Частая пара в Fashionpedia')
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
