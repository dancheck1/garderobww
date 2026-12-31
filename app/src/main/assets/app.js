import { styles, palette, drawing } from './art.js'
import { esc, icon, btn, round, action, input, select, opts, seg, empty } from './controls.js'
import { openDB, save, withImages } from './storage.js'
import { observePictures, picture } from './images.js'
import { cities, forecast, locate, skyNames, outfitFor } from './weather.js'
import { attachInspector } from './inspector.js'
import { aesthetics, colorName, matchesStyle, styleTags } from './traits.js'
import { showStudio } from './studio.js'
import { fitSlot, openFitting } from './fitting.js'
import { createIdeas } from './ideas.js'
import { silhouettes } from './patterns.js'
import { readReference } from './inspiration.js'
import { addReaction, signature } from './recommend.js'
import { showSky } from './sky.js'
import { readPhoto, recognizeType, imageContext, retouch, encodeMask } from './photo.js'
import {
  id,
  dateKey,
  blank,
  upgrade,
  activity,
  recordWear,
  removeWear,
  loadHours,
  monthlyWear,
  currentSessions,
  shelfName,
  item,
  since,
  due,
  changeStatus,
  suggest,
  hasBase,
  available,
  look,
  removeLook,
  removeItem,
  validate,
} from './model.js'

const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)]
const main = $('main'),
  sheet = $('dialog')
const tabs = [
  ['closet', 'Шкаф'],
  ['layout-grid', 'Образы'],
  ['calendar-days', 'Календарь'],
  ['washing-machine', 'Стирка'],
  ['sparkles', 'Идеи'],
]
const statuses = { clean: 'В шкафу', basket: 'В корзине', washing: 'Стирается' }
const wearCount = (n) =>
  n + ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? ' раза' : ' раз')
const seasons = ['Любой', 'Весна', 'Лето', 'Осень', 'Зима']
const today = () => dateKey(),
  asDate = (d) => new Date(d + 'T12:00')
const fmt = (d) => asDate(d).toLocaleDateString('ru', { day: 'numeric', month: 'long' })
const amount = (n) =>
  n +
  ' ' +
  (n % 100 >= 11 && n % 100 <= 14
    ? 'вещей'
    : n % 10 === 1
      ? 'вещь'
      : [2, 3, 4].includes(n % 10)
        ? 'вещи'
        : 'вещей')
const money = (n) => new Intl.NumberFormat('ru', { maximumFractionDigits: 2 }).format(n) + ' ₽'
const addBtn = round('add', 'plus', 'Добавить вещь', 'green')
let db,
  tab = 0,
  cat = 0,
  view = 0,
  day = today(),
  draft,
  selected,
  focusPart,
  editing,
  saveLock = false,
  toastTimer
let filter = { text: '', status: 'Все', season: 'Любой' },
  mode = ''
const find = (k) => db.items.find((i) => i.id === k),
  findLook = (k) => db.looks.find((l) => l.id === k)
function toast(msg) {
  ;(sheet.open ? sheet : document.body).append($('#toast'))
  clearTimeout(toastTimer)
  $('#toast').textContent = msg
  $('#toast').classList.add('show')
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 2800)
}
function modal(title, body, kind = '') {
  if (tab === 4) planner.interrupt()
  mode = kind
  document.body.append($('#toast'))
  sheet.className = kind
  sheet.innerHTML = `<header><h2>${esc(title)}</h2>${round('close', 'x', 'Закрыть')}</header><section>${body}</section>`
  if (!sheet.open) sheet.showModal()
  sheet.scrollTop = 0
  if (kind === 'weather') redrawSky()
}
function close() {
  if (mode === 'editor') {
    inspector = null
    mask = null
    photoJob++
  }
  document.body.append($('#toast'))
  sheet.close()
  sheet.innerHTML = ''
  if ($('main .scene') && !$('main .scene canvas')) redrawSky()
  mode = ''
}
function confirmBox(title, detail, code, caption = 'Удалить') {
  modal(
    title,
    `<p>${detail}</p><div class="pair">${btn('close', 'Отмена', 'secondary')}${btn(code, caption, 'danger')}</div>`,
  )
}
async function commit(change, msg = 'Сохранено', after = () => {}) {
  if (saveLock) return
  saveLock = true
  main.setAttribute('aria-busy', 'true')
  const before = {
    ...db,
    plans: { ...db.plans },
    items: db.items.map((i) => ({
      ...i,
      worn: [...i.worn],
      washes: [...i.washes],
      sessions: i.sessions.map((s) => ({ ...s })),
    })),
    looks: structuredClone(db.looks),
    boards: db.boards.map((b) => ({ ...b })),
    wishes: [...db.wishes],
  }
  try {
    change()
    await save(db)
  } catch (e) {
    db = before
    if (tab === 4) {
      planner.stop()
      render()
    }
    toast(e.message)
    return
  } finally {
    saveLock = false
    main.removeAttribute('aria-busy')
  }
  if (tab === 4 && sheet.open && mode !== 'feedback') planner.stop()
  close()
  render()
  after()
  if (msg) toast(msg)
}
function art(i) {
  return i.view !== 'shape' && i[i.view] ? picture(i, i.view, 'garment ' + i.view) : drawing(i, false)
}
function badge(i) {
  if (i.status !== 'clean' || due(i))
    return `<b class="flag ${i.status}">${icon(i.status === 'basket' ? 'washing-machine' : 'droplet', 14)}</b>`
  if (i.worn.includes(today())) return `<b class="flag done">${icon('check', 15)}</b>`
  return ''
}
function card(i, code = 'detail', on = false) {
  return btn(
    code + ':' + i.id,
    `<div class="pic">${art(i)}${on ? '<b class="flag done">' + icon('check', 16) + '</b>' : code === 'detail' ? badge(i) : ''}</div><span>${esc(i.name)}</span>`,
    'card ' + (on ? 'chosen' : ''),
  )
}
function cards(items, code, set = []) {
  return `<div class="cards">${items.map((i) => card(i, code, set.includes(i.id))).join('')}</div>`
}
function stack(items) {
  return items
    .map(
      (i) =>
        `<div class="row"><button class="grow" data-a="detail:${i.id}"><div class="thumb">${art(i)}</div><span>${esc(i.name)}<small>${i.worn.length ? 'Последний раз ' + fmt(i.worn.at(-1)) : 'Ещё не носил'} • ${wearCount(since(i))} после стирки</small></span></button>${round('wear:' + i.id, i.worn.includes(today()) ? 'check-check' : 'check', 'Носил сегодня', i.worn.includes(today()) ? 'green' : '')}</div>`,
    )
    .join('')
}
function header(title, buttons = '', sub = '') {
  return `<header><div><h1>${title}</h1>${sub ? '<small>' + sub + '</small>' : ''}</div><aside>${buttons}</aside></header>`
}
let place,
  sky,
  weatherError = '',
  weatherBusy = false,
  towns = [],
  weatherGeneration = 0
try {
  const config = JSON.parse(localStorage.getItem('forecast') || 'null')
  if (config?.place) {
    place = config.place
    sky = config.sky
  }
} catch {}
const freshSky = () => (sky && Date.now() - sky.stamp < 3 * 3600000 ? sky : null)
const degrees = (v) => (Math.round(v) > 0 ? '+' : '') + Math.round(v) + '°'
const sceneIcon = (k) =>
  ({
    snow: 'snowflake',
    rain: 'cloud-rain',
    storm: 'lightning',
    sun: 'sun',
    cloud: 'cloud',
    night: 'moon',
    nightcloud: 'moon',
  })[k] || 'cloud-sun'
