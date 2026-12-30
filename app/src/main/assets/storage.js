// The journal stays small even with many photos. Both stores commit together.
let db
let stored = new Set()
let revision
let deferred = false

function request(req) {
  return new Promise((ok, fail) => {
    req.onsuccess = () => ok(req.result)
    req.onerror = () => fail(req.error)
  })
}
function pictures(state, callback) {
  for (const i of state.items) {
    callback(i, 'photo')
    callback(i, 'cut')
    callback(i, 'matte')
  }
  for (const b of state.boards) callback(b, 'photo')
}

// Only persisted rows may have true in an image field. Imported JSON must contain the actual data.
export async function openDB({ lazy = false } = {}) {
  const req = indexedDB.open('garderob', 2)
  req.onupgradeneeded = () => {
    if (!req.result.objectStoreNames.contains('wardrobe')) req.result.createObjectStore('wardrobe')
    if (!req.result.objectStoreNames.contains('images')) req.result.createObjectStore('images')
  }
  db = await request(req)
  deferred = lazy
  const journal = db.transaction('wardrobe').objectStore('wardrobe')
  const [data, current] = await Promise.all([request(journal.get('current')), request(journal.get('revision'))])
  revision = current
  stored = new Set()
  if (!data) return
  pictures(data, (row, key) => {
    if (row[key] === true) stored.add(row.id + key)
  })
  return lazy ? data : withImages(data)
}

async function retrieve(store, key) {
  const row = await request(store.get(key))
  if (!row?.value) throw Error('Не удалось прочитать фото. Откройте шкаф заново.')
  return row.value
}

export function loadImage(key) {
  return retrieve(db.transaction('images').objectStore('images'), key)
}

// Hydrate only the edited garment or the complete backup, using a consistent read.
export async function withImages(state) {
  const snapshot = structuredClone(state)
  const tx = db.transaction(['images', 'wardrobe'])
  const images = tx.objectStore('images')
  const tasks = [request(tx.objectStore('wardrobe').get('revision'))]
  pictures(snapshot, (row, key) => {
    if (row[key] === true)
      tasks.push(retrieve(images, row.id + key).then((value) => { row[key] = value }))
  })
  const [current] = await Promise.all(tasks)
  if (current !== revision) throw Error('Шкаф изменился в другой вкладке. Обновите страницу.')
  return snapshot
}

export function save(state) {
  const compact = {
    ...state,
    items: state.items.map((i) => ({ ...i })),
    boards: state.boards.map((b) => ({ ...b })),
  }
  const next = new Set()
  const changed = []
  pictures(compact, (row, key) => {
    const value = row[key]
    if (!value) return
    const id = row.id + key
    next.add(id)
    if (value !== true) changed.push({ id, value })
    row[key] = true
  })
  return new Promise((ok, fail) => {
    const tx = db.transaction(['wardrobe', 'images'], 'readwrite')
    const journal = tx.objectStore('wardrobe')
    const expected = revision
    let failure
    tx.oncomplete = () => {
      revision = (expected || 0) + 1
      stored = next
      if (deferred) pictures(state, (row, key) => {
        if (row[key]) row[key] = true
      })
      ok()
    }
    tx.onabort = () => fail(failure || Error('Не удалось сохранить. Проверьте свободное место'))
    const check = journal.get('revision')
    check.onsuccess = () => {
      try {
        if (check.result !== expected)
          throw Error('Шкаф изменился в другой вкладке. Обновите страницу.')
        const images = tx.objectStore('images')
        for (const row of changed) images.put(row, row.id)
        for (const id of stored) if (!next.has(id)) images.delete(id)
        journal.put(compact, 'current')
        journal.put((expected || 0) + 1, 'revision')
      } catch (e) {
        failure = e
        tx.abort()
      }
    }
  })
}
