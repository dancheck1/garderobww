import { styles, palette, drawing } from './art.js'
import { icons } from './icons.js'
import { openDB, save } from './storage.js'
import { readPhoto } from './photo.js'
import {
  id,
  dateKey,
  blank,
  sample,
  item,
  since,
  due,
  toggleWear,
  changeStatus,
  suggest,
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
  ['chart-no-axes-column', 'Итоги'],
]
const statuses = { clean: 'В шкафу', basket: 'В корзине', washing: 'Стирается' }
const categories = ['Все', 'Верх', 'Низ', 'Обувь', 'Платья', 'Верхняя одежда', 'Аксессуары']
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
const esc = (x) =>
  String(x ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
const icon = (k, w = 22) =>
  `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]}</svg>`
const btn = (a, html, cls = '', label = '') =>
  `<button type="button" class="${cls}" data-a="${a}" ${label ? 'aria-label="' + esc(label) + '"' : ''}>${html}</button>`
const round = (a, k, title, cls = '') => btn(a, icon(k), 'round ' + cls, title)
const action = (a, k, t, cls = 'primary') => btn(a, icon(k, 19) + t, cls)
const input = (label, k, value = '', extra = '') =>
  `<label>${label}<input name="${k}" value="${esc(value)}" maxlength="160" ${extra}></label>`
const select = (label, k, options, v) =>
  `<label>${label}<select name="${k}">${Object.entries(options)
    .map(([key, t]) => `<option value="${key}" ${v === key ? 'selected' : ''}>${t}</option>`)
    .join('')}</select></label>`
const opts = (xs) => Object.fromEntries(xs.map((s) => [s, s]))
const seg = (a, labels, v) =>
  `<div class="seg">${labels.map((t, k) => btn(a + ':' + k, t, k === v ? 'on' : '')).join('')}</div>`
const empty = (title, desc, button = '') =>
  `<div class="empty">${icon('hanger', 42)}<h3>${title}</h3><p>${desc}</p>${button}</div>`
const addBtn = round('add', 'plus', 'Добавить вещь', 'green')
let db,
  tab = 0,
  cat = 0,
  view = 0,
  day = today(),
  draft,
  selected,
  focusPart,
  stageDay,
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
  mode = kind
  document.body.append($('#toast'))
  sheet.className = kind
  sheet.innerHTML = `<header><h2>${esc(title)}</h2>${round('close', 'x', 'Закрыть')}</header><section>${body}</section>`
  if (!sheet.open) sheet.showModal()
  sheet.scrollTop = 0
}
function close() {
  document.body.append($('#toast'))
  sheet.close()
  sheet.innerHTML = ''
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
    items: db.items.map((i) => ({ ...i, worn: [...i.worn], washes: [...i.washes] })),
    looks: structuredClone(db.looks),
    boards: db.boards.map((b) => ({ ...b })),
    wishes: [...db.wishes],
  }
  try {
    change()
    await save(db)
  } catch (e) {
    db = before
    toast(e.message)
    return
  } finally {
    saveLock = false
    main.removeAttribute('aria-busy')
  }
  close()
  render()
  after()
  if (msg) toast(msg)
}
function art(i, hang = false) {
  const src = i.view === 'shape' ? '' : i[i.view]
  const hook = hang
    ? '<svg class="hook" viewBox="0 0 90 30"><path d="M41 5a4 4 0 1 1 6 3l-2 2v3" fill="none" stroke="#705a45" stroke-width="2"/><path d="M11 26L45 13L79 26Z" fill="none" stroke="#bc8957" stroke-width="4" stroke-linejoin="round"/></svg>'
    : ''
  return src ? hook + `<img alt="" src="${src}" class="garment ${i.view}">` : drawing(i, hang)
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
        `<div class="row"><button class="grow" data-a="detail:${i.id}"><div class="thumb">${art(i)}</div><span>${esc(i.name)}<small>${i.worn.length ? 'Последний раз ' + fmt(i.worn.at(-1)) : 'Ещё не носил'} • ${since(i)} после стирки</small></span></button>${round('wear:' + i.id, i.worn.includes(today()) ? 'check-check' : 'check', 'Носил сегодня', i.worn.includes(today()) ? 'green' : '')}</div>`,
    )
    .join('')
}
function header(title, buttons = '', sub = '') {
  return `<header><div><h1>${title}</h1>${sub ? '<small>' + sub + '</small>' : ''}</div><aside>${buttons}</aside></header>`
}
function closet() {
  const clothes = db.items.filter((i) => !cat || styles[i.style][1] === categories[cat])
  const rows = [['Верх', 'Верхняя одежда', 'Платья'], ['Низ'], ['Обувь', 'Аксессуары']]
  const count = db.items.filter((i) => i.status !== 'clean').length
  const shelf = rows
    .map((cats, n) => {
      const items = clothes.filter((i) => cats.includes(styles[i.style][1]))
      return `<div class="shelf row${n}"><div class="rail">${items.map((i) => btn('detail:' + i.id, art(i, n < 2) + badge(i), 'slot ' + i.style, i.name + ', ' + statuses[i.status])).join('') || btn('add:' + n, icon('plus', 18), 'ghost', 'Добавить на полку')}</div></div>`
    })
    .join('')
  return (
    header(
      'Мой шкаф',
      round('search', 'search', 'Поиск и фильтры') + addBtn,
      `${amount(db.items.length)} <i>•</i> ${count} в стирке`,
    ) +
    `<div class="scroll chips">${categories.map((s, k) => btn('cat:' + k, s, k === cat ? 'on' : '')).join('')}</div>
 ${
   cat
     ? clothes.length
       ? cards(clothes)
       : empty('Пока пусто', 'Добавьте первую вещь в эту категорию', action('add', 'plus', 'Добавить вещь'))
     : '<div class="wood"><div class="inside">' + shelf + '</div></div>'
 }
 <div class="pair home">${action('build', 'sparkles', 'Собрать образ')}${action('log', 'circle-check', 'Носил сегодня', 'secondary')}</div>
 ${db.demo ? btn('demo', 'Демошкаф · Начать свой ' + icon('arrow-right', 16), 'demo') : '<div class="quick">' + action('search', 'grid-2x2', 'Все вещи', 'demo') + action('boards', 'images', 'Мои доски', 'demo') + '</div>'}`
  )
}
function render() {
  main.innerHTML = [closet, looks, calendar, laundry, stats][tab]()
  const count = db.items.filter((i) => i.status !== 'clean').length
  $('nav').innerHTML = tabs
    .map(([ic, t], k) =>
      btn(
        'tab:' + k,
        icon(ic, 23) + t + (k === 3 && count ? '<b>' + count + '</b>' : ''),
        tab === k ? 'active' : '',
      ),
    )
    .join('')
  $('.chips .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
function search() {
  modal(
    'Мои вещи',
    `<input id="query" type="search" placeholder="Название, размер, состав, бренд" value="${esc(filter.text)}">
 <div class="pair">${select('Показать', 'status', opts(['Все', 'В шкафу', 'Ещё не носил', 'Носил сегодня', 'Избранное', 'Пора стирать']), filter.status)}${select('Сезон', 'season', opts(seasons), filter.season)}</div><div id="results"></div>`,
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
  const rows = db.items.filter(
    (i) =>
      [i.name, styles[i.style][0], i.material, i.size, i.brand, i.notes]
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
function detail(i) {
  const worn = i.worn.includes(today())
  modal(
    i.name,
    `<div class="hero">${i.photo ? '<img class="garment" alt="" src="' + i.photo + '">' : art(i)}
 ${round('fav:' + i.id, 'heart', 'Избранное', i.fav ? 'liked' : '')}</div>
 <div class="info">${[styles[i.style][0], i.size, i.brand, i.season === 'Любой' ? '' : i.season].filter(Boolean).map(esc).join(' · ')}</div>
 <p>${esc(i.material)} ${esc(i.notes)}</p>
 <div class="numbers"><div><strong>${i.worn.length}</strong>Всего носок</div><div><strong>${since(i)}${i.limit ? ' / ' + i.limit : ''}</strong>После стирки</div><div><strong>${i.price && i.worn.length ? money(i.price / i.worn.length) : '—'}</strong>За носку</div></div>
 <p>${statuses[i.status]} ${due(i) && i.status === 'clean' ? ' · Пора постирать' : ''}</p>
 <div class="pair">${action('wear:' + i.id, worn ? 'undo-2' : 'check', worn ? 'Отменить носку' : 'Носил сегодня')}${action('status:' + i.id, 'washing-machine', 'Стирка', 'secondary')}</div>
 <h3>История</h3><p>${
   i.worn.length
     ? i.worn
         .slice()
         .reverse()
         .map((d) => btn('day:' + d, fmt(d) + ' ' + d.slice(0, 4), 'chip'))
         .join(' ')
     : 'Пока без носок'
 }</p>
 ${i.washes.length ? '<p>Стирки · ' + i.washes.map(fmt).join(', ') + '</p>' : ''}
 <div class="pair">${action('edit:' + i.id, 'pencil', 'Изменить', 'secondary')}${action('delete:' + i.id, 'trash-2', 'Удалить', 'plain red')}</div>`,
  )
}
function status(i) {
  modal(
    'Уход за вещью',
    `<h3>${esc(i.name)} · ${statuses[i.status]}</h3>
 ${[
   ['basket', 'В корзину'],
   ['washing', 'Стирается'],
   ['washed', 'Постирано'],
   ['clean', 'Вернуть без стирки'],
 ]
   .map(([k, t]) => btn('set:' + i.id + ':' + k, t, 'secondary full'))
   .join('')}
 <p>«Постирано» обнулит число носок после стирки и вернёт вещь в шкаф.</p>`,
  )
}
function photoInput() {
  return `<div class="pair"><label class="secondary">${icon('image', 18)} Галерея<input hidden type="file" accept="image/*" id="gallery"></label>
 <label class="secondary">${icon('camera', 18)} Камера<input hidden type="file" accept="image/*" capture="environment" id="camera"></label></div>`
}
function formItem(i, isEdit) {
  draft = { ...i }
  editing = isEdit
  modal(
    isEdit ? 'Изменить вещь' : 'Новая вещь',
    `<form id="item">
 ${db.demo && !isEdit ? '<p>Первая своя вещь заменит все демоданные.</p>' : ''}
 <div id="preview"></div>${photoInput()}
 ${input('Название', 'name', isEdit ? i.name : '', 'placeholder="Например, любимый свитер"')}
 <div class="pair">${select('Тип', 'style', Object.fromEntries(Object.entries(styles).map(([k, a]) => [k, a[0]])), i.style)}${input('Размер', 'size', i.size, 'placeholder="M, 46, 32/34"')}</div>
 <label>Цвет</label><div class="colors">${palette.map((c) => btn('color:' + c, '<i style="background:' + c + '"></i>', c === i.color ? 'pick' : '', c)).join('')}<input type="color" aria-label="Свой цвет" name="color" value="${i.color}"></div>
 <label class="tick"><input type="checkbox" name="stripe" ${i.stripe ? 'checked' : ''}> В полоску</label>
 ${input('Состав', 'material', i.material, 'placeholder="95% хлопок, 5% эластан"')}
 <div class="pair">${input('Бренд', 'brand', i.brand)}${select('Сезон', 'season', opts(seasons), i.season)}</div>
 <div class="pair">${input('Цена, ₽', 'price', i.price || '', 'type="number" step="0.01" min="0"')}${input('Носок до стирки', 'limit', i.limit, 'type="number" min="0" max="999"')}</div>
 <small>0 — без напоминания. Статус меняете вы.</small>
 ${input('Заметки и уход', 'notes', i.notes)}
 <button class="primary full">Сохранить вещь</button></form>`,
    'editor',
  )
  preview()
  $('#item').oninput = (e) => {
    const t = e.target
    if (['style', 'color', 'stripe'].includes(t.name)) {
      draft[t.name] = t.type === 'checkbox' ? t.checked : t.value
      preview()
    }
  }
}
function preview() {
  $('#preview').innerHTML =
    `<div class="hero compact">${art(draft)}</div>` +
    (draft.photo
      ? '<div class="chips">' +
        [
          ['photo', 'Фото'],
          ['cut', 'Без фона'],
          ['shape', 'Силуэт'],
        ]
          .filter(([k]) => k !== 'cut' || draft.cut)
          .map(([k, t]) => btn('display:' + k, t, draft.view === k ? 'on' : ''))
          .join('') +
        round('noPhoto', 'trash-2', 'Убрать фото') +
        '</div>'
      : '')
  $$('.colors button').forEach((b) => b.classList.toggle('pick', b.dataset.a === 'color:' + draft.color))
}
function log(d, ids) {
  stageDay = d
  selected = ids || db.items.filter((i) => i.worn.includes(d)).map((i) => i.id)
  modal(
    'Что я носил',
    `<p>${fmt(d)} · Выберите все вещи за этот день</p><div id="selection"></div>${btn('saveLog', 'Сохранить', 'primary full sticky')}`,
  )
  selection()
}
function selection() {
  $('#selection').innerHTML = cards(db.items, 'toggle', selected)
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
            `<div class="row"><button class="grow" data-a="status:${i.id}"><div class="thumb">${art(i)}</div><span>${esc(i.name)}<small>${since(i)} после стирки</small></span></button>${btn('set:' + i.id + ':' + { clean: 'basket', basket: 'washing', washing: 'washed' }[s], { clean: 'В корзину', basket: 'Стирать', washing: 'Постирано' }[s], 'chip')}</div>`,
        )
        .join('') +
      (s === 'clean'
        ? ''
        : btn('batch:' + s, s === 'basket' ? 'Стирать всё' : 'Всё постирано', 'secondary full'))
    )
  }
  const html = group('washing', 'Стирается') + group('basket', 'Корзина') + group('clean', 'Пора постирать')
  return (
    header('Стирка', round('basket', 'plus', 'В корзину', 'green')) +
    (html ||
      empty(
        'Корзина пуста',
        'Поместите вещи в корзину вручную или задайте в карточке вещи число носок до стирки.',
      )) +
    '<p>Нажмите на вещь, чтобы изменить статус вручную.</p>'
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
      select('Сезон для подбора', 'seasonPick', opts(seasons), 'Любой') +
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
                  `<h3>${esc(b.name)}</h3><div class="mood">${b.photo ? '<img src="' + b.photo + '" alt="">' : ''}${b.looks.map((k) => collage(findLook(k))).join('')}${b.items.map((k) => art(find(k))).join('')}</div><p>${esc(b.notes)}</p>`,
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
function build(l = look('', [])) {
  if (!db.items.length) return formItem(item('tee', palette[0]), false)
  draft = structuredClone(l)
  focusPart = draft.parts[0]?.id
  modal(
    findLook(l.id) ? 'Изменить образ' : 'Собрать образ',
    `<form id="build">${input('', 'name', l.name, 'placeholder="Название образа" aria-label="Название образа"')}
 <div id="work"></div><div class="scroll strip" id="rack"></div><button class="primary full">Сохранить образ</button></form>`,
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
  const dirty = l.parts.some((p) => find(p.id).status !== 'clean')
  modal(
    l.name,
    `${collage(l)}${dirty ? '<p>Часть вещей в стирке</p>' : ''}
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
    ? '<img class="ref" alt="" src="' + draft.photo + '">' + round('noPhoto', 'trash-2', 'Убрать фото')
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
 <h2>${fmt(day)}</h2>
 ${ls ? '<div class="row">' + btn('openLook:' + ls.id, collage(ls) + '<span>В планах<br>' + esc(ls.name) + '</span>', 'grow') + round('unplan', 'x', 'Убрать из плана') + '</div>' : ''}
 <div class="pair">${action('plan', 'calendar-plus', ls ? 'Сменить план' : 'План образа', 'secondary')}${day <= today() ? action('logDay', 'check', 'Что носил') : ''}</div>${cards(worn)}`
  )
}
function stats() {
  const used = db.items.filter((i) => i.worn.length).sort((a, b) => b.worn.length - a.worn.length)
  const sum = db.items.reduce((s, i) => s + i.price, 0)
  const total = db.items.length
  const days = new Set(used.flatMap((i) => i.worn))
  const month = today().slice(0, 7)
  return (
    header('Мои итоги', round('settings', 'settings', 'Настройки и копия')) +
    `<div class="summary"><small>Стоимость гардероба</small><h1>${money(sum)}</h1>
 <div class="numbers"><div><strong>${total}</strong>Вещей</div><div><strong>${db.looks.length}</strong>Образов</div><div><strong>${total ? Math.round((used.length / total) * 100) : 0}%</strong>Носил</div></div></div>
 <h3>Дневник носки</h3>
 <div class="numbers"><div><strong>${days.size}</strong>Дней всего</div><div><strong>${[...days].filter((d) => d.startsWith(month)).length}</strong>В этом месяце</div><div><strong>${db.items.reduce((s, i) => s + i.washes.length, 0)}</strong>Стирок вещей</div></div>
 <h3>Чаще всего ношу</h3>${
   used
     .slice(0, 5)
     .map((i) =>
       btn(
         'detail:' + i.id,
         '<div class="thumb">' +
           art(i) +
           '</div><span>' +
           esc(i.name) +
           '<small>' +
           (i.price ? money(i.price / i.worn.length) + ' за носку' : '') +
           '</small></span><b>× ' +
           i.worn.length +
           '</b>',
         'row grow',
       ),
     )
     .join('') || '<p>Добавьте отметку в календаре</p>'
 }
 <h3>Ещё не носил · ${total - used.length}</h3>${stack(db.items.filter((i) => !i.worn.length))}
 ${action('settings', 'settings', 'Настройки и резервная копия', 'secondary full')}`
  )
}
function settings() {
  modal(
    'Мой гардероб',
    `<p>Данные хранятся на устройстве. Перед удалением приложения или сменой телефона сохраните копию. Она содержит фотографии и историю в открытом виде.</p>
 ${action('backup', 'download', 'Сохранить копию', 'primary full')}
 <label class="secondary full">${icon('upload')} Восстановить из файла<input hidden id="restore" type="file" accept="application/json,.json"></label>
 ${db.demo ? action('demo', 'closet', 'Начать свой шкаф', 'secondary full') : ''}
 <h3>Значки на вещах</h3><p>Галочка — носил сегодня. Машинка — в корзине. Капля — стирается или пора стирать. Отметка за день учитывается один раз. В день стирки все носки считаются до неё.</p>
 <p>Шкаф · 1.0 · Manrope, Lucide</p>`,
  )
}
function backup() {
  const json = JSON.stringify(db)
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
function navigate(n) {
  close()
  tab = n
  render()
  window.scrollTo(0, 0)
}
function handle(a, k, v) {
  const i = find(k),
    l = findLook(k)
  switch (a) {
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
    case 'demo':
      return confirmBox(
        'Начать свой шкаф?',
        'Все демонстрационные вещи, образы и отметки будут удалены.',
        'reset',
        'Начать',
      )
    case 'reset':
      return commit(
        () => {
          db = blank()
          cat = 0
        },
        'Шкаф готов',
        () => navigate(0),
      )
    case 'search':
      filter = { text: '', status: 'Все', season: 'Любой' }
      return search()
    case 'add': {
      const s = k
        ? ['tee', 'pants', 'shoe'][+k]
        : Object.keys(styles).find((x) => styles[x][1] === categories[cat]) || 'tee'
      return formItem(item(s, palette[0]), false)
    }
    case 'edit':
      return formItem(i, true)
    case 'display':
      draft.view = k
      return preview()
    case 'color':
      draft.color = k
      $('[name=color]').value = k
      return preview()
    case 'noPhoto':
      draft.photo = ''
      draft.cut = ''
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
      return commit(() => removeItem(db, k), 'Вещь удалена')
    case 'wear':
      return commit(
        () => toggleWear(i, today()),
        i.worn.includes(today()) ? 'Носка отменена' : 'Отмечено за сегодня',
      )
    case 'log':
      return db.items.length ? log(today()) : handle('add')
    case 'toggle':
      toggle(selected, k)
      return selection()
    case 'saveLog':
      return commit(() => {
        for (const row of db.items)
          if (row.worn.includes(stageDay) !== selected.includes(row.id)) toggleWear(row, stageDay)
      }, 'Записано в календарь')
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
      const ids = suggest(db.items, $('[name=seasonPick]')?.value)
      if (!ids.length) return toast('Нет подходящих чистых вещей')
      if (mode === 'builder') {
        draft.parts = look('', ids).parts
        focusPart = ids[0]
        return paint()
      }
      return build(look('', ids))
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
      return log(today(), [
        ...new Set([
          ...db.items.filter((x) => x.worn.includes(today())).map((x) => x.id),
          ...l.parts.map((x) => x.id),
        ]),
      ])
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
        () => navigate(0),
      )
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]')
  if (b && !saveLock) handle(...b.dataset.a.split(':'))
})
document.addEventListener('change', async (e) => {
  const file = e.target.files?.[0]
  if (!file) return
  const target = e.target
  target.value = ''
  try {
    if (target.id === 'restore') {
      const data = validate(JSON.parse(await file.text()))
      if (!target.isConnected) return
      draft = data
      return confirmBox(
        'Восстановить копию?',
        amount(data.items.length) + ' в файле. Текущий гардероб будет полностью заменён.',
        'restore',
        'Восстановить',
      )
    }
    const submit = target.form.querySelector('button:not([type])')
    submit.disabled = true
    try {
      const data = await readPhoto(file)
      if (!target.isConnected) return
      if (mode === 'editor') {
        Object.assign(draft, data)
        preview()
      } else {
        draft.photo = data.photo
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
  if (key === 'item') {
    const row = {
      ...draft,
      ...f,
      name: f.name.trim() || styles[f.style][0],
      stripe: !!f.stripe,
      price: Number(f.price),
      limit: Number(f.limit),
    }
    return commit(
      () => {
        if (editing) db.items[db.items.findIndex((i) => i.id === row.id)] = row
        else {
          if (db.demo) db = blank()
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
  db = validate((await openDB()) ?? sample())
  render()
} catch (e) {
  console.error(e)
  main.innerHTML =
    '<h2>Не удалось открыть гардероб</h2><p>Проверьте свободное место и обновите Android System WebView. Не очищайте данные приложения.</p>' +
    btn('retry', 'Повторить', 'secondary')
  $('button').onclick = () => location.reload()
}