function weatherCard(large = false) {
  const w = freshSky(),
    kind = w?.kind || 'part'
  const status = weatherBusy
    ? 'Обновляем…'
    : weatherError
      ? 'Нет связи · повторить'
      : w
        ? 'Что надеть'
        : 'Настроить погоду'
  const label = place ? esc(place.name) : 'Погода рядом'
  const caption = w ? degrees(w.temp) + ' <em>' + skyNames[kind] + '</em>' : label
  const html = `<span class="weatherText">${w ? '<small>' + label + ' · ' + w.time + '</small>' : ''}<strong>${caption}</strong>
 ${w ? '<span>Ощущается как ' + degrees(w.feel) + '</span>' : '<span>Подбор вещей на сегодня</span>'}
 ${large ? '' : '<b>' + status + icon('arrow-right', 16) + '</b>'}</span>
 <span class="scene">${icon(sceneIcon(kind), 64)}</span>`
  return large ? `<div class="forecast ${kind}">${html}</div>` : btn('weather', html, 'forecast ' + kind)
}
function redrawSky() {
  const element = sheet.open ? $('dialog .scene') : $('main .scene')
  const w = freshSky()
  showSky(element, w?.kind || 'part', w?.wind)
}
function settingsWeather() {
  modal(
    'Местоположение',
    `
 ${action('locate', 'cloud-sun', weatherBusy ? 'Определяем…' : 'Определить автоматически', 'primary full')}
 <p>Для прогноза Open-Meteo получает примерные координаты. Геолокация обновляется при открытии приложения. Можно выбрать город вручную.</p>
 <form id="city"><label>Город<input type="search" name="city" placeholder="Например, Казань" minlength="2" maxlength="80" required></label>
 <button class="secondary full">Найти город</button></form>
 <div id="towns" aria-live="polite"></div><p id="weatherError">${esc(weatherError)}</p>
 ${place ? action('forgetWeather', 'x', 'Отключить погоду', 'plain full') : ''}
 <small>Прогноз и поиск городов · Open-Meteo</small>`,
    'place',
  )
}
async function findTown(query) {
  const el = $('#towns')
  el.textContent = 'Ищем…'
  try {
    const result = await cities(query)
    if (!el.isConnected) return
    towns = result
    el.innerHTML =
      towns
        .map((t, n) =>
          btn(
            'town:' + n,
            '<span>' + esc(t.name) + '<small>' + esc(t.region) + '</small></span>' + icon('chevron-right'),
            'row city',
          ),
        )
        .join('') || '<p>Город не найден. Проверьте написание.</p>'
  } catch (e) {
    el.textContent = e.message
  }
}
function forecastSheet() {
  const w = freshSky()
  if (!w) return settingsWeather()
  const suggestions = outfitFor(db.items, w)
  modal(
    'Что надеть',
    weatherCard(true) +
      `
 <div class="weatherBar"><span>Ветер ${Math.round(w.wind)} м/с</span><span>Шанс осадков до ${w.chance}%</span></div>
 <div class="hours">${w.hours.map((h) => '<div><small>' + h.time + '</small>' + icon(sceneIcon(h.kind), 19) + '<b>' + degrees(h.temp) + '</b></div>').join('')}</div>
 <h3>На ближайшие 6 часов</h3>
 <p>Минимум по ощущениям ${degrees(w.min)}. ${w.wet ? 'Выбирайте непромокаемые вещи.' : ''} ${w.wind >= 8 ? 'При сильном ветре пригодится ветрозащитный слой.' : ''}</p>
 ${suggestions.map(({ label, pick, advice, note }) => btn(pick ? 'detail:' + pick.id : 'newForWeather', `<div class="thumb">${pick ? art(pick) : icon('plus')}</div><span><small>${label}</small>${pick ? esc(pick.name) : advice}<small>${pick ? note : 'Нет подходящей вещи · Добавить'}</small></span>${icon('chevron-right', 17)}`, 'row grow advice')).join('')}
 ${hasBase(suggestions.map((r) => r.pick).filter(Boolean)) ? action('weatherLook', 'sparkles', 'На холст', 'primary full') : ''}
 <div class="pair">${action('reloadWeather', 'refresh-cw', weatherBusy ? 'Обновляем…' : 'Обновить', 'secondary')}${action('location', 'settings-2', 'Изменить', 'secondary')}</div>
 <small>${weatherError ? esc(weatherError) + ' Используем сохранённый прогноз. ' : ''}Open-Meteo · Время местное</small>`,
    'weather',
  )
}
async function refreshForecast(target = place, interactive = false) {
  if (!target) return
  const token = ++weatherGeneration
  weatherBusy = true
  weatherError = ''
  if (interactive) {
    const el = $('#weatherError') || $('dialog section > small:last-child')
    if (el) el.textContent = 'Получаем прогноз…'
  }
  try {
    const point = target.auto ? await locate() : target
    if (token !== weatherGeneration) return
    const w = await forecast(point)
    if (token !== weatherGeneration) return
    place = point
    sky = w
    try {
      localStorage.setItem('forecast', JSON.stringify({ place, sky }))
    } catch {}
  } catch (e) {
    if (token === weatherGeneration) weatherError = e.message
  } finally {
    if (token === weatherGeneration) {
      weatherBusy = false
      if (tab === 0) {
        const node = $('main .forecast')
        if (node) node.outerHTML = weatherCard()
      }
      if (tab === 4 && !weatherError) planner.weatherChanged()
      if (interactive && sheet.open && ['place', 'weather'].includes(mode)) {
        if (weatherError && mode === 'place') $('#weatherError').textContent = weatherError
        else forecastSheet()
      } else if (!sheet.open) redrawSky()
    }
  }
}
function refreshIfNeeded() {
  if (place && !weatherBusy && (!sky || Date.now() - sky.stamp >= 1800000)) refreshForecast()
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    refreshIfNeeded()
    // Keep an active inspiration file input alive when returning from the system gallery.
    if (!sheet.open && tab !== 4) render()
  }
})
const tryOn=(items) => openFitting(db.items,items,art)
const fitLink=(code='fitting',title='3D-примерка') => action(code,'shirt',title,'fitLink')
function closet() {
  const top = header(
    'Мой шкаф',
    db.items.length
      ? round('search', 'search', 'Поиск и фильтры') + addBtn
      : fitLink() + round('settings', 'settings-2', 'Настройки'),
    db.items.length ? amount(db.items.length) : '',
  )
  if (!db.items.length)
    return (
      top +
      weatherCard() +
      `
 <div class="first">
 <div class="studio hangerArt" aria-hidden="true">${icon('hanger', 76)}</div>
 <h2>Добавьте первую вещь</h2>
 <p>Сфотографируйте вещь, чтобы определить тип, цвет и подходящие стили.</p>
 <div class="firstActions">${action('shoot', 'camera', 'Сфотографировать', 'primary full')}${action('pick', 'image', 'Выбрать из галереи', 'secondary full')}</div>
 ${btn('add', 'Добавить без фото', 'textlink')}</div>`
    )
  const groups = [...new Set(db.items.map(shelfName))].sort((a, b) => a.localeCompare(b, 'ru'))
  if (cat > groups.length) cat = 0
  const active = groups[cat - 1]
  const itemsFor = (g) => db.items.filter((i) => shelfName(i) === g)
  const shelf = groups
    .map((g, n) => {
      const rows = itemsFor(g)
      return `<section class="shelf"><div class="shelfHead">${btn('cat:' + (n + 1), esc(g) + ' <small>' + rows.length + '</small>' + icon('chevron-right', 16))}${round('add:' + rows[0].id, 'plus', 'Добавить в ' + g)}</div>
   <div class="rail scroll">${rows.map((i) => card(i)).join('')}</div></section>`
    })
    .join('')
  return (
    top +
    weatherCard() +
    `<div class="pair home">${action('log', 'circle-check', 'Что носил')}${action('build', 'sparkles', 'Собрать образ', 'secondary')}</div>
 ${fitLink()}
 <div class="scroll chips">${['Все', ...groups].map((s, k) => btn('cat:' + k, esc(s), k === cat ? 'on' : '')).join('')}</div>
 ${active ? cards(itemsFor(active)) : shelf}
 <div class="quick">${action('search', 'grid-2x2', 'Все вещи', 'demo')}${action('boards', 'images', 'Мои доски', 'demo')}</div>`
  )
}

