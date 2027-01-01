import { framingChoices, referenceHints } from './inspiration.js'
import { action, btn, esc, icon, opts, round, select } from './controls.js'
import { styles } from './art.js'
import { aesthetics } from './traits.js'
import { available, look } from './model.js'
import { tasteQuiz } from './taste.js'
import { analyzeLooks, clearFitScores } from './vision.js'
import { addReaction, candidates, explanation, occasions, rankLooks, signature } from './recommend.js'

export function createIdeas({ state, forecastNow, render, modal, close, commit, toast, art, log, seasons, tryOn }) {
  const defaults = () => ({tag:'', mode:'personal', framing:'whole', occasion:'any', season:'Любой', pinned:[], excluded:[], useWeather:true})
  let query = defaults(), reference = '', results = [], needsCoat = false
  let status = '', run, currentWeather
  const byId = (id) => state().items.find((row) => row.id === id)
  const inputOptions = () => ({ ...query, weather:query.useWeather ? forecastNow() : null })

  function stop() {
    run?.abort()
    run = null
    results = []
    status = ''
  }
  function reset() {
    stop()
    clearFitScores()
    query = defaults()
    reference = ''
  }

  function resultCard(entry, index) {
    const ids = entry.items.map((row) => row.id)
    const key = signature(entry.items)
    const saved = state().looks.some((l) => l.parts.map((p) => p.id).sort().join('/') === key)
    const liked = state().taste?.events.some((e) => e.action === 'like' && [...e.ids].sort().join('/') === key)
    const pieces = entry.items.map((i) => {
      const pin = query.pinned.includes(i.id)
      return btn('detail:'+i.id,art(i) + (pin ? '<i>'+icon('bookmark',14)+'</i>' : ''), 'lookPart',i.name)
    }).join('')
    const reason = explanation(entry, { ...query, weather:currentWeather }, needsCoat)
    const code = (name) => 'ai-'+name+':'+index
    const names = ids.map((id) => esc(byId(id).name)).join(' · ')
    return `<article class="proposal">
      <div class="lookBoard n${ids.length}">${pieces}</div>
      <div class="proposalBody">
        <h3>${names}</h3>
        ${reason ? '<p>'+esc(reason)+'</p>' : ''}
        <div class="proposalMeta">${entry.fit != null ? 'FashionCLIP + FitCheck' : 'Подбор по свойствам вещей'}</div>
        ${action(code('fit'),'shirt','Примерить в 3D','fitLink')}
        <div class="lookTools">
          ${action(code('wear'),'circle-check','Надеть')}
          ${round(code('save'),'bookmark',saved ? 'Уже сохранено' : 'Сохранить образ',saved ? 'marked' : '')}
          ${round(code('like'),'heart',liked ? 'Уже нравится' : 'Нравится',liked ? 'marked' : '')}
          ${round(code('change'),'shuffle','Заменить вещь')}
          ${round(code('dislike'),'x','Не подходит')}
        </div>
      </div>
    </article>`
  }

  function panel() {
    const db = state()
    const personalized = !!Object.keys(db.taste?.votes || {}).length
    const taste = action('ai-quiz','heart',personalized ? 'Мой вкус' : 'Выбрать любимые стили','tasteLink')
    const resetButton = db.taste ? round('ai-reset','undo-2','Сбросить предпочтения') : ''
    if (!db.items.length) return '<div class="profileBar">' + taste + resetButton + '</div>'
    query.pinned = query.pinned.filter(byId)
    query.excluded = query.excluded.filter(byId)
    const weather = forecastNow()
    const pins = query.pinned.map((key) => esc(byId(key).name)).join(', ')
    const excluded = query.excluded.length ? 'Исключено · ' + query.excluded.length : ''
    return `<section class="stylist">
      <div class="profileBar">${taste}
        ${resetButton}
      </div>
      <div class="stylistMode" role="group" aria-label="Цель подбора">
        <button type="button" data-a="ai-mode:personal" aria-pressed="${query.mode==='personal'}">В моём стиле</button>
        <button type="button" data-a="ai-mode:explore" aria-pressed="${query.mode==='explore'}">Хочу попробовать новое</button>
      </div>
      <div class="pair">
        ${select('Повод','ai-occasion',occasions,query.occasion)}
        ${select('Стиль','ai-tag',{ '':'Любой',...aesthetics },query.tag)}
      </div>
      <div class="pair seasonLine">
        ${select('Сезон','ai-season',opts(seasons),query.season)}
        ${weather ? `<label class="tick"><input type="checkbox" name="ai-useWeather" ${query.useWeather ? 'checked' : ''}>
          По погоде · ${Math.round(weather.min)}°</label>` : action('weather','cloud-sun','Настроить погоду','plainWeather')}
      </div>
      <div class="pair">
        ${action('ai-pins','sliders-horizontal','Выбрать вещи','secondary')}
        <label class="secondary">${icon('image',18)}${reference ? 'Другое фото' : 'По фото'}<input hidden type="file" id="inspiration" accept="image/*"></label>
      </div>
      ${pins || excluded ? '<p class="pinSummary">'+[pins && 'Закреплено · '+pins,excluded].filter(Boolean).join(' / ')+'</p>' : ''}
      ${reference ? `<div class="inspiration">
        <img src="${reference.src}" alt="Пример образа">
        ${select('Кадр для сравнения','ai-framing',framingChoices,query.framing)}
        ${round('ai-clear','x','Убрать пример')}
        <small>${query.framing==='whole' ? 'Для коллажа вещей или крупного плана.' : 'Сравним верх и низ отдельно. Выберите «Весь кадр» для фото одной вещи.'}</small>
      </div>` : ''}
      ${run ? action('ai-stop','x','Остановить','secondary full') :
        action('ai-start','sparkles',results.length ? 'Подобрать заново' : 'Подобрать образы','primary full')}
      <div id="aiProgress" role="status">${esc(status)}</div>
    </section>
    <div id="suggestions" class="proposals">${results.map(resultCard).join('')}</div>
    <h2 class="byStyle">Вещи по стилям</h2>`
  }

  function constraints() {
    const rows = state().items.filter((i) => styles[i.style][1] !== 'Бельё')
    const options = { use:'В подборе', pin:'Закрепить', hide:'Исключить' }
    modal('Вещи для образа', `<form id="constraints">
      ${rows.map((row) => {
        const value = query.pinned.includes(row.id) ? 'pin' : query.excluded.includes(row.id) ? 'hide' : 'use'
        return `<div class="pinRow"><div class="thumb">${art(row)}</div>
          ${select(esc(row.name),row.id,options,value)}
          ${available(row,query.season) ? '' : '<small>Недоступно</small>'}</div>`
      }).join('')}
      ${action('ai-apply','check','Применить','primary sticky full')}</form>`)
  }

  async function generate(replace) {
    if (run) return
    const db = state()
    const opts = inputOptions()
    const current = replace && results[replace.index]
    if (current) {
      opts.pinned = current.items.filter((i) => i.id !== replace.id).map((i) => i.id)
      opts.excluded = [...query.excluded, replace.id]
      close()
    } else stop()
    const frame = reference && reference.frames[opts.framing]
    if (frame) opts.referenceHints = referenceHints(frame,db.items)
    const pool = candidates(db,opts)
    if (current && !pool.error) {
      const group = styles[byId(replace.id).style][1]
      const replacements = pool.ranked.filter((choice) =>
        choice.items.length === current.items.length && choice.items.some((i) => styles[i.style][1] === group))
      const unseen = replacements.filter((choice) =>
        !results.some((r) => signature(r.items) === signature(choice.items)))
      pool.ranked = unseen.length ? unseen : replacements
    }
    if (!pool.ranked?.length) {
      if (current) return toast('Другой подходящей вещи этой категории нет')
      status = pool.error
      return render()
    }
    const controller = new AbortController()
    run = controller
    status = 'Сравниваем варианты…'
    render()
    let signals = {}, degraded = false
    const progress = (text) => {
      if (controller.signal.aborted) return
      status = text
      const element = document.getElementById('aiProgress')
      if (element) element.textContent = text
    }
    try {
      signals = await analyzeLooks(pool.ranked.map((r) => r.items), frame, opts.tag, controller.signal, progress)
    } catch (e) {
      if (controller.signal.aborted) return
      console.warn('Подбор по параметрам:', e.message)
      degraded = true
    }
    if (controller.signal.aborted || run !== controller) return
    run = null
    const picks = rankLooks(pool.ranked, signals, current ? 1 : 3)
    currentWeather = opts.weather
    needsCoat = pool.coat
    const next = current ? [...results] : picks
    if (current) {
      // With a small wardrobe the only possible replacement may already be visible.
      const duplicate = next.findIndex((r) => signature(r.items) === signature(picks[0].items))
      if (duplicate >= 0) next[duplicate] = current
      next[replace.index] = picks[0]
    }
    const note = degraded ? 'Анализ фото недоступен. Подбор выполнен по параметрам вещей.' :
      frame ? (frame.crops.top ? 'Учтено сходство с примером по зонам и цветам.' : 'Учтено сходство с примером по фото и описаниям вещей.') :
      !signals.fit?.size && picks.some((r) => r.items.some((i) => !i.photo && !i.cut))
        ? 'Для оценки FitCheck добавьте фото всем вещам комплекта.' : ''
    status = ''
    await commit(() => {
      if (current) addReaction(db,'replace',[byId(replace.id)])
      for (const pick of picks) addReaction(db,'shown',pick.items)
    },'',() => {
      results = next
      status = note
      render()
      document.querySelectorAll('.proposal')[replace?.index ?? 0]?.scrollIntoView({block:'center'})
    })
  }

  function handle(code, key, value) {
    if (code === 'stop') { stop(); return render() }
    if (run) return toast('Дождитесь подбора или остановите его')
    const db = state()
    const entry = results[+key]
    const rows = entry?.items
    const refresh = () => { stop(); render() }
    switch (code) {
      case 'start': return generate()
      case 'mode':
        if (key===query.mode) return
        query.mode = key
        return refresh()
      case 'quiz': return tasteQuiz(db,modal,commit,refresh)
      case 'reset':
        return modal('Сбросить предпочтения?',
          '<p>Удалить оценки, историю рекомендаций и выбор любимых стилей?</p>' +
          action('ai-confirmReset','undo-2','Сбросить','danger full'))
      case 'confirmReset': return commit(() => { delete db.taste },'Профиль сброшен',refresh)
      case 'clear': reference = ''; return refresh()
      case 'pins': return constraints()
      case 'apply': {
        const options = [...new FormData(document.getElementById('constraints'))]
        query.pinned = options.filter(([,mode]) => mode === 'pin').map(([id]) => id)
        query.excluded = options.filter(([,mode]) => mode === 'hide').map(([id]) => id)
        close()
        return refresh()
      }
      case 'save': {
        if (db.looks.some((l) => l.parts.map((p) => p.id).sort().join('/') === signature(rows)))
          return toast('Этот образ уже сохранён')
        const title = aesthetics[query.tag] || occasions[query.occasion]
        return commit(() => {
          db.looks.unshift(look(title,rows.map((i) => i.id)))
          addReaction(db,'save',rows)
        },'Сохранено в «Образах»')
      }
      case 'fit': return tryOn(rows)
      case 'wear': return log(rows.map((i) => i.id))
      case 'like':
        if (db.taste?.events.some((e) => e.action === 'like' && [...e.ids].sort().join('/') === signature(rows)))
          return toast('Эта оценка уже учтена')
        return commit(() => addReaction(db,'like',rows),'Учтём в подборе')
      case 'change':
        return modal('Что заменить?',rows.map((i) => {
          const locked = query.pinned.includes(i.id)
          return btn('ai-swap:'+key+':'+i.id,
            '<div class="thumb">'+art(i)+'</div><span>'+esc(i.name)+'</span>'+icon(locked?'bookmark':'shuffle',18),
            'row grow')
        }).join(''))
      case 'swap':
        if (query.pinned.includes(value)) return toast('Снимите закрепление в «Выбрать вещи»')
        return generate({ index:Number(key), id:value })
      case 'dislike':
        return modal('Почему не подходит?',[
          ['skip','Не мой стиль'], ['warm','Слишком тепло'], ['cold','Слишком холодно'],
        ].map(([kind,title]) => btn('ai-rate:'+key+':'+kind,title,'secondary full')).join(''), 'feedback')
      case 'rate':
        return commit(() => addReaction(db,value,rows),'Оценка сохранена',() => {
          results.splice(+key,1)
          render()
        })
    }
  }

  return {
    panel, handle, stop, reset,
    interrupt() {
      if (!run) return
      stop()
      render()
    },
    weatherChanged() {
      if (query.useWeather) stop()
      render()
    },
    update(name,value) {
      stop()
      if (name === 'reference') {
        reference = value
        query.framing = value.initial
      }
      else query[name] = value
      render()
    },
  }
}
