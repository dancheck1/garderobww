// Each garment has its own cloth gradients, so several colours can share a shelf.
// Name, outfit slot, shelf label, suggested weighted hours, warmth (1 to 5)
export const styles = {
  tee: ['Футболка', 'Верх', 'Футболки', 8, 1],
  shirt: ['Рубашка', 'Верх', 'Рубашки', 16, 2],
  jumper: ['Джемпер', 'Верх', 'Джемперы', 32, 3],
  knit: ['Свитер', 'Верх', 'Свитеры', 40, 4],
  hoodie: ['Худи', 'Верх', 'Худи', 32, 3],
  sweat: ['Свитшот', 'Верх', 'Свитшоты', 32, 3],
  polo: ['Поло', 'Верх', 'Поло', 12, 2],
  tank: ['Майка', 'Верх', 'Майки', 8, 1],
  long: ['Лонгслив', 'Верх', 'Лонгсливы', 16, 2],
  cardigan: ['Кардиган', 'Верх', 'Кардиганы', 40, 4],
  blouse: ['Блузка', 'Верх', 'Блузки', 16, 2],
  jacket: ['Куртка', 'Верхняя одежда', 'Куртки', 120, 4],
  windbreaker: ['Ветровка', 'Верхняя одежда', 'Ветровки', 80, 2],
  coat: ['Пальто', 'Верхняя одежда', 'Пальто', 0, 4],
  down: ['Пуховик', 'Верхняя одежда', 'Пуховики', 0, 5],
  blazer: ['Пиджак', 'Верхняя одежда', 'Пиджаки', 0, 2],
  pants: ['Брюки', 'Низ', 'Брюки', 40, 3],
  jeans: ['Джинсы', 'Низ', 'Джинсы', 64, 3],
  skirt: ['Юбка', 'Низ', 'Юбки', 32, 2],
  shorts: ['Шорты', 'Низ', 'Шорты', 24, 1],
  jogger: ['Спортивные брюки', 'Низ', 'Спортивные брюки', 24, 3],
  dress: ['Платье', 'Платья', 'Платья', 16, 2],
  shoe: ['Кроссовки', 'Обувь', 'Кроссовки', 0, 2],
  sneaker: ['Кеды', 'Обувь', 'Кеды', 0, 2],
  loafer: ['Туфли', 'Обувь', 'Туфли', 0, 2],
  sandal: ['Сандалии', 'Обувь', 'Сандалии', 0, 1],
  boot: ['Ботинки', 'Обувь', 'Ботинки', 0, 4],
  highboot: ['Сапоги', 'Обувь', 'Сапоги', 0, 4],
  underwear: ['Бельё', 'Бельё', 'Бельё', 8, 1],
  socks: ['Носки', 'Бельё', 'Носки', 8, 2],
  bag: ['Сумка', 'Аксессуары', 'Сумки', 0, 1],
  hat: ['Кепка', 'Аксессуары', 'Кепки', 0, 1],
  cap: ['Шапка', 'Аксессуары', 'Шапки', 64, 4],
  scarf: ['Шарф', 'Аксессуары', 'Шарфы', 64, 4],
  other: ['Другое', 'Аксессуары', 'Другое', 0, 2],
}
export const palette = [
  '#fcf9ef',
  '#d6c1a2',
  '#975640',
  '#ec9e8f',
  '#972f3a',
  '#d5a649',
  '#8e9b71',
  '#375f51',
  '#a4c7dd',
  '#537899',
  '#293852',
  '#aa91bb',
  '#a3a29b',
  '#303031',
]
let serial = 0
export function drawing({ style: s, color: c, stripe }, hang = false) {
  const type = s
  s =
    {
      jumper: 'knit',
      long: 'knit',
      hoodie: 'knit',
      cardigan: 'knit',
      sweat: 'knit',
      polo: 'shirt',
      blouse: 'shirt',
      tank: 'tee',
      windbreaker: 'jacket',
      blazer: 'jacket',
      down: 'jacket',
      jogger: 'pants',
      highboot: 'boot',
    }[s] || s
  const n = 'u' + ++serial,
    id = (k) => 'url(#' + n + k + ')'
  const top = ['tee', 'knit', 'shirt', 'jacket', 'coat', 'dress'].includes(s)
  const mid = ['pants', 'jeans', 'skirt', 'shorts'].includes(s)
  const dark = '#271d19',
    light = '#fff'
  const path = (d, fill = 'none', stroke = 'none', w = 1, o = 1) =>
    `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" opacity="${o}"/>`
  const line = (d, w = 1, o = 0.3, col = dark) => path(d, 'none', col, w, o)
  const cloth = (d, texture = true) =>
    path(d, c, dark, 0.55) +
    path(d, id('f')) +
    path(d, id('g')) +
    (texture ? path(d, id('weave')) : '') +
    (stripe ? path(d, id('stripe')) : '')
  const mirror = (a) => a + '<g transform="translate(120 0) scale(-1 1)">' + a + '</g>'
  const dot = (x, y, r = 1.6, fill = '#eee5cf') =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="#352e26" stroke-width=".5"/>`
  const stops = [
    [0, 0.18],
    [6, -0.19],
    [12, 0.01],
    [19, 0.21],
    [24, -0.1],
    [30, -0.03],
    [35, 0.12],
    [43, -0.11],
    [53, 0],
    [61, 0.07],
    [68, -0.1],
    [74, 0],
    [81, 0.23],
    [85, 0.03],
    [92, -0.13],
    [100, 0.24],
  ]
  let out = `<defs><linearGradient id="${n}f">${stops.map(([p, v]) => `<stop offset="${p}%" stop-color="${v > 0 ? dark : light}" stop-opacity="${Math.abs(v)}"/>`).join('')}</linearGradient>
 <linearGradient id="${n}g" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".24"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset=".93" stop-color="#231913" stop-opacity=".09"/><stop offset="1" stop-color="#231913" stop-opacity=".2"/></linearGradient>
 <pattern id="${n}weave" width="2.1" height="2.1" patternUnits="userSpaceOnUse">${line(s === 'knit' ? 'M1 0v3' : 'M0 0l2 2', 0.6, 0.12)}</pattern>
 <pattern id="${n}stripe" width="12" height="10" patternUnits="userSpaceOnUse">${line('M0 6h12', 3, 0.96, '#253744')}</pattern></defs>`
  if (hang && (top || mid)) {
    out +=
      line('M55 5a5 5 0 1 1 7 5q-2 1-2 4v4', 2.4, 0.85, '#504433') + line('M56 3q5-6 8 1', 0.9, 0.8, light)
    out += line('M60 16L19 34H101L60 16', 5, 1, '#986035') + line('M60 15L19 33H101L60 15', 3, 1, '#d59d63')
  }
  if (top) {
    const short = type === 'polo' || s === 'tee' || s === 'dress',
      long = s === 'coat' || s === 'dress',
      collar = ['shirt', 'jacket', 'coat'].includes(s)
    const end = long ? 137 : s === 'knit' ? 110 : 119
    const sleeves = short
      ? 'M36 25L19 31 1 65 21 75 36 52Z'
      : 'M33 25Q19 27 16 38L7 79 4 111 19 115 30 81 39 34Z'
    if (type !== 'tank')
      out += mirror(
        cloth(sleeves) + line(short ? 'M3 62L23 72' : 'M5 104L21 108M10 80l11 6-10-3m4-32 6 14', 1, 0.26),
      )
    let body =
      'M42 22Q60 28 78 22L95 30Q90 50 92 70L' +
      (long ? 106 : 94) +
      ' ' +
      end +
      'Q82 ' +
      (end + 4) +
      ' 61 ' +
      end +
      'Q43 ' +
      (end + 3) +
      ' ' +
      (long ? 14 : 26) +
      ' ' +
      end +
      'L28 70Q30 44 25 30Z'
    out +=
      cloth(body) +
      mirror(path('M27 33Q28 61 39 53L32 62 37 93 29 111 27 90Z', dark, 'none', 0, 0.085)) +
      line('M26 ' + (end - 4) + 'q19 3 35 0t33 0', 0.85)
    out +=
      path('M42 22Q60 18 78 22Q77 39 60 41Q43 38 42 22', c) +
      path('M42 22Q60 18 78 22Q77 39 60 41Q43 38 42 22', dark, 'none', 0, 0.34) +
      path('M54 23h12v5H54Z', '#f3eee1')
    if (collar) {
      out += line('M60 39V' + end, 4, 0.2) + line('M61 39V' + end, 1, 0.6, light)
      out += mirror(
        cloth(s === 'coat' ? 'M42 20L30 32 41 35 34 40 60 79 60 41Z' : 'M42 20L34 29 43 47 60 40Z', false),
      )
      for (let y = s === 'coat' ? 81 : 47; y < end - 4; y += 15)
        out += dot(60, y, 1.7, s === 'shirt' ? '#fbfdfa' : '#594739')
      if (s === 'jacket')
        out += mirror(cloth('M31 54H51V76L41 80 31 76Z') + line('M31 60L41 64 51 60') + dot(41, 61))
      if (s === 'shirt') out += line('M69 56h17v18l-9 4-8-4Z')
    } else out += line('M42 22C45 47 75 47 78 22', 6, 1, c) + line('M39 22C42 51 78 51 81 22', 1, 0.4)
    if (s === 'dress') out += line('M28 66Q60 71 92 66', 5, 0.4)
    if (type === 'hoodie') {
      out +=
        cloth('M31 35Q20 16 60 17Q100 16 89 35L60 49Z') +
        path('M39 25Q60 18 81 25L60 43Z', dark, 'none', 0, 0.38)
      out += cloth('M42 73H78L86 94H34Z') + line('M55 45L53 64M65 45L66 59', 2, 0.8, light)
    }
    if (type === 'cardigan')
      out += line('M42 23L60 61L78 23M60 61V107', 5, 0.62, light) + dot(60, 73) + dot(60, 89)
    if (type === 'blouse')
      out += cloth('M60 42L43 34V51L60 42L77 34V51Z') + line('M60 42L49 68M60 42L71 68', 4, 0.8, c)
    if (type === 'knit')
      out += cloth('M40 20H80L78 39Q60 46 42 39Z') + line('M28 59L44 72L60 59L76 72L92 59', 6, 0.65, light)
    if (type === 'sweat') out += line('M28 61H92M28 73H92', 7, 0.64, light)
    if (type === 'blazer') out += mirror(cloth('M42 22L29 37L43 38L34 44L60 82L58 43Z'))
    if (type === 'windbreaker') out += line('M20 46L60 84L100 46', 7, 0.9, light)
    if (type === 'down')
      out += Array.from({ length: 5 }, (_, i) => line('M27 ' + (48 + i * 14) + 'q34 6 66 0', 3, 0.37)).join(
        '',
      )
    if (s === 'knit' && type !== 'long')
      out += line('M27 106Q60 110 93 106', 8, 1, c) + line('M27 101Q60 105 93 101')
  } else if (mid) {
    const end = s === 'shorts' ? 91 : 143
    out += cloth(
      s === 'skirt' ? 'M30 30H90L109 115Q60 126 11 115Z' : `M27 30H93L99 ${end}H65L60 76 54 ${end}H21Z`,
    )
    if (s === 'skirt') out += mirror(line('M39 39L25 116M48 38L42 116M55 38L53 116', 3, 0.18))
    else
      out += mirror(
        line(
          `M23 ${end - 5}h30M30 41L25 ${end}M48 40Q47 55 27 59`,
          1.5,
          0.56,
          s === 'jeans' ? '#d8ae6f' : dark,
        ),
      )
    out +=
      line('M27 39H93M60 39v26q7-1 7-10V39', 1.3) +
      dot(60, 35, 2, '#ac8c56') +
      mirror(path('M37 28h6v10h-6Z', '#716455', dark, 0.6) + line('M38 30h4', 2, 0.7, light))
    if (type === 'jogger')
      out += mirror(line('M32 43L27 138', 4, 0.8, light)) + line('M59 39L52 58M61 39L68 58', 3, 0.85, light)
  } else if (s === 'bag') {
    out +=
      line('M36 64C32 3 88 3 84 64', 7, 1, c) +
      line('M36 64C32 3 88 3 84 64', 1.4, 0.6) +
      cloth('M16 53H104L111 122Q60 128 9 122Z') +
      mirror(line('M36 54v22', 6, 0.35) + dot(36, 74, 2.4, '#edc576')) +
      line('M18 60h84M14 117h92') +
      path('M53 88h14v4H53Z', '#d4b377')
  } else if (s === 'cap') {
    out +=
      cloth('M20 92V79C20 16 100 16 100 79V92Z') +
      cloth('M16 82H104V106H16Z') +
      line('M60 39V82M55 39Q32 47 33 82M65 39Q88 47 87 82')
  } else if (s === 'other') {
    out += cloth('M30 50L60 23L90 50V118H30Z') + dot(60, 47, 5) + line('M40 77H80M40 86H67')
  } else if (s === 'socks') {
    out +=
      cloth('M46 29H74V88L36 119Q13 123 15 102L46 78Z') +
      cloth('M76 37H103V96L65 127Q42 131 44 110L76 86Z') +
      line('M46 41H74M76 49H103')
  } else if (s === 'scarf') {
    out += cloth('M27 29H87V115H59V55H55V125H27Z') + line('M27 43H87M27 113H55M59 103H87')
  } else if (s === 'underwear') {
    out += cloth('M12 48H108L102 104H66L60 84L54 104H18Z') + line('M13 60H107M49 60Q60 90 71 60')
  } else if (s === 'hat') {
    out +=
      cloth('M18 93Q16 36 62 39Q97 41 103 99L46 104Z') +
      cloth('M18 92Q45 89 74 105Q38 126 2 108Z') +
      line('M60 40Q39 47 40 95') +
      dot(60, 39, 4, c) +
      dot(68, 73, 10)
  } else {
    const shoe =
      type === 'sandal'
        ? cloth('M6 110Q60 119 114 110V124H6Z') + line('M35 113L55 91L75 113M18 112V89L52 96', 9, 1, c)
        : type === 'loafer'
          ? cloth('M7 86Q20 101 47 99L69 80Q75 99 108 103Q118 107 117 117L9 120Z') +
            line('M8 121H116', 5, 0.9)
          : cloth(
              s === 'boot'
                ? type === 'highboot'
                  ? 'M12 19H62L67 87Q78 100 104 102Q118 104 116 120H8Z'
                  : 'M10 45H62L67 87Q78 100 104 102Q118 104 116 120H8Z'
                : 'M8 84Q20 78 29 86Q43 93 52 74L67 78Q80 99 108 102Q117 104 117 117L9 120Z',
            ) +
            path(
              'M7 111Q78 120 117 109L116 123Q83 130 7 123Z',
              s === 'boot' ? '#382e28' : '#f8f2de',
              dark,
              0.8,
            ) +
            line('M10 119q68 7 104-1', 1) +
            (s === 'boot'
              ? line('M23 51h24l-3 32q-10 10-18 0Z', 4, 0.5)
              : line('M31 110L48 92 57 94 44 111M51 111L65 96', 4, 0.8, '#525e53') +
                line('M57 87l11-3m-6 8 11-2m-5 7 12-2', 3, 0.92, light)) +
            (type === 'sneaker' ? line('M15 102L52 103', 7, 0.84, light) : '')
    out +=
      '<g transform="translate(18 -10) scale(.84)">' +
      shoe +
      '</g><g transform="translate(-2 12) scale(.91)">' +
      shoe +
      '</g>'
  }
  return `<svg class="garment" viewBox="0 ${!top && !mid ? 14 : hang ? 0 : 17} 120 ${!top && !mid ? 120 : hang ? 148 : 130}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${out}</svg>`
}