const planner = createIdeas({
  state: () => db, forecastNow:freshSky, render, modal, close, commit, toast, art, seasons, tryOn,
  log: (ids) => log(today(), ids, undefined, true),
})
function recommendations() {
  const groups = new Map()
  for (const row of db.items) {
    for (const key of styleTags(row)) {
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(row)
    }
  }
  if (!db.items.length) return header('Идеи') + planner.panel() +
    `<section class="coming">
      <div class="studio" aria-hidden="true">${icon('sparkles', 72)}</div>
      <h2>Соберите первый комплект</h2>
      <p>Добавьте верх и низ или платье. Для оценки сочетаний сфотографируйте каждую вещь.</p>
      ${action('add', 'plus', 'Добавить вещь')}
    </section>`
  return header('Идеи', round('search', 'search', 'Поиск по стилю')) + planner.panel() +
    [...groups].sort((a, b) => b[1].length - a[1].length).map(([key, rows]) => {
      const complete = hasBase(rows.filter((i) => available(i)))
      const title = btn('styleSearch:' + key, aesthetics[key] + ' <small>' + rows.length + '</small>' + icon('chevron-right', 16))
      const buildButton = complete ? action('styleLook:' + key, 'shuffle', 'Собрать', 'makeStyle') : ''
      return `<section class="shelf"><div class="shelfHead">${title}${buildButton}</div>
        <div class="rail scroll">${rows.map((i) => card(i)).join('')}</div></section>`
    }).join('')
}
function render() {
  main.innerHTML = [closet, looks, calendar, laundry, recommendations][tab]()
  const count = db.items.filter((i) => i.status !== 'clean' || due(i)).length
  redrawSky()
  showStudio($('main .studio'), tab === 4 ? 'ideas' : 'hanger')
  $('nav').innerHTML = tabs
    .map(([ic, t], k) =>
      btn(
        'tab:' + k,
        icon(ic, 23) + t + (k === 3 && count ? '<b>' + count + '</b>' : ''),
        tab === k ? 'active' : '',
        t,
      ),
    )
    .join('')
  $('nav .active')?.setAttribute('aria-current', 'page')
  $('.chips .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
function search(tag = '') {
  modal(
    'Мои вещи',
    `<input id="query" type="search" aria-label="Название, тип, стиль, цвет или состав" placeholder="Поиск по вещам" value="${esc(filter.text)}">
 <div class="pair">${select('Показать', 'status', opts(['Все', 'В шкафу', 'Ещё не носил', 'Носил сегодня', 'Избранное', 'Пора стирать']), filter.status)}${select('Сезон', 'season', opts(seasons), filter.season)}</div>
 <div class="pair">${select('Стиль', 'styleFilter', { '': 'Все', ...aesthetics }, tag)}${select('Цвет', 'toneFilter', { '': 'Все', ...opts([...new Set(db.items.map((i) => colorName(i.color)))].sort()) }, '')}</div>
 <div id="results"></div>`,
    'search',
  )
  sheet.oninput = () => {
    if (mode !== 'search') return
    filter = { text: $('#query').value, status: $('[name=status]').value, season: $('[name=season]').value }
    results()
  }
  results()
}
function results() {
  const tag = $('[name=styleFilter]').value
  const tone = $('[name=toneFilter]').value
  const rows = db.items.filter(
    (i) =>
      matchesStyle(i, tag) && (!tone || colorName(i.color) === tone) &&
      [i.name, styles[i.style][0], i.material, i.size, shelfName(i), i.notes,
        colorName(i.color), ...styleTags(i).map((key) => aesthetics[key])]
        .join(' ')
        .toLowerCase()
        .includes(filter.text.toLowerCase().trim()) &&
      (filter.season === 'Любой' || i.season === 'Любой' || filter.season === i.season) &&
      {
        Все: true,
        'В шкафу': i.status === 'clean',
        'Ещё не носил': !i.worn.length,
        'Носил сегодня': i.worn.includes(today()),
        Избранное: i.fav,
        'Пора стирать': due(i),
      }[filter.status],
  )
  $('#results').innerHTML =
    '<h3>' + amount(rows.length) + '</h3>' + (rows.length ? cards(rows) : '<p>Ничего не найдено</p>')
}
const hours = (n) => Number(n.toFixed(2)).toLocaleString('ru') + ' ч'
function care(i) {
  const load = loadHours(i),
    total = currentSessions(i).reduce((a, s) => a + s.hours, 0)
  const conclusion =
    i.status !== 'clean'
      ? statuses[i.status]
      : !i.limit
        ? 'Ручной режим'
        : due(i)
          ? 'Пора постирать'
          : load >= i.limit * 0.75
            ? 'Скоро в стирку'
            : load
              ? 'Можно ещё носить'
              : 'Чистая вещь'
  return `<div class="care ${due(i) ? 'due' : ''}"><div><b>${conclusion}</b><span>${wearCount(since(i))} · ${hours(total)}</span></div>
 ${i.limit ? `<progress value="${Math.min(load, i.limit)}" max="${i.limit}"></progress><small>С учётом активности · ${hours(load)} из ${hours(i.limit)}</small>` : '<small>Подсказки отключены</small>'}</div>`
}
function sessionButton(i, s) {
  return btn(
    'editWear:' + i.id + ':' + s.id,
    `<span>${fmt(s.day)} ${s.day.slice(0, 4)}<small>${activity[s.level][0]}${s.estimated ? ' · оценка' : ''}${s.washed ? ' · до стирки' : ''}</small></span><b>${hours(s.hours)}</b>${icon('pencil', 16)}`,
    'row session',
  )
}
function detail(i) {
  modal(
    i.name,
    `<div class="hero">${art(i)}
 ${round('fav:' + i.id, 'heart', 'Избранное', i.fav ? 'liked' : '')}</div>
 <div class="info">${[shelfName(i), i.size, i.season === 'Любой' ? '' : i.season, i.waterproof ? 'Защита от воды' : ''].filter(Boolean).map(esc).join(' · ')}</div>
 <div class="traitsSummary"><span><i style="background:${i.color}"></i>${colorName(i.color)}</span>
 ${styleTags(i).map((tag) => btn('styleSearch:' + tag, aesthetics[tag])).join('')}</div>
 <p>${esc(i.material)} ${esc(i.notes)}</p>
 ${fitSlot(i) ? fitLink('fitting:'+i.id,'Примерить в 3D') : ''}
 ${care(i)}
 <div class="pair">${action('wear:' + i.id, 'plus', 'Носил')}${action('status:' + i.id, 'washing-machine', 'Стирка', 'secondary')}</div>
 <div class="numbers"><div><strong>${i.sessions.length}</strong>Всего носок</div><div><strong>${hours(i.sessions.reduce((a, s) => a + s.hours, 0))}</strong>Всего часов</div><div><strong>${i.price && i.sessions.length ? money(i.price / i.sessions.length) : '—'}</strong>За носку</div></div>
 <h3>История</h3>${
   i.sessions.length
     ? i.sessions
         .slice()
         .reverse()
         .map((s) => sessionButton(i, s))
         .join('')
     : '<p>Вы ещё не носили эту вещь.</p>'
 }
 ${i.washes.length ? '<p>Стирки · ' + i.washes.map(fmt).join(', ') + '</p>' : ''}
 <div class="pair">${action('edit:' + i.id, 'pencil', 'Изменить', 'secondary')}${action('delete:' + i.id, 'trash-2', 'Удалить', 'plain red')}</div>`,
  )
}
function status(i) {
  modal(
    'Уход за вещью',
    `<h3>${esc(i.name)}</h3>${care(i)}
 ${[
   ['basket', 'В корзину'],
   ['washing', 'Стирается'],
   ['washed', 'Постирано'],
   ['clean', 'Вернуть без стирки'],
 ]
   .filter(([s]) => s !== i.status)
   .map(([k, t]) => btn('set:' + i.id + ':' + k, t, 'secondary full'))
   .join('')}
 <p>«Постирано» обнулит нагрузку и вернёт вещь в шкаф. История сохранится.</p>`,
  )
}
function photoInput() {
  return `<div class="pair"><label class="secondary">${icon('camera', 18)} Камера<input hidden type="file" accept="image/*" capture="environment" id="camera"></label>
 <label class="secondary">${icon('image', 18)} Галерея<input hidden type="file" accept="image/*" id="gallery"></label></div>`
}
let inspector,
  mask,
  photoJob = 0
async function editItem(i) {
  const panel = sheet.querySelector('section')
  try {
    const data = await withImages({ items: [i], boards: [] })
    if (panel?.isConnected && find(i.id) === i) formItem(data.items[0], true)
  } catch (e) {
    toast(e.message)
  }
}
function formItem(i, isEdit, preset = false) {
  draft = { ...i }
  editing = isEdit
  mask = null
  photoJob++
  const chosen = isEdit || preset
  modal(
    isEdit ? 'Изменить вещь' : 'Новая вещь',
    `<form id="item">
 <div id="preview"></div>${photoInput()}
 <div id="guesses" aria-live="polite"></div>
 <button type="button" class="textlink" data-a="toggleBack" aria-controls="backShot" aria-expanded="false">Фото со спины для 3D <small id="backState"></small></button>
 <div id="backShot" hidden>
  <p>Необязательно. Разложите вещь спинкой вверх на контрастном фоне. Снимите целиком, воротом вверх. Лучше использовать такой же ракурс, как спереди.</p>
  <div id="backPreview" aria-live="polite"></div>
  <div class="pair">
   <label class="secondary">${icon('camera',18)} Камера<input hidden type="file" accept="image/*" capture="environment" id="backCamera"></label>
   <label class="secondary">${icon('image',18)} Галерея<input hidden type="file" accept="image/*" id="backGallery"></label>
  </div>
  <small>Для верха, платьев, брюк, юбок и верхней одежды. Без второго снимка сзади остаётся цвет вещи.</small>
 </div>
 <input type="hidden" name="style" value="${chosen ? i.style : ''}">
 <label for="chooseType">Категория и тип вещи</label>
 <button type="button" aria-haspopup="dialog" id="chooseType"></button>
 ${input('Своё название', 'name', isEdit ? i.name : '', 'placeholder="Например, любимая в полоску"')}
 <div id="traits">
   <div class="traitsTitle"><b>Стили</b><button type="button" class="showTags" aria-expanded="false"></button></div>
   <div class="tagList"></div>
   <div class="traitsFooter"><small></small><button type="button" class="autoTags" hidden>Авто</button></div>
 </div>
 <div class="colorTitle"><label>Цвет</label><span id="colorName"></span></div>
 <div id="sample"></div><div class="colors">${palette.map((c) => btn('color:' + c, '<i style="background:' + c + '"></i>', c === i.color ? 'pick' : '', c)).join('')}<input type="color" aria-label="Свой цвет" name="color" value="${i.color}"></div>
 <details class="fold"><summary>Размер, полка и уход</summary>
 ${input('Своя полка · необязательно', 'customType', i.customType, 'placeholder="Например, офисные рубашки" maxlength="50"')}

 <div class="pair">${input('Размер', 'size', i.size, 'placeholder="M, 46, 32/34"')}${select('Сезон', 'season', opts(seasons), i.season)}</div>
 ${select('Силуэт','silhouette',silhouettes,i.silhouette || '')}
 ${input('Состав', 'material', i.material, 'placeholder="95% хлопок, 5% эластан"')}
 <h3>Для подбора по погоде</h3>
 ${select('Насколько тёплая вещь', 'warmth', { 1: 'Лёгкая', 2: 'Умеренно лёгкая', 3: 'Средняя', 4: 'Тёплая', 5: 'Очень тёплая' }, String(i.warmth))}
 <label class="tick"><input type="checkbox" name="waterproof" ${i.waterproof ? 'checked' : ''}> Защищает от дождя</label>
 <h3>Уход</h3>
 <div class="pair">${input('До стирки, ч', 'limit', i.limit, 'type="number" step="0.25" min="0" max="8000" required')}${input('Цена, ₽', 'price', i.price || '', 'type="number" min="0" step="0.01"')}</div>
 <small>Часы при обычной активности. 0 — без напоминаний. Порог можно изменить.</small>
 ${input('Заметки', 'notes', i.notes, 'placeholder="Например, ручная стирка"')}
 </details>
 <button class="primary full">Сохранить вещь</button></form>`,
    'editor',
  )
  preview()
  const form = $('#item')
  form.addEventListener('invalid', () => { form.querySelector('details').open = true }, true)
  if (chosen) form.elements.namedItem('name').placeholder = styles[i.style][0]
  inspector = attachInspector(form, draft, db.items, isEdit)
  if (i.cut && !i.tones) {
    imageContext(i.cut)
      .then((layer) => {
        if (form.isConnected && !mask && draft.cut === i.cut) inspector.photo(layer, true)
      })
      .catch(() => {})
  }
  const customized = new Set()
  for (const [name, index] of [
    ['warmth', 4],
    ['limit', 3],
  ]) {
    if (isEdit && i[name] !== styles[i.style][index]) customized.add(name)
  }
  form.oninput = (e) => {
    const t = e.target
    if (['limit', 'warmth'].includes(t.name)) customized.add(t.name)
    if (t.name === 'style' && t.value) {
      draft.style = t.value
      form.elements.namedItem('name').placeholder = styles[t.value][0]
      if (!customized.has('limit')) form.elements.limit.value = styles[t.value][3]
      if (!customized.has('warmth')) form.elements.warmth.value = styles[t.value][4]
      preview()
    }
    if (t.name === 'color') {
      draft.color = t.value
      preview()
    }
  }
}
function backPreview(){
  const target=$('#backPreview')
  if(!target||target.closest('form').dataset.backBusy)return
  $('#backState').textContent=draft.backCut?' · добавлено':' · по желанию'
  target.innerHTML=draft.backCut ? '<img alt="Вид со спины">'+btn('removeBack','Убрать фото спинки','textlink') : ''
  if(draft.backCut)target.querySelector('img').src=draft.backCut
}
async function processBack(file){
  const form=$('#item'),target=$('#backPreview')
  if(!form || form.dataset.backBusy)return
  form.dataset.backBusy='1'
  form.querySelector('button:not([type])').disabled=true
  target.textContent='Выделяем спинку на устройстве…'
  try{
    const {cut}=await readPhoto(file)
    if(!form.isConnected)return
    if(!cut)return toast('Не удалось выделить спинку. Попробуйте снять вещь на однотонном фоне.')
    draft.backCut=cut
  }finally{
    delete form.dataset.backBusy
    if(form.isConnected){
      form.querySelector('button:not([type])').disabled=!!form.dataset.frontBusy
      backPreview()
      preview()
    }
  }
}
function preview() {
  backPreview()
  if ($('#item button:not([type])').disabled) return
  $('#preview').innerHTML = draft.photo
    ? `<div class="hero compact">${art(draft)}</div>
 <div class="seg">${btn('display:photo', 'Оригинал', draft.view === 'photo' ? 'on' : '')}${btn('display:cut', 'Без фона', draft.view === 'cut' ? 'on' : '')}${btn('touchup', icon('pencil', 15) + ' Кисть')}</div>
 <div id="brush"></div><div class="quick">${btn('recut', 'Вырезать заново', 'textlink')}${btn('noPhoto', 'Убрать фото', 'textlink')}</div>`
    : `<div class="cameraHint">${icon('camera', 26)}<span>Снимите одну вещь целиком<br>на контрастном фоне</span></div>`
  $$('.colors button,.sampleColor').forEach((b) =>
    b.classList.toggle('pick', b.dataset.a === 'color:' + draft.color),
  )
}
async function recognize(src, form, job) {
  const el = form.querySelector('#guesses')
  el.textContent = 'Определяем тип…'
  try {
    const { keys, confident } = await recognizeType(src)
    if (form.isConnected && job === photoJob) {
      inspector.guesses(keys, confident)
      if (!keys.length) el.textContent = 'Тип неясен. Выберите его вручную.'
    }
  } catch {
    if (form.isConnected && job === photoJob) el.textContent = 'Подсказка недоступна. Выберите тип вручную.'
  }
}
async function processPhoto(file) {
  const job = ++photoJob,
    form = $('#item')
  form.dataset.frontBusy='1'
  form.querySelector('button:not([type])').disabled = true
  $('#preview').innerHTML =
    '<div class="cameraHint processing">' + icon('sparkles', 24) + ' Убираем фон на устройстве…</div>'
  try {
    const { mask: layer, ...data } = await readPhoto(file)
    if (!form.isConnected || job !== photoJob) return
    mask = layer
    Object.assign(draft, data)
    inspector.photo(layer)
    recognize(data.cut || data.photo, form, job)
    if (!data.cut) toast('Не удалось выделить вещь. Можно убрать фон кистью.')
  } finally {
    if (form.isConnected && job === photoJob) {
      delete form.dataset.frontBusy
      form.querySelector('button:not([type])').disabled = !!form.dataset.backBusy
      preview()
    }
  }
}
async function brush() {
  const box = $('#brush')
  box.innerHTML = `<canvas></canvas><div class="seg"><button type="button" class="on" data-tool="erase">Стереть</button><button type="button" data-tool="add">Вернуть</button><button type="button" data-tool="undo">Отменить</button></div>
 <label>Кисть <input type="range" min="3" max="68" value="22"></label>
 <small>Полупрозрачная часть исчезнет после сохранения.</small>
 <div class="pair"><button type="button" class="secondary" data-tool="cancel">Закрыть</button><button type="button" class="primary" data-tool="done">Применить</button></div>`
  for (const button of $$('#preview [data-a]')) button.disabled = true
  const legacy = !mask && !draft.matte && !!draft.cut
  const submit = $('#item button:not([type])')
  submit.disabled = true
  box.scrollIntoView({ block: 'center' })
  try {
    if (legacy) {
      const old = await imageContext(draft.cut)
      if (!box.isConnected) return
      box.querySelector('small').textContent =
        'Для восстановления краёв исходного кадра сначала нажмите «Вырезать заново».'
      await retouch(draft.cut, old, box, finish)
    } else await retouch(draft.photo, mask || draft.matte, box, finish)
  } catch {
    finish()
    toast('Не удалось открыть фото')
  }
  function finish(cut, layer) {
    if (!box.isConnected) return
    if (cut) {
      draft.cut = cut
      inspector.photo(layer)
      recognize(cut, $('#item'), ++photoJob)
      draft.view = 'cut'
      if (!legacy) {
        mask = layer
        draft.matte = encodeMask(layer)
      }
    }
    submit.disabled = false
    preview()
  }
}
let sessionRef
function log(d, ids = [], ref, suggested = false) {
  if (!db.items.length) return handle('add')
  selected = ids
  sessionRef = ref
  const only = ids.length === 1 ? find(ids[0]) : null
  const old = only?.sessions.find((s) => s.id === ref)
  modal(
    old ? 'Изменить носку' : 'Добавить носку',
    `<form id="wearForm" data-outfit="${suggested ? [...ids].sort().join('/') : ''}">
 ${old ? '<h3>' + esc(only.name) + '</h3>' : ''}
 <div class="pair">${input('Дата', 'day', d, 'type="date" max="' + today() + '" required')}${input('Сколько часов', 'hours', old?.hours || 8, 'type="number" min=".25" max="24" step="0.25" required')}</div>
 <div class="chips presets">${[0.5, 1, 2, 4, 8, 12].map((h) => btn('duration:' + h, h === 0.5 ? '30 мин' : h + ' ч')).join('')}</div>
 <label>Активность</label>
 <div class="level">${Object.entries(activity)
   .map(
     ([k, [name, f]]) =>
       `<label><input type="radio" name="level" value="${k}" ${k === (old?.level || 'normal') ? 'checked' : ''}><span>${name}<small>× ${String(f).replace('.', ',')}</small></span></label>`,
   )
   .join('')}</div>
 <div id="impact" aria-live="polite"></div>
 ${old ? '' : '<h3>Выберите вещи</h3><div id="selection"></div>'}
 <button class="primary full sticky">${old ? 'Сохранить изменения' : 'Записать носку'}</button>
 ${old ? action('deleteWear:' + only.id + ':' + ref, 'trash-2', 'Удалить отметку', 'plain red full') : ''}</form>`,
    'wearLog',
  )
  if (!old) selection()
  $('#wearForm').oninput = impact
  impact()
}
function selection() {
  $('#selection').innerHTML = cards(db.items, 'toggle', selected)
  impact()
}
function impact() {
  const f = $('#wearForm')
  const duration = Number(f.elements.hours.value),
    level = f.elements.level.value
  const load = duration * activity[level][1]
  const impact = $('#impact')
  if (!f.elements.hours.validity.valid || !f.elements.day.validity.valid) {
    impact.textContent = ''
    return
  }
  const ready = []
  for (const key of selected) {
    const i = find(key)
    const copy = { ...i, sessions: i.sessions.map((s) => ({ ...s })) }
    try {
      recordWear(copy, f.elements.day.value, duration, level, sessionRef)
    } catch (e) {
      impact.textContent = e.message
      return
    }
    if (due(copy)) ready.push(i.name)
  }
  impact.innerHTML =
    '<p>С учётом активности · <b>' +
    hours(load) +
    '</b></p>' +
    (ready.length
      ? '<div class="washHint"><b>Пора постирать</b><br>' + ready.map(esc).join(', ') + '</div>'
      : '')
}
function laundry() {
  const group = (s, t) => {
    const items = db.items.filter((i) => i.status === s && (s !== 'clean' || due(i)))
    if (!items.length) return ''
    return (
      '<h3>' +
      t +
      ' · ' +
      items.length +
      '</h3>' +
      items
        .map(
          (i) =>
            `<div class="row"><button class="grow" data-a="status:${i.id}"><div class="thumb">${art(i)}</div><span>${esc(i.name)}<small>${hours(loadHours(i))}${i.limit ? ' из ' + hours(i.limit) : ''} · ${wearCount(since(i))}</small></span></button>${btn('set:' + i.id + ':' + { clean: 'basket', basket: 'washing', washing: 'washed' }[s], { clean: 'В корзину', basket: 'Стирать', washing: 'Постирано' }[s], 'chip')}</div>`,
        )
        .join('') +
      (s === 'clean'
        ? ''
        : btn('batch:' + s, s === 'basket' ? 'Стирать всё' : 'Всё постирано', 'secondary full'))
    )
  }
  const html = group('clean', 'Пора постирать') + group('basket', 'Корзина') + group('washing', 'Стирается')
  const rest = db.items
    .filter((i) => i.status === 'clean' && i.limit && !due(i))
    .sort((a, b) => loadHours(b) / b.limit - loadHours(a) / a.limit)
  return (
    header('Стирка', round('basket', 'plus', 'В корзину', 'green')) +
    (html ||
      empty(
        'Пока всё чисто',
        'Нагрузка складывается из времени носки и активности. Вещи отправляются в корзину вручную.',
      )) +
    (rest.length
      ? '<h3>Можно ещё носить</h3>' +
        rest
          .map((i) =>
            btn(
              'detail:' + i.id,
              '<div class="thumb">' +
                art(i) +
                '</div><span>' +
                esc(i.name) +
                '<small>' +
                hours(loadHours(i)) +
                ' из ' +
                hours(i.limit) +
                '</small><progress max="' +
                i.limit +
                '" value="' +
                loadHours(i) +
                '"></progress></span>',
              'row grow',
            ),
          )
          .join('')
      : '') +
    '<details><summary>Как считается стирка</summary><p>Часы носки умножаются на активность. Например, 4 часа спорта дают 10 часов нагрузки. Когда сумма достигнет порога вещи, появится подсказка. Это ориентир. При загрязнении отправьте вещь в корзину сразу, учитывайте указания на ярлыке.</p></details>'
  )
}

function collage(l, interactive = false) {
  return `<div class="canvas">${l.parts.map((p) => `<div data-part="${p.id}" class="piece ${interactive && p.id === focusPart ? 'focused' : ''}" style="left:${p.x}%;top:${p.y}%;width:${p.w}%;transform:translate(-50%,-50%) rotate(${p.a}deg)">${art(find(p.id))}</div>`).join('')}</div>`
}
function gallery(ls, code = 'openLook', selected = []) {
  return (
    '<div class="gallery">' +
    ls
      .map((l) => btn(code + ':' + l.id, collage(l) + esc(l.name), selected.includes(l.id) ? 'chosen' : ''))
      .join('') +
    '</div>'
  )
}
function looks() {
  const title = ['Образы', 'Доски', 'Желания'][view],
    codes = ['build', 'board', 'wish']
  let html =
    header(title, round(codes[view], 'plus', 'Добавить', 'green')) +
    seg('view', ['Образы', 'Доски', 'Желания'], view)
  if (!view)
    return (
      html +
      fitLink() +
      '<div class="pair">' + select('Сезон', 'seasonPick', opts(seasons), 'Любой') +
      select('Стиль', 'stylePick', { '': 'Любой', ...aesthetics }, '') + '</div>' +
      action('random', 'shuffle', 'Подобрать из чистых вещей', 'secondary full') +
      (db.looks.length
        ? gallery(db.looks)
        : empty(
            'Соберите первый образ',
            'Добавляйте вещи на холст, двигайте пальцем, меняйте размер и поворот.',
            action('build', 'plus', 'Создать'),
          ))
    )
  if (view === 1)
    return (
      html +
      (db.boards.length
        ? db.boards
            .map(
              (b) =>
                btn(
                  'board:' + b.id,
                  `<h3>${esc(b.name)}</h3><div class="mood">${b.photo ? picture(b, 'photo') : ''}${b.looks.map((k) => collage(findLook(k))).join('')}${b.items.map((k) => art(find(k))).join('')}</div><p>${esc(b.notes)}</p>`,
                  'board',
                ) + action('packing:' + b.id, 'luggage', 'Список в поездку', 'secondary full'),
            )
            .join('')
        : empty(
            'Доска вдохновения',
            'Прикрепите фото, любимые вещи и образы или составьте список в поездку.',
            action('board', 'plus', 'Создать доску'),
          ))
    )
  return (
    html +
    (db.wishes.length
      ? db.wishes
          .map((w) => btn('wish:' + w.id, '<h3>' + esc(w.name) + '</h3><p>' + esc(w.notes) + '</p>', 'board'))
          .join('')
      : empty(
          'Список желаний',
          'Запишите, чего не хватает в вашем гардеробе.',
          action('wish', 'plus', 'Добавить'),
        ))
  )
}
function build(l = look('', []), tag = '') {
  if (!db.items.length) return handle('add')
  draft = structuredClone(l)
  focusPart = draft.parts[0]?.id
  modal(
    findLook(l.id) ? 'Изменить образ' : 'Собрать образ',
    `<form id="build" data-style="${esc(tag)}">${input('', 'name', l.name, 'placeholder="Название образа" aria-label="Название образа"')}
 <div id="work"></div><div class="scroll strip" id="rack"></div>${fitLink('fitDraft','Примерить в 3D')}<button class="primary full">Сохранить образ</button></form>`,
    'builder',
  )
  paint()
}
function paint() {
  $('#work').innerHTML =
    collage(draft, true) +
    `<div class="tools">${round('random', 'shuffle', 'Подобрать')}${round('smaller', 'minus', 'Уменьшить')}${round('larger', 'plus', 'Увеличить')}${round('turn', 'rotate-cw', 'Повернуть')}${round('drop', 'trash-2', 'Убрать')}</div>`
  if (!draft.parts.length)
    $('#work .canvas').innerHTML = '<p>Выберите вещи снизу и перетащите их на нужное место</p>'
  const rack = $('#rack')
  rack.innerHTML = db.items
    .map((i) =>
      card(
        i,
        'part',
        draft.parts.some((p) => p.id === i.id),
      ),
    )
    .join('')
  $$('#work .piece').forEach((el) => {
    el.onpointerdown = (e) => {
      e.preventDefault()
      const p = draft.parts.find((x) => x.id === el.dataset.part)
      draft.parts = draft.parts.filter((x) => x !== p).concat(p)
      focusPart = p.id
      $$('#work .piece').forEach((v) => v.classList.remove('focused'))
      el.classList.add('focused')
      el.parentElement.append(el)
      el.setPointerCapture(e.pointerId)
      const { x, y } = p,
        rect = el.parentElement.getBoundingClientRect()
      el.onpointermove = (t) => {
        p.x = Math.max(6, Math.min(94, x + ((t.clientX - e.clientX) / rect.width) * 100))
        p.y = Math.max(6, Math.min(94, y + ((t.clientY - e.clientY) / rect.height) * 100))
        el.style.left = p.x + '%'
        el.style.top = p.y + '%'
      }
      el.onlostpointercapture = () => (el.onpointermove = null)
    }
  })
}
function showLook(l) {
  const dirty = l.parts.some((p) => find(p.id).status !== 'clean' || due(find(p.id)))
  modal(
    l.name,
    `${collage(l)}${dirty ? '<p>Часть вещей в стирке или пора стирать</p>' : ''}
 ${fitLink('fitLook:'+l.id,'Примерить в 3D')}
 <div class="pair">${action('wearLook:' + l.id, 'check', 'Носил сегодня')}${action('schedule:' + l.id, 'calendar-plus', 'В календарь', 'secondary')}</div>
 ${cards(l.parts.map((p) => find(p.id)))}
 <div class="pair">${action('build:' + l.id, 'pencil', 'Изменить', 'secondary')}${action('delLook:' + l.id, 'trash-2', 'Удалить', 'plain red')}</div>`,
  )
}
function board(k, isWish = false) {
  const list = isWish ? db.wishes : db.boards
  draft = structuredClone(
    list.find((b) => b.id === k) || { name: '', id: id(), notes: '', items: [], looks: [], photo: '' },
  )
  modal(
    isWish ? 'Желание' : 'Доска вдохновения',
    `<form id="${isWish ? 'wish' : 'board'}">
 ${input('Название', 'name', draft.name, 'required')}${input('Заметки', 'notes', draft.notes)}
 ${isWish ? '' : '<div id="photo"></div>' + photoInput() + '<h3>Образы</h3><div id="bgallery"></div><h3>Вещи</h3><div id="bitems"></div>'}
 <button class="primary full sticky">Сохранить</button>${k ? action('delBoard:' + k, 'trash-2', 'Удалить', 'plain red full') : ''}</form>`,
    'collection',
  )
  if (!isWish) paintBoard()
}
function packing(k) {
  const board = db.boards.find((b) => b.id === k)
  draft = structuredClone(board)
  const ids = [
    ...new Set([...board.items, ...board.looks.flatMap((ref) => findLook(ref).parts.map((p) => p.id))]),
  ]
  selected = (board.packed || []).filter((key) => ids.includes(key))
  modal(
    'Список в поездку',
    '<h3>' +
      esc(board.name) +
      '</h3><p>Все вещи с доски и из её образов. Отметьте, что уже в чемодане.</p><div id="packing"></div>' +
      btn('savePacking', 'Сохранить', 'primary full sticky'),
  )
  const paintList = () => {
    $('#packing').innerHTML =
      '<b>Собрано ' +
      selected.length +
      ' из ' +
      ids.length +
      '</b>' +
      ids
        .map((key) => {
          const i = find(key)
          return btn(
            'packed:' + key,
            '<div class="thumb">' +
              art(i) +
              '</div><span>' +
              esc(i.name) +
              '<small>' +
              statuses[i.status] +
              '</small></span>' +
              icon(selected.includes(key) ? 'circle-check' : 'plus'),
            'row grow ' + (selected.includes(key) ? 'packed' : ''),
          )
        })
        .join('')
  }
  $('#packing').onclick = (e) => {
    const button = e.target.closest('button')
    if (!button) return
    toggle(selected, button.dataset.a.split(':')[1])
    paintList()
  }
  paintList()
}
function paintBoard() {
  $('#photo').innerHTML = draft.photo
    ? picture(draft, 'photo', 'ref') + round('noPhoto', 'trash-2', 'Убрать фото')
    : ''
  $('#bgallery').innerHTML = gallery(db.looks, 'pinLook', draft.looks)
  $('#bitems').innerHTML = cards(db.items, 'pinItem', draft.items)
}
function calendar() {
  const date = asDate(day),
    year = date.getFullYear(),
    m = date.getMonth(),
    off = (new Date(year, m, 1).getDay() + 6) % 7
  const ls = findLook(db.plans[day]),
    worn = db.items.filter((i) => i.worn.includes(day))
  let cells = '<span></span>'.repeat(off)
  for (let n = 1; n <= new Date(year, m + 1, 0).getDate(); n++) {
    let d = dateKey(new Date(year, m, n))
    const marked = db.items.some((i) => i.worn.includes(d))
    cells += btn(
      'selectDay:' + d,
      n + '<small>' + (marked ? '●' : '') + (db.plans[d] ? ' ◆' : '') + '</small>',
      day === d ? 'green' : d === today() ? 'now' : '',
    )
  }
  return (
    header('Календарь', btn('selectDay:' + today(), 'Сегодня', 'chip')) +
    `<div class="month"><aside>${round('month:-1', 'chevron-left', 'Назад')}<b>${date.toLocaleDateString('ru', { month: 'long', year: 'numeric' })}</b>${round('month:1', 'chevron-right', 'Вперёд')}</aside>
 <div class="days">${'Пн Вт Ср Чт Пт Сб Вс'
   .split(' ')
   .map((s) => '<small>' + s + '</small>')
   .join('')}${cells}</div><small>● Носил　◆ Запланировано</small></div>
 ${action('stats', 'chart-no-axes-column', 'Итоги месяца', 'secondary full')}
 <h2>${fmt(day)}</h2>
 ${ls ? '<div class="row">' + btn('openLook:' + ls.id, collage(ls) + '<span>В планах<br>' + esc(ls.name) + '</span>', 'grow') + round('unplan', 'x', 'Убрать из плана') + '</div>' : ''}
 <div class="pair">${action('plan', 'calendar-plus', ls ? 'Сменить план' : 'План образа', 'secondary')}${day <= today() ? action('logDay', 'plus', 'Что носил') : ''}</div>${worn
   .map(
     (i) =>
       `<h3>${esc(i.name)}</h3>${i.sessions
         .filter((s) => s.day === day)
         .map((s) => sessionButton(i, s))
         .join('')}`,
   )
   .join('')}`
  )
}
function stats() {
  const month = asDate(day).toLocaleDateString('ru', { month: 'long', year: 'numeric' })
  const { days, used, unused, washes, highest } = monthlyWear(db.items, day.slice(0, 7))
  const row = (item, value) => btn('detail:' + item.id,
    '<div class="thumb">' + art(item) + '</div><span>' + esc(item.name) +
    '</span><b>' + value + '</b>', 'row grow')
  modal('Итоги · ' + month, `
    <div class="numbers"><div><strong>${days}</strong>Дней носки</div>
    <div><strong>${used.length}</strong>Вещей</div><div><strong>${washes}</strong>Стирок</div></div>
    ${days ? `<h3>Чаще всего носил</h3>
      ${used.map(({ item, count }) => row(item, count + ' дн.')).join('')}
      <h3>Самая загрязнённая вещь</h3>
      ${highest ? row(highest.item, Math.round(highest.ratio * 100) + '%') +
        '<small>Суммарная нагрузка за месяц с учётом активности в процентах от порога стирки. Учитываются и уже выстиранные вещи.</small>'
        : '<p>Для этих вещей не задан порог стирки.</p>'}`
      : '<p>За этот месяц нет отметок. Выберите день в календаре и отметьте, что носили.</p>'}
    <details class="fold"><summary>Не носил в этом месяце · ${unused.length}</summary>
      ${unused.length ? cards(unused) : (db.items.length ? '<p>Вы носили весь гардероб.</p>' : '<p>Шкаф пока пуст.</p>')}</details>
    <small>Весь гардероб · ${amount(db.items.length)} · ${money(db.items.reduce((s, i) => s + i.price, 0))}</small>
    ${action('settings', 'settings', 'Настройки и резервная копия', 'secondary full')}`, 'report')
}
function settings() {
  modal(
    'Мой гардероб',
    `<p>Данные хранятся на устройстве. Перед удалением приложения или сменой телефона сохраните копию. Она содержит фотографии и историю в открытом виде.</p>
 ${action('backup', 'download', 'Сохранить копию', 'primary full')}
 <label class="secondary full">${icon('upload')} Восстановить из файла<input hidden id="restore" type="file" accept="application/json,.json"></label>
 <h3>Личные данные</h3><p>Фото обрабатываются на этом устройстве. Для прогноза отправляются только город или округлённые координаты в Open-Meteo. Место хранится отдельно от копии.</p>
 ${action('location', 'cloud-sun', 'Настройки погоды', 'secondary full')}
 <div id="webUpdates" hidden>
   <h3>Обновления</h3>
   <p id="offlineStatus" role="status"></p>
   <button id="checkUpdate" type="button" class="secondary full">${icon('refresh-cw',18)}Проверить обновления</button>
 </div>
 <p>Шкаф · 3.8 · Manrope, Lucide, OGL, Three.js, MobileNetV3, U²-Net и ONNX Runtime</p>
 <p>3D-примерка · OGL, аватар и одежда MakeHuman (CC0), сетка лица MediaPipe (Apache 2.0), материалы Poly Haven (CC0).</p>
 <p>База сочетаний — Fashionpedia Consortium, разметка 2020, CC BY 4.0. Отбор и группировка по типу и крою. Фотографии теста — Burst by Shopify.</p>
 <p>FashionCLIP · Patrick John Chia, MIT. FitCheck OutfitTransformer · Erenalp Tunay, CC BY-NC 4.0. Для некоммерческого использования.</p>`,
  )
  const status = $('#offlineStatus')
  if (window.Android?.checkUpdates) {
    $('#webUpdates').hidden = false
    status.textContent = 'Проверяем GitHub при запуске и в фоне. Для фоновых оповещений разрешите уведомления в настройках Android.'
    $('#checkUpdate').onclick = () => window.Android.checkUpdates()
    return
  }
  if (document.querySelector('link[rel=manifest]')) {
    $('#webUpdates').hidden = false
    status.textContent = document.documentElement.dataset.offline || 'Подготовка офлайн-версии…'
  }
}
async function backup() {
  let json
  try {
    json = JSON.stringify(await withImages(db))
  } catch (e) {
    return toast(e.message)
  }
  if (window.Android) {
    window.Android.exportJson(json)
    return
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  a.download = 'garderob-' + today() + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
function toggle(arr, k) {
  if (arr.includes(k)) arr.splice(arr.indexOf(k), 1)
  else arr.push(k)
}
// Leave horizontal lists, interactive previews and nested dialogs to their own gestures.
let swipe
document.addEventListener('touchstart', (e) => {
  swipe = null
  if (!db || saveLock || e.touches.length !== 1 ||
      e.target.closest('input, select, textarea, .moodSwipe, [contenteditable], [role="slider"]')) return
  const editor = sheet.open && mode === 'editor' && !editing && e.target.closest('dialog') === sheet
  if (sheet.open ? !editor || (sheet.scrollTop > 0 && !e.target.closest('header'))
    : !e.target.closest('#shell') || document.querySelector('dialog[open]')) return
  for (let node = e.target; node && node !== document.body; node = node.parentElement) {
    const css = getComputedStyle(node)
    if (css.touchAction === 'none' ||
        (node.scrollWidth > node.clientWidth + 2 && /auto|scroll/.test(css.overflowX))) return
  }
  const point = e.touches[0]
  swipe = { x: point.clientX, y: point.clientY, editor, start: e.timeStamp, page: tab }
}, { passive: true })
document.addEventListener('touchcancel', () => { swipe = null })
document.addEventListener('touchend', (e) => {
  const start = swipe
  swipe = null
  if (!start || saveLock || e.touches.length || e.timeStamp - start.start > 850 ||
      !e.target.isConnected || tab !== start.page) return
  const dx = e.changedTouches[0].clientX - start.x
  const dy = e.changedTouches[0].clientY - start.y
  if (start.editor) {
    if (mode === 'editor' && dy > 85 && dy > Math.abs(dx) * 1.6) close()
    return
  }
  if (sheet.open || Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 1.6) return
  const next = tab - Math.sign(dx)
  if (next >= 0 && next < tabs.length) navigate(next)
}, { passive: true })

function navigate(n) {
  if (tab === 4 && n !== 4) planner.stop()
  close()
  tab = n
  render()
  window.scrollTo(0, 0)
}
function handle(a, k, v) {
  if (a.startsWith('ai-')) return planner.handle(a.slice(3), k, v)
  const i = find(k),
    l = findLook(k)
  switch (a) {
    case 'fitting':
      return tryOn(i ? [i] : [])
    case 'fitDraft':
      return tryOn(draft.parts.map((p) => find(p.id)))
    case 'fitLook':
      return tryOn(l.parts.map((p) => find(p.id)))
    case 'close':
      return close()
    case 'tab':
      return navigate(+k)
    case 'view':
      view = +k
      return render()
    case 'cat':
      cat = +k
      return render()
    case 'weather':
      return forecastSheet()
    case 'location':
      return settingsWeather()
    case 'reloadWeather':
      return refreshForecast(place, true)
    case 'locate':
      return refreshForecast({ auto: true }, true)
    case 'town':
      return refreshForecast(towns[+k], true)
    case 'forgetWeather':
      weatherGeneration++
      weatherBusy = false
      place = sky = null
      weatherError = ''
      try {
        localStorage.removeItem('forecast')
      } catch {}
      return navigate(0)
    case 'newForWeather':
      return formItem(item('tee'), false)
    case 'weatherLook': {
      if (!freshSky()) return settingsWeather()
      const ids = outfitFor(db.items, sky)
        .map((r) => r.pick?.id)
        .filter(Boolean)
      if (!hasBase(ids.map(find))) return forecastSheet()
      return build(look('По погоде · ' + fmt(today()), ids))
    }
    case 'styleLook':
      return handle('random', k)
    case 'styleSearch':
    case 'search':
      filter = { text: '', status: 'Все', season: 'Любой' }
      return search(k)
    case 'add':
    case 'shoot':
    case 'pick': {
      const preset =
        i ||
        (cat
          ? db.items.find(
              (x) =>
                shelfName(x) ===
                [...new Set(db.items.map(shelfName))].sort((a, b) => a.localeCompare(b, 'ru'))[cat - 1],
            )
          : null)
      const row = item(preset?.style || 'tee')
      if (preset) row.customType = preset.customType
      formItem(row, false, !!preset)
      if (a !== 'add') $(a === 'shoot' ? '#camera' : '#gallery').click()
      return
    }
    case 'touchup':
      return brush()
    case 'recut':
    case 'regenerate': {
      const [head, b64] = draft.photo.split(',')
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
      return processPhoto(new File([bytes], 'photo.jpg', { type: head.split(':')[1].split(';')[0] })).catch(
        () => toast('Не удалось обработать фото'),
      )
    }
    case 'edit':
      return editItem(i)
    case 'display':
      if (k === 'cut' && !draft.cut) return handle('recut')
      draft.view = k
      return preview()
    case 'color': {
      const field = $('[name=color]')
      field.value = k
      field.dispatchEvent(new Event('input', { bubbles: true }))
      return
    }
    case 'toggleBack':
      if(mode==='editor'){
        const box=$('#backShot')
        box.hidden=!box.hidden
        $('[data-a=toggleBack]').setAttribute('aria-expanded',String(!box.hidden))
      }
      return
    case 'removeBack':
      if(mode==='editor'){
        delete draft.backCut
        backPreview()
      }
      return
    case 'noPhoto':
      if (mode === 'editor') {
        photoJob++
        inspector.photo(null)
      }
      draft.photo = ''
      draft.cut = ''
      draft.matte = ''
      mask = null
      draft.view = 'shape'
      return mode === 'editor' ? preview() : paintBoard()
    case 'detail':
      return detail(i)
    case 'fav':
      return commit(
        () => (i.fav = !i.fav),
        i.fav ? 'Убрано из избранного' : 'В избранном',
        () => detail(i),
      )
    case 'delete':
      return confirmBox(
        'Удалить вещь?',
        'Исчезнут её история и фото. Из образов вещь будет убрана. Пустые образы удалятся.',
        'remove:' + k,
      )
    case 'remove':
      return commit(() => {
        removeItem(db, k)
        cat = 0
      }, 'Вещь удалена')
    case 'wear':
      return log(today(), [i.id])
    case 'editWear':
      return log(i.sessions.find((s) => s.id === v).day, [i.id], v)
    case 'deleteWear':
      return confirmBox('Удалить отметку?', 'Нагрузка будет пересчитана.', 'removeWear:' + k + ':' + v)
    case 'removeWear':
      return commit(() => removeWear(i, v), 'Отметка удалена')
    case 'duration':
      $('#wearForm').elements.hours.value = k
      return impact()
    case 'log':
      return log(today())
    case 'toggle':
      toggle(selected, k)
      return selection()
    case 'status':
      return status(i)
    case 'set':
      return commit(() => changeStatus(i, v), 'Статус изменён')
    case 'batch':
      return commit(
        () =>
          db.items
            .filter((x) => x.status === k)
            .forEach((x) => changeStatus(x, k === 'basket' ? 'washing' : 'washed')),
        'Статус изменён',
      )
    case 'basket': {
      const rows = db.items.filter((x) => x.status === 'clean')
      return modal('В корзину', rows.length ? cards(rows, 'put') : '<p>В шкафу нет чистых вещей</p>')
    }
    case 'put':
      return handle('set', k, 'basket')
    case 'random': {
      const tag = k || $('#build')?.dataset.style || $('[name=stylePick]')?.value || ''
      const ids = suggest(db.items.filter((row) => matchesStyle(row, tag)), $('[name=seasonPick]')?.value)
      if (!ids.length) return toast('Нужны чистые верх и низ или платье с выбранными параметрами')
      if (mode === 'builder') {
        draft.parts = look('', ids).parts
        focusPart = ids[0]
        return paint()
      }
      return build(look(aesthetics[tag] || '', ids), tag)
    }
    case 'build':
      return build(l)
    case 'part':
      if (!draft.parts.some((p) => p.id === k))
        draft.parts.push(look('', [...draft.parts.map((p) => p.id), k]).parts.at(-1))
      focusPart = k
      return paint()
    case 'smaller':
    case 'larger':
    case 'turn':
    case 'drop': {
      const p = draft.parts.find((x) => x.id === focusPart)
      if (!p) return toast('Выберите вещь')
      if (a === 'turn') p.a = (p.a + 15) % 360
      else if (a === 'drop') {
        draft.parts = draft.parts.filter((x) => x !== p)
        focusPart = draft.parts[0]?.id
      } else p.w = Math.max(15, Math.min(95, p.w + (a === 'larger' ? 5 : -5)))
      return paint()
    }
    case 'openLook':
      return showLook(l)
    case 'wearLook':
      return log(
        today(),
        l.parts.map((x) => x.id),
      )
    case 'delLook':
      return confirmBox(
        'Удалить образ?',
        'Планы с этим образом будут удалены. Вещи останутся.',
        'removeLook:' + k,
      )
    case 'removeLook':
      return commit(() => removeLook(db, k), 'Образ удалён')
    case 'schedule':
      return modal(
        'Запланировать образ',
        `<form id="schedule">${input('Дата', 'date', today(), 'type="date" required')}<input hidden name="ref" value="${k}"><p>На день можно выбрать один образ. Новый заменит прежний.</p><button class="primary full">Запланировать</button></form>`,
      )
    case 'boards':
      view = 1
      return navigate(1)
    case 'packing':
      return packing(k)
    case 'savePacking':
      return commit(() => {
        db.boards.find((b) => b.id === draft.id).packed = selected
      }, 'Список сохранён')
    case 'board':
      return board(k)
    case 'wish':
      return board(k, true)
    case 'pinItem':
      toggle(draft.items, k)
      return paintBoard()
    case 'pinLook':
      toggle(draft.looks, k)
      return paintBoard()
    case 'delBoard':
      return confirmBox('Удалить запись?', 'Это действие нельзя отменить.', 'removeBoard:' + k)
    case 'removeBoard':
      return commit(() => {
        const list = view === 1 ? 'boards' : 'wishes'
        db[list] = db[list].filter((b) => b.id !== k)
      }, 'Удалено')
    case 'day':
      day = k
      return navigate(2)
    case 'selectDay':
      day = k
      return render()
    case 'month': {
      const d = asDate(day)
      d.setDate(1)
      d.setMonth(d.getMonth() + Number(k))
      day = dateKey(d)
      return render()
    }
    case 'plan':
      return modal(
        'План на ' + fmt(day),
        db.looks.length
          ? gallery(db.looks, 'choose')
          : empty('Пока нет образов', 'Сначала сохраните комплект', action('build', 'plus', 'Собрать образ')),
      )
    case 'choose':
      return commit(() => (db.plans[day] = k), 'Запланировано')
    case 'unplan':
      return commit(() => delete db.plans[day], 'План снят')
    case 'stats':
      return stats()
    case 'logDay':
      return log(day)
    case 'settings':
      return settings()
    case 'backup':
      return backup()
    case 'restore':
      return commit(
        () => {
          db = draft
          cat = 0
        },
        'Гардероб восстановлен',
        () => {
          planner.reset()
          navigate(0)
        },
      )
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]')
  if (b && !saveLock) handle(...b.dataset.a.split(':'))
})
document.addEventListener('change', async (e) => {
  if (e.target.name?.startsWith('ai-')) {
    const field = e.target
    return planner.update(field.name.slice(3), field.type === 'checkbox' ? field.checked : field.value)
  }
  const file = e.target.files?.[0]
  if (!file) return
  const target = e.target
  target.value = ''
  try {
    if (target.id === 'inspiration') {
      const { photo } = await readPhoto(file, false)
      const source = await readReference(photo)
      if (target.isConnected) planner.update('reference',source)
      return
    }
    if (target.id === 'restore') {
      const data = upgrade(JSON.parse(await file.text()))
      if (!target.isConnected) return
      draft = data
      return confirmBox(
        'Восстановить копию?',
        amount(data.items.length) + ' в файле. Текущий гардероб будет полностью заменён.',
        'restore',
        'Восстановить',
      )
    }
    if (mode === 'editor' && ['backCamera','backGallery'].includes(target.id))return await processBack(file)
    if (mode === 'editor') return await processPhoto(file)
    const submit = target.form.querySelector('button:not([type])')
    submit.disabled = true
    try {
      const { photo } = await readPhoto(file, false)
      if (target.isConnected) {
        draft.photo = photo
        paintBoard()
      }
    } finally {
      submit.disabled = false
    }
  } catch (e) {
    toast(
      target.id === 'restore'
        ? 'Некорректный файл копии'
        : 'Не удалось прочитать фото. Выберите JPG или PNG до 32 МБ.',
    )
  }
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  const form = e.target,
    f = Object.fromEntries(new FormData(form))
  const key = form.id
  if (key === 'constraints') return planner.handle('apply')
  if (key === 'city') return findTown(f.city)
  if (key === 'wearForm') {
    if (!selected.length) return toast('Выберите вещи')
    return commit(() => {
      for (const key of selected) recordWear(find(key), f.day, Number(f.hours), f.level, sessionRef)
      const rows = selected.map(find)
      if (form.dataset.outfit === signature(rows)) addReaction(db,'wear',rows)
    }, 'Записано в календарь')
  }
  if (key === 'item') {
    if (form.querySelector('button:not([type])').disabled || form.dataset.backBusy) return
    if (!f.style) return $('#chooseType').click()
    const row = {
      ...draft,
      ...f,
      name: f.name.trim() || styles[f.style][0],
      customType: f.customType.trim(),
      warmth: Number(f.warmth),
      waterproof: !!f.waterproof,
      price: Number(f.price),
      limit: Number(f.limit),
    }
    return commit(
      () => {
        if (editing) db.items[db.items.findIndex((i) => i.id === row.id)] = row
        else {
          db.items.unshift(row)
        }
        cat = 0
      },
      'Вещь сохранена',
      () => {
        if (!editing) navigate(0)
      },
    )
  }
  if (key === 'schedule')
    return commit(
      () => {
        day = f.date
        db.plans[day] = f.ref
      },
      'Запланировано',
      () => navigate(2),
    )
  if (key === 'build' && !draft.parts.length) return toast('Добавьте вещь в образ')
  const list = key === 'build' ? db.looks : key === 'board' ? db.boards : db.wishes
  draft.name = f.name.trim() || 'Образ ' + (list.length + 1)
  if (key !== 'build') draft.notes = f.notes
  return commit(
    () => {
      const idx = list.findIndex((l) => l.id === draft.id)
      if (idx < 0) list.unshift(draft)
      else list[idx] = draft
      if (key === 'build') view = 0
    },
    'Сохранено',
    () => navigate(1),
  )
})
window.goBack = () => {
  if ($('#fitting')?.open) {
    $('#fitting').close()
    return true
  }
  if ($('#types')?.open) {
    $('#types').close()
    return true
  }
  if (sheet.open) close()
  else if (tab || cat) {
    cat = 0
    navigate(0)
  } else return false
  return true
}
sheet.addEventListener('cancel', (e) => {
  e.preventDefault()
  close()
})
try {
  observePictures()
  const saved = await openDB({ lazy: true })
  const legacy = saved?.version === 1
  db = upgrade(saved ?? blank(), true)
  if (legacy) await save(db)
  render()
  refreshIfNeeded()
} catch (e) {
  console.error(e)
  main.innerHTML =
    '<h2>Не удалось открыть гардероб</h2><p>Проверьте свободное место и доступ к хранилищу браузера. Сохраните данные приложения.</p>' +
    btn('retry', 'Повторить', 'secondary')
  $('button').onclick = () => location.reload()
}
