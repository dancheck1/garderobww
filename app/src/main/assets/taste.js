import { drawing } from './art.js'
import { action, btn, icon } from './controls.js'
import { aesthetics } from './traits.js'

const samples = {
  casual: ['tee:e8dfcd','jeans:5f7e9d','sneaker:f3ece2','bag:a57152'],
  street: ['hoodie:66745e','jeans:323747','shoe:fdf9ef','hat:c96c45'],
  minimal: ['long:f6f3eb','pants:333440','loafer:37312f','bag:afa094'],
  smart: ['shirt:88acca','pants:dfcba6','loafer:784433','blazer:424f65'],
  formal: ['blouse:e9eaf4','skirt:434453','loafer:262634','blazer:585972'],
  sport: ['tank:e5e9f2','jogger:8e91aa','shoe:c7dc71','windbreaker:353b70'],
  preppy: ['polo:f2e5c7','skirt:3f5069','loafer:763644','bag:9e572f'],
  outdoor: ['knit:a8663b','pants:56543c','boot:6f482b','down:b7c499'],
  grunge: ['tee:424045','jeans:5c5a61','boot:2e2b26','jacket:813743'],
  y2k: ['tank:ea97b4','jeans:8aaad3','sneaker:f4f1ed','bag:c490cc'],
  tech: ['sweat:3c4041','jogger:232429','boot:444758','windbreaker:5b635b'],
  classic: ['cardigan:ccb595','pants:f0ebdf','loafer:a86a43','coat:a28565'],
}

export function tasteQuiz(db, modal, commit, refreshed) {
  const keys = Object.keys(samples)
  const votes = { ...db.taste?.votes }
  let index = 0
  modal('Мой вкус', '<div id="taste"></div>', 'quiz')
  const host = document.getElementById('taste')
  function show() {
    const tag = keys[index]
    const cards = samples[tag].map((pair) => {
      const [style, color] = pair.split(':')
      return '<div>' + drawing({style, color:'#' + color}) + '</div>'
    }).join('')
    host.innerHTML = `
      <div class="tasteTop"><h3>${aesthetics[tag]}</h3><span>${index + 1} / ${keys.length}</span></div>
      <progress value="${index+1}" max="${keys.length}"></progress>
      <div class="moodSwipe">${cards}</div>
      <p>Проведите вправо, если нравится, или влево, если это не ваш стиль.</p>
      <div class="pair">
        ${action('tasteNo','x','Не моё',votes[tag] === -1 ? 'primary' : 'secondary')}
        ${action('tasteYes','heart','Нравится',votes[tag] === 1 ? 'primary' : 'secondary')}
      </div>
      <div class="tasteControls">
        ${index ? btn('tastePrev',icon('chevron-left',16)+'Назад','textlink') : ''}
        ${btn('tasteSkip','Пропустить','textlink')}
        ${btn('tasteDone','Готово','textlink')}
      </div>`
    const surface = host.querySelector('.moodSwipe')
    let start
    surface.onpointerdown = (e) => {
      start = e.clientX
      surface.setPointerCapture(e.pointerId)
    }
    surface.onpointermove = (e) => {
      if (start === undefined) return
      const dx = Math.min(95,Math.max(-95,e.clientX-start))
      surface.style.transform = 'translateX(' + dx + 'px) rotate(' + dx/14 + 'deg)'
    }
    surface.onpointercancel = () => { start = undefined; surface.style.transform = '' }
    surface.onpointerup = (e) => {
      const dx = e.clientX - start
      surface.onpointercancel()
      if (Math.abs(dx) >= 55) choose(dx > 0 ? 1 : -1)
    }
  }
  function finish() {
    commit(() => { db.taste = { votes, events:db.taste?.events || [] } }, 'Настройки вкуса сохранены', refreshed)
  }
  function choose(value) {
    if (value) votes[keys[index]] = value
    if (index === keys.length - 1) return finish()
    index++
    show()
  }
  host.onclick = (e) => {
    const button = e.target.closest('button')
    if (!button || document.querySelector('main[aria-busy]')) return
    e.stopPropagation()
    switch (button.dataset.a) {
      case 'tasteYes': return choose(1)
      case 'tasteNo': return choose(-1)
      case 'tasteSkip': return choose(0)
      case 'tasteDone': return finish()
      case 'tastePrev': index--; show()
    }
  }
  show()
}
