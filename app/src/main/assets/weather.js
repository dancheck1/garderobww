import { styles } from './art.js'
import { available } from './model.js'

const host = 'https://api.open-meteo.com/v1/forecast'
export function locationPoint(name, latitude, longitude, auto = false) {
  if (![latitude, longitude].every(Number.isFinite) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180)
    throw Error('Проверьте местоположение')
  return { name, lat: +latitude.toFixed(2), lon: +longitude.toFixed(2), auto }
}
async function requestWeather(url) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 14000)
  try {
    const result = await fetch(url, {
      signal: controller.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (!result.ok) throw Error('Нет прогноза')
    return await result.json()
  } catch {
    throw Error('Не удалось связаться с Open-Meteo. Проверьте интернет и повторите.')
  } finally {
    clearTimeout(timeout)
  }
}
export async function cities(q) {
  const data = await requestWeather(
    'https://geocoding-api.open-meteo.com/v1/search?name=' +
      encodeURIComponent(q.trim()) +
      '&count=5&language=ru',
  )
  return (data.results || []).map((r) => ({
    ...locationPoint(r.name, r.latitude, r.longitude),
    region: [r.admin1, r.country].filter(Boolean).join(', '),
  }))
}
export function locate() {
  return new Promise((ok, fail) => {
    const failed = () => fail(Error('Не удалось определить место. Включите геолокацию или выберите город.'))
    if (!navigator.geolocation) return failed()
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => ok(locationPoint('Моё место', coords.latitude, coords.longitude, true)),
      failed,
      { timeout: 16000, maximumAge: 600000, enableHighAccuracy: false },
    )
  })
}
export async function forecast(place) {
  const params = new URLSearchParams({
    latitude: place.lat,
    longitude: place.lon,
    current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day',
    hourly: 'precipitation_probability,apparent_temperature,temperature_2m,weather_code,is_day',
    forecast_hours: 6,
    timezone: 'auto',
  })
  return parseForecast(await requestWeather(host + '?' + params))
}
export function skyKind(code, night = false) {
  if (code >= 95) return 'storm'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if (code >= 51) return 'rain'
  if (code >= 3) return 'cloud'
  if (code > 0) return night ? 'nightcloud' : 'part'
  return night ? 'night' : 'sun'
}
export const skyNames = {
  storm: 'Гроза',
  snow: 'Снег',
  rain: 'Дождь',
  cloud: 'Облачно',
  part: 'Переменная облачность',
  nightcloud: 'Облачно',
  night: 'Ясно',
  sun: 'Ясно',
}
export function parseForecast(data) {
  const c = data.current,
    h = data.hourly
  if (
    !c ||
    ![c.temperature_2m, c.apparent_temperature, c.weather_code, c.wind_speed_10m].every(Number.isFinite)
  )
    throw Error('Сейчас нет точных данных о погоде')
  const hours = (h?.time || [])
    .slice(0, 6)
    .map((t, n) => ({
      time: t.slice(11, 16),
      temp: h.temperature_2m[n],
      feel: h.apparent_temperature[n],
      chance: h.precipitation_probability[n],
      kind: skyKind(h.weather_code[n], (h.is_day?.[n] ?? c.is_day) === 0),
    }))
    .filter((x) => [x.temp, x.feel, x.chance].every(Number.isFinite))
  const kind = skyKind(c.weather_code, !c.is_day)
  const wet = (x) => ['rain', 'snow', 'storm'].includes(x)
  return {
    kind,
    temp: c.temperature_2m,
    feel: c.apparent_temperature,
    wind: c.wind_speed_10m / 3.6,
    min: Math.min(c.apparent_temperature, ...hours.map((x) => x.feel)),
    wet: wet(kind) || hours.some((x) => x.chance >= 45 || wet(x.kind)),
    chance: Math.max(0, ...hours.map((x) => x.chance)),
    hours,
    time: c.time.slice(11, 16),
    stamp: Date.now(),
  }
}
export function climate(w) {
  const t = w.min, cold = t < 5, hot = t >= 23
  const top = cold ? 4 : t < 15 ? 3 : hot ? 1 : 2
  return {
    'Верх': top,
    'Платья': top,
    'Низ': cold ? 4 : hot && !w.wet ? 1 : 3,
    'Обувь': cold ? 4 : hot && !w.wet ? 1 : w.wet ? 3 : 2,
    'Верхняя одежда': t < 14 || w.wind >= 8 || w.wet ? (cold ? 5 : t < 10 ? 4 : 2) : 0,
  }
}
export function fitsWeather(i, w, targets) {
  if (!w) return true
  const group = styles[i.style][1], target = targets[group]
  if (target === 0 || (target && Math.abs(i.warmth - target) > 1)) return false
  if (w.min < 5 && i.season === 'Лето') return false
  if (w.min >= 23 && i.season === 'Зима') return false
  if (w.min >= 18 && group === 'Аксессуары' && i.warmth >= 4) return false
  return !(w.wet && i.style === 'sandal')
}

