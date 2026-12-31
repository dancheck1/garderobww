// Local, explainable style hints. The photo classifier supplies the type, not a style probability.
export const aesthetics = {
  casual: 'Casual', street: 'Streetwear', minimal: 'Минимализм', smart: 'Smart Casual',
  formal: 'Деловой', sport: 'Спортивный', preppy: 'Preppy', outdoor: 'Outdoor',
  grunge: 'Гранж', y2k: 'Y2K', tech: 'Techwear', classic: 'Old Money',
}

const typical = {
  tee: ['casual', 'street'], shirt: ['smart', 'formal'], jumper: ['casual', 'smart'],
  knit: ['casual', 'preppy'], hoodie: ['street', 'casual'], sweat: ['casual', 'street'],
  polo: ['preppy', 'smart'], tank: ['casual', 'sport'], long: ['casual', 'street'],
  cardigan: ['preppy', 'smart'], blouse: ['smart', 'formal'], jacket: ['casual', 'street'],
  windbreaker: ['outdoor', 'sport'], coat: ['smart', 'formal'], down: ['outdoor', 'casual'],
  blazer: ['formal', 'smart'], pants: ['smart', 'formal'], jeans: ['casual', 'street'],
  skirt: ['smart', 'casual'], shorts: ['casual', 'sport'], jogger: ['sport', 'street'],
  dress: ['casual', 'smart'], shoe: ['sport', 'casual'], sneaker: ['street', 'casual'],
  loafer: ['smart', 'formal'], sandal: ['casual'], boot: ['outdoor', 'casual'],
  highboot: ['smart', 'casual'], hat: ['street', 'sport'], cap: ['casual', 'outdoor'],
  scarf: ['casual', 'smart'], bag: ['casual'],
}
const cues = [
  ['grunge', /гранж|grunge|рван[а-яё]* джинс|косух|панк|потёртост/],
  ['tech', /techwear|техвир|техвэр|тактическ|карго|cargo/],
  ['y2k', /y2k|низк[а-яё]* посадк|стразы|велюр|кроп[ -]?топ/],
  ['street', /streetwear|оверсайз|oversize|бэгги|baggy|скейт/],
  ['preppy', /preppy|преппи|аргайл|в ромб|оксфорд/],
  ['outdoor', /outdoor|треккинг|мембран|походн|горнолыж|gore.tex/],
  ['sport', /спорт|бегов|фитнес|тренировочн|running/],
  ['formal', /делов|офисн|костюмн|смокинг/],
  ['classic', /old money|олд мани|кашемир|cashmere|твид/],
  ['minimal', /минимал|без принта|однотон/],
]
export function rgbOf(hex) {
  return [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16))
}

export function colorName(hex) {
  const [r, g, b] = rgbOf(hex)
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b)
  const delta = hi - lo
  if (hi < 46) return 'Чёрный'
  if (delta < 20) return hi > 226 ? 'Белый' : hi < 96 ? 'Графитовый' : 'Серый'
  const sector = hi === r ? (g - b) / delta : hi === g ? 2 + (b - r) / delta : 4 + (r - g) / delta
  const hue = (sector * 60 + 360) % 360
  if (hue < 14 || hue >= 346) return hi < 155 ? 'Бордовый' : lo > 115 ? 'Розовый' : 'Красный'
  if (hue < 52 && delta < 90 && hi > 165) return 'Бежевый'
  if (hue < 46) return hi < 184 ? 'Коричневый' : 'Оранжевый'
  if (hue < 69) return hi < 160 ? 'Оливковый' : 'Жёлтый'
  if (hue < 163) return 'Зелёный'
  if (hue < 191) return 'Бирюзовый'
  if (hue < 252) return hi < 118 ? 'Тёмно-синий' : hi > 178 && lo > 85 ? 'Голубой' : 'Синий'
  return hue < 312 ? 'Фиолетовый' : 'Розовый'
}

// At most three visually distinct colours. Ignore edge pixels and small flecks.
export function dominantColors(pixels) {
  const bins = new Map()
  let count = 0
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 215) continue
    const key = (pixels[i] >> 5) * 64 + (pixels[i + 1] >> 5) * 8 + (pixels[i + 2] >> 5)
    const bin = bins.get(key) || { sum: [0, 0, 0], n: 0 }
    for (let c = 0; c < 3; c++) bin.sum[c] += pixels[i + c]
    bin.n++
    count++
    bins.set(key, bin)
  }
  const clusters = []
  for (const { sum, n } of [...bins.values()].sort((a, b) => b.n - a.n)) {
    const rgb = sum.map((value) => value / n)
    const close = clusters.find((c) => Math.hypot(...rgb.map((v, k) => v - c.rgb[k])) < 70)
    if (close) {
      close.rgb = rgb.map((v, k) => (v * n + close.rgb[k] * close.n) / (n + close.n))
      close.n += n
    } else clusters.push({ rgb, n })
  }
  return clusters.sort((a, b) => b.n - a.n)
    .filter((c, i) => !i || c.n >= count * 0.12)
    .slice(0, 3)
    .map((c) => '#' + c.rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''))
}

export function styleTags(item) {
  if (item.fashion !== undefined) return item.fashion
  if (!item.style || item.style === 'underwear' || item.style === 'socks') return []
  const description = [item.name, item.material, item.customType].join(' ').toLowerCase()
  const tags = new Set(cues.filter(([, pattern]) => pattern.test(description)).map(([key]) => key))
  const base = typical[item.style] || []
  if (base.length) tags.add(base[0])
  const color = rgbOf(item.color)
  const dark = Math.max(...color) < 92
  const muted = Math.max(...color) - Math.min(...color) < 46
  const multicolor = item.tones?.length > 1
  if (multicolor && ['tee', 'jacket', 'sweat', 'sneaker', 'hoodie'].includes(item.style)) tags.add('street')
  if (dark && ['windbreaker', 'jogger', 'down'].includes(item.style)) tags.add('tech')
  if (muted && !multicolor && ['polo', 'cardigan', 'loafer', 'knit', 'coat'].includes(item.style)) tags.add('classic')
  if (muted && !multicolor && base.length && !base.includes('sport')) tags.add('minimal')
  if (base[1]) tags.add(base[1])
  return [...tags].slice(0, 3)
}

export function matchesStyle(item, tag) {
  return !tag || styleTags(item).includes(tag)
}
