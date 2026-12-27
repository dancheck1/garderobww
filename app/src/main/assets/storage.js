// The journal stays small even with many photos. Both stores commit together.
let db
let stored = new Map()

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

export async function openDB() {
  const req = indexedDB.open('garderob', 2)
  req.onupgradeneeded = () => {
    if (!req.result.objectStoreNames.contains('wardrobe')) req.result.createObjectStore('wardrobe')
    req.result.createObjectStore('images')
  }
  db = await request(req)
  const tx = db.transaction(['wardrobe', 'images'])
  const [data, photos] = await Promise.all([
    request(tx.objectStore('wardrobe').get('current')),
    request(tx.objectStore('images').getAll()),
  ])
  stored = new Map(photos.map((p) => [p.id, p.value]))
  if (data)
    pictures(data, (obj, key) => {
      if (obj[key] === true) obj[key] = stored.get(obj.id + key)
    })
  return data
}

export function save(state) {
  const compact = {
    ...state,
    items: state.items.map((i) => ({ ...i })),
    boards: state.boards.map((b) => ({ ...b })),
  }
  const next = new Map()
  pictures(compact, (obj, key) => {
    if (!obj[key]) return
    next.set(obj.id + key, obj[key])
    obj[key] = true
  })
  return new Promise((ok, fail) => {
    const tx = db.transaction(['wardrobe', 'images'], 'readwrite')
    tx.oncomplete = () => {
      stored = next
      ok()
    }
    tx.onabort = () => fail(Error('Не удалось сохранить. Проверьте свободное место'))
    try {
      const images = tx.objectStore('images')
      for (const [id, value] of next) if (stored.get(id) !== value) images.put({ id, value }, id)
      for (const id of stored.keys()) if (!next.has(id)) images.delete(id)
      tx.objectStore('wardrobe').put(compact, 'current')
    } catch (e) {
      tx.abort()
      fail(e)
    }
  })
}