export function outfitFor(items, w) {
  const t = w.min
  const cold = t < 5,
    hot = t >= 23,
    windy = w.wind >= 8
  const targets = climate(w)
  const season = cold ? 'Зима' : hot ? 'Лето' : null
  const rows = []
  function choose(label, group, advice, rainProof = false) {
    const target = targets[group]
    const ranked = items
      .filter((i) => available(i) && styles[i.style][1] === group && fitsWeather(i, w, targets))
      .map((i) => ({
        i,
        score:
          -Math.abs(i.warmth - target) * 3 +
          (rainProof && i.waterproof ? 5 : 0) +
          (season && i.season === season ? 2 : 0) +
          (i.fav ? 0.4 : 0) -
          Math.min(i.sessions.length, 20) * 0.03,
      }))
      .sort((a, b) => b.score - a.score)
    const pick = ranked[0]?.i
    const note = rainProof
      ? pick?.waterproof
        ? 'Защищает от осадков'
        : 'Защита от воды не указана'
      : pick?.warmth < target
        ? group === 'Верх'
          ? 'Лучше с тёплым слоем'
          : 'Может быть прохладно'
        : pick?.warmth > target
          ? 'Чуть теплее, чем нужно'
          : 'Подходит по температуре'
    return { label, pick, advice, note, score: ranked[0]?.score }
  }
  const top = choose(
    'Верх',
    'Верх',
    cold
      ? 'Свитер или тёплый джемпер'
      : t < 15
        ? 'Джемпер или худи'
        : hot
          ? 'Лёгкая футболка'
          : 'Рубашка или лонгслив',
  )
  const bottom = choose(
    'Низ',
    'Низ',
    cold ? 'Утеплённые брюки' : hot && !w.wet ? 'Шорты или лёгкая юбка' : 'Джинсы или брюки',
  )
  const dress = choose('Платье', 'Платья', 'Платье по погоде')
  if (dress.pick && (!top.pick || !bottom.pick || dress.score > (top.score + bottom.score) / 2))
    rows.push(dress)
  else rows.push(top, bottom)
  rows.push(choose(
    'Обувь',
    'Обувь',
    cold
      ? 'Тёплые ботинки с протектором'
      : w.wet
        ? 'Закрытая непромокаемая обувь'
        : hot
          ? 'Лёгкая обувь'
          : 'Кеды или кроссовки',
    w.wet,
  ))
  if (targets['Верхняя одежда'])
    rows.push(choose(
      'Верхний слой',
      'Верхняя одежда',
      cold
        ? 'Пуховик или тёплое пальто'
        : w.wet
          ? 'Куртка с защитой от дождя'
          : windy
            ? 'Ветровка'
            : 'Куртка',
      w.wet,
    ))
  return rows
}
