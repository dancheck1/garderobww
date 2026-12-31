import { stylePhotos } from './samples.js'
import { action, btn, icon } from './controls.js'
import { aesthetics } from './traits.js'

export function tasteQuiz(db, modal, commit, refreshed) {
  const keys = Object.keys(stylePhotos)
  const votes = { ...db.taste?.votes }
  const photoVotes = { ...db.taste?.photoVotes }
  let index = 0
  modal('Мой вкус', '<div id="taste"></div>', 'quiz')
  const host = document.getElementById('taste')
  function show() {
    const tag = keys[index]
    const {title,author,focus} = stylePhotos[tag]
    const src = document.getElementById('asset-taste-'+tag+'.jpg')?.textContent || './taste-'+tag+'.jpg'
    host.innerHTML = `
      <div class="tasteTop"><h3>${aesthetics[tag]}</h3><span>${index + 1} / ${keys.length}</span></div>
      <progress value="${index+1}" max="${keys.length}"></progress>
      <div class="moodSwipe">
        <img class="shotBackdrop" aria-hidden="true" alt="" draggable="false" src="${src}">
        <img class="lookShot" draggable="false" src="${src}" style="object-position:${focus} center" alt="${title}">
        <span class="shotCredit">${author} · Burst</span>
      </div>
      <div class="shotCaption">${title}</div>
      <p>Вправо — нравится, влево — не моё. Учитываем цвета, крой и сочетания.</p>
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
    commit(() => { db.taste = { votes, photoVotes, events:db.taste?.events || [] } }, 'Настройки вкуса сохранены', refreshed)
  }
  function choose(value) {
    if (value) photoVotes[keys[index]] = votes[keys[index]] = value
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
