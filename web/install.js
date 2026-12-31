// Loaded only by the HTTPS web edition. Home Screen apps can resume without
// a navigation, so check both at launch and when the page becomes visible.
function offlineStatus(text) {
  document.documentElement.dataset.offline = text
  const label = document.getElementById('offlineStatus')
  if (label && label.textContent !== text) label.textContent = text
}

async function prepareOffline() {
  const sw = navigator.serviceWorker
  if (!sw || !window.isSecureContext) {
    offlineStatus('Офлайн-режим недоступен. Откройте сайт через HTTPS.')
    return
  }
  let registration, checking = false, applying = false, reload = false
  let controlled = !!sw.controller, lastCheck = 0, pending
  const ready = () => offlineStatus('Доступно офлайн · обновления проверяются автоматически')
  const offline = () => offlineStatus(registration?.active
    ? 'Нет связи. Шкаф доступен офлайн, обновление проверим при подключении.'
    : 'Для первого запуска нужна сеть. Проверьте подключение и свободное место.')

  function blocked() {
    return document.hidden || document.querySelector(
      'dialog[open], main[aria-busy], [data-a="ai-stop"], .inspiration, .pinSummary, #suggestions .proposal'
    ) || [...document.querySelectorAll('main select')].some((el) => el.selectedIndex > 0)
  }
  function apply() {
    if ((!reload && !registration?.waiting) || applying) return
    if (blocked()) {
      offlineStatus('Обновление готово. Закончите работу и вернитесь на главный экран.')
      return
    }
    if (reload) {
      applying = true
      location.reload()
      return
    }
    applying = true
    registration.waiting.postMessage({ type: 'apply-update' })
    clearTimeout(pending)
    pending = setTimeout(() => { applying = false }, 5000)
  }

  sw.addEventListener('message', (event) => {
    if (event.data?.type !== 'other-windows') return
    applying = false
    clearTimeout(pending)
    offlineStatus('Обновление готово. Закройте другие окна «Шкафа».')
  })
  sw.addEventListener('controllerchange', () => {
    clearTimeout(pending)
    applying = false
    reload = controlled
    controlled = true
    if (reload) apply()
    else ready()
  })
  function watch() {
    const worker = registration.installing
    if (!worker) return
    offlineStatus(registration.active ? 'Загружаем изменённые файлы…' : 'Загружаем приложение для работы офлайн…')
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && registration.active) apply()
      if (worker.state === 'activated') ready()
      if (worker.state === 'redundant' && worker !== registration.active)
        offlineStatus(registration.active
          ? 'Обновление не загрузилось. Сохранена прежняя версия.'
          : 'Не удалось подготовить офлайн-режим. Проверьте подключение и свободное место.')
    })
  }
  async function check(force = false) {
    if (registration.waiting || reload) return apply()
    if (checking || applying || document.hidden || registration.installing) return
    if (!navigator.onLine) return offline()
    if (!force && Date.now()-lastCheck < 30000) return
    lastCheck = Date.now()
    checking = true
    if (force) offlineStatus('Проверяем обновления…')
    try {
      await registration.update()
      if (registration.waiting) apply()
      else if (!registration.installing && registration.active) {
        if (force) offlineStatus('Доступно офлайн · установлена последняя версия')
        else ready()
      }
    } catch { offline() }
    finally { checking = false }
  }

  try {
    registration = await sw.register('./sw.js', { updateViaCache:'none' })
  } catch {
    offline()
    return
  }
  registration.addEventListener('updatefound', watch)
  watch()
  if (registration.active) {
    if (!registration.installing) ready()
    check()
  }
  // Apply once all dialogs have closed and IndexedDB has committed the edit.
  const resume = new MutationObserver(() => {
    if ((reload || registration.waiting) && !blocked()) apply()
  })
  resume.observe(document.body, {subtree:true, childList:true, attributes:true, attributeFilter:['open','aria-busy']})
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check() })
  window.addEventListener('pageshow', () => check())
  window.addEventListener('focus', () => check())
  window.addEventListener('online', () => check(true))
  window.addEventListener('offline', offline)
  document.addEventListener('click', (event) => {
    if (event.target.closest('#checkUpdate')) check(true)
  })
  setInterval(() => check(), 15*60*1000)
}
prepareOffline()
