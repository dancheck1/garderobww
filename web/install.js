function offlineStatus(text) {
  document.documentElement.dataset.offline = text
  const label = document.getElementById('offlineStatus')
  if (label) label.textContent = text
}

async function prepareOffline() {
  try {
    const registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    const ready = () => offlineStatus('Доступно офлайн · для обновления погоды нужен интернет')
    const report = () => {
      if (registration.waiting)
        offlineStatus('Есть обновление. Закройте все окна «Шкафа» и откройте приложение заново.')
      else if (registration.active) ready()
      else offlineStatus('Не удалось сохранить приложение офлайн. Проверьте сеть и свободное место.')
    }
    function watch() {
      const worker = registration.installing
      worker?.addEventListener('statechange', () => {
        if (['activated', 'redundant'].includes(worker.state) || registration.waiting) report()
      })
    }
    registration.addEventListener('updatefound', watch)
    watch()
    if (registration.active || registration.waiting) report()
    await navigator.serviceWorker.ready
    if (!registration.waiting) ready()
  } catch {
    offlineStatus('Офлайн-режим недоступен. Откройте сайт через HTTPS.')
  }
}
prepareOffline()
