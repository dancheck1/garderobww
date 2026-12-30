import { styles, drawing } from './art.js'
const typeGroups = [
  ['Верх', 'shirt', '#8292cc'],
  ['Низ', 'jeans', '#556886'],
  ['Обувь', 'shoe', '#b99574'],
  ['Верхняя одежда', 'jacket', '#699887'],
  ['Платья', 'dress', '#c18199'],
  ['Аксессуары', 'bag', '#b4876c'],
  ['Бельё', 'socks', '#948ac7'],
]
const typeAliases = {
  tee: 'футболки t-shirt tshirt',
  shirt: 'рубашка рубашки сорочка shirt',
  hoodie: 'толстовка кенгуру худи hoodie',
  sweat: 'толстовка кофта свитшоты',
  knit: 'вязаная кофта свитера свитеры',
  jumper: 'пуловер кофта джемперы',
  long: 'футболка с длинным рукавом лонг',
  blouse: 'блуза блузки',
  tank: 'топ майки',
  coat: 'плащ тренч',
  jacket: 'ветровка парка куртки косуха',
  pants: 'штаны классические',
  jogger: 'джоггеры спортивки треники штаны спортивные',
  jeans: 'джинса denim',
  shoe: 'кроссы кроссовок спортивная обувь',
  sneaker: 'кед сникеры',
  loafer: 'лоферы балетки мокасины',
  sandal: 'босоножки шлепки',
  bag: 'рюкзак шопер сумки',
  hat: 'бейсболка',
  underwear: 'трусы бюстгальтер',
  scarf: 'платок палантин',
  boot: 'ботильоны',
  blazer: 'жакет блейзер',
  dress: 'сарафан',
}
const foldType = (s) => s.toLowerCase().replaceAll('ё', 'е').trim()
export function matchingTypes(query) {
  const words = foldType(query).split(/\s+/)
  return Object.keys(styles)
    .filter((key) => {
      const [name, group, plural] = styles[key]
      const terms = foldType([name, plural, group, typeAliases[key] || ''].join(' '))
      return words.every((w) => terms.includes(w))
    })
    .sort(
      (a, b) =>
        Number(foldType(styles[b][0]).startsWith(words[0])) -
        Number(foldType(styles[a][0]).startsWith(words[0])),
    )
}
export function attachPicker(form, items, icon) {
  const input = form.elements.namedItem('style')
  const trigger = form.querySelector('#chooseType')
  const guesses = form.querySelector('#guesses')
  const picker = document.createElement('dialog')
  picker.id = 'types'
  picker.setAttribute('aria-labelledby', 'typeTitle')
  picker.onclose = () => {
    if (!picker.open) picker.remove()
  }
  const recent = [...new Set(items.map((i) => i.style))].slice(0, 4)
  let group = '',
    hints = []
  function update() {
    trigger.innerHTML =
      '<span>' + (styles[input.value]?.[0] || 'Выберите тип') + '</span>' + icon('chevron-right', 18)
    trigger.classList.toggle('picked', !!input.value)
    guesses.innerHTML = hints.length
      ? '<div class="guessTitle">' +
        icon('sparkles', 16) +
        ' Похоже на</div><div class="guessRow">' +
        hints.map((k) => option(k, false)).join('') +
        '</div>'
      : ''
  }
  function option(key, art = true) {
    const [name, category] = styles[key]
    const tint =
      {
        tee: '#eee2d5',
        jumper: '#7b94ae',
        knit: '#be9072',
        hoodie: '#8ca797',
        sweat: '#b8a4c6',
        polo: '#718e90',
        tank: '#c3ae99',
        long: '#83789e',
        cardigan: '#986876',
        blouse: '#d5b9ab',
        jeans: '#5b78a5',
        pants: '#847e78',
        shorts: '#788a72',
        skirt: '#ae7d88',
        coat: '#ba9778',
        down: '#747d97',
        blazer: '#575972',
        boot: '#725548',
        sneaker: '#a05860',
        sandal: '#b09983',
        highboot: '#494548',
      }[key] || typeGroups.find(([g]) => g === category)[2]
    return (
      '<button type="button" data-type="' +
      key +
      '" aria-pressed="' +
      (input.value === key) +
      '">' +
      (art ? drawing({ style: key, color: tint }) : '') +
      '<span>' +
      name +
      '</span></button>'
    )
  }
  function choose(key, automatic = false) {
    if (!key) return
    input.value = key
    input.dispatchEvent(new CustomEvent('input', { bubbles: true, detail: { automatic } }))
    update()
    if (picker.open) picker.close()
  }
  function paint() {
    const q = picker.querySelector('input').value.trim()
    const wrap = picker.querySelector('.typeList')
    if (q || group) {
      const keys = q ? matchingTypes(q) : Object.keys(styles).filter((k) => styles[k][1] === group)
      wrap.innerHTML =
        '<button class="allGroups" type="button">' +
        icon('chevron-left', 16) +
        (q ? 'Все группы' : group) +
        '</button>' +
        (keys.length
          ? '<div class="typeGrid">' + keys.map((k) => option(k)).join('') + '</div>'
          : '<p>Такого типа пока нет. Попробуйте другое название или выберите «Другое» и укажите свою полку.</p>' +
            option('other', false))
    } else {
      wrap.innerHTML =
        (recent.length
          ? '<h3>Недавние</h3><div class="guessRow">' +
            recent.map((k) => option(k, false)).join('') +
            '</div>'
          : '') +
        '<h3>По группам</h3><div class="typeGroups">' +
        typeGroups
          .map(
            ([g, k, c]) =>
              '<button type="button" data-group="' +
              g +
              '">' +
              drawing({ style: k, color: c }) +
              '<span>' +
              g +
              '</span></button>',
          )
          .join('') +
        option('other') +
        '</div>'
    }
    picker.scrollTop = 0
  }
  trigger.onclick = () => {
    group = ''
    picker.innerHTML =
      '<header><h2 id="typeTitle">Тип вещи</h2><button class="round" type="button" aria-label="Закрыть выбор">' +
      icon('x') +
      '</button></header><section><div class="typeQuery">' +
      icon('search', 19) +
      '<input type="search" aria-label="Найти тип" placeholder="Например, джинсы" autocomplete="off"></div><div class="typeList"></div></section>'
    const field = picker.querySelector('input')
    field.oninput = paint
    field.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        if (field.value.trim()) choose(matchingTypes(field.value)[0])
      }
    }
    picker.onclick = (e) => {
      const b = e.target.closest('button')
      if (!b) return
      if (b.classList.contains('round')) return picker.close()
      if (b.dataset.type) return choose(b.dataset.type)
      field.value = ''
      group = b.dataset.group || ''
      if (group === 'Платья') return choose('dress')
      paint()
    }
    paint()
    document.body.append(picker)
    picker.showModal()
  }
  guesses.onclick = (e) => choose(e.target.closest('[data-type]')?.dataset.type)
  update()
  return (keys, auto = false) => {
    hints = keys
    if (auto && keys.length && !input.value && !picker.open) return choose(keys[0], true)
    update()
  }
}
