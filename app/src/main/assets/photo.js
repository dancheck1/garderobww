import { binary } from './resources.js'
function surface(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d', { willReadFrequently: true })
}
async function classify(tensor) {
  const [ort, code, wasm, model] = await Promise.all(
    ['ort.js', 'matte.js', 'engine.wasm', 'u2netp.onnx'].map(binary),
  )
  const workerUrl = URL.createObjectURL(new Blob([ort, '\n;', code], { type: 'text/javascript' }))
  let worker, timer
  try {
    worker = new Worker(workerUrl)
    return await new Promise((ok, fail) => {
      timer = setTimeout(() => fail(Error('Время обработки истекло')), 30000)
      worker.onerror = (e) => fail(Error(e.message))
      worker.onmessage = ({ data }) => (data.error ? fail(Error(data.error)) : ok(data.mask))
      worker.postMessage({ wasm, model, tensor }, [wasm, model, tensor.buffer])
    })
  } finally {
    clearTimeout(timer)
    worker?.terminate()
    URL.revokeObjectURL(workerUrl)
  }
}
async function infer(ctx, w, h) {
  const input = surface(320, 320)
  input.drawImage(ctx.canvas, 0, 0, 320, 320)
  const size = 320 * 320,
    rgb = input.getImageData(0, 0, 320, 320).data
  const channels = new Float32Array(size * 3)
  for (let p = 0; p < size; p++) {
    channels[p] = (rgb[4 * p] / 255 - 0.485) / 0.229
    channels[size + p] = (rgb[4 * p + 1] / 255 - 0.456) / 0.224
    channels[2 * size + p] = (rgb[4 * p + 2] / 255 - 0.406) / 0.225
  }
  const result = await classify(channels)
  const alpha = input.createImageData(320, 320)
  let high = 0,
    low = 1
  for (const value of result) {
    high = Math.max(value, high)
    low = Math.min(value, low)
  }
  if (high - low < 0.09) throw Error('Не удалось выделить предмет')
  for (let j = 0; j < size; j++) {
    const a = Math.max(0, Math.min(1, ((result[j] - low) / (high - low) - 0.22) / 0.56))
    alpha.data[j * 4 + 3] = 255 * a * a * (3 - 2 * a)
  }
  input.putImageData(alpha, 0, 0)
  const out = surface(w, h)
  out.imageSmoothingQuality = 'high'
  out.drawImage(input.canvas, 0, 0, w, h)
  return out
}
export function crop(mask) {
  const { width: w, height: h } = mask.canvas,
    p = mask.getImageData(0, 0, w, h).data
  let l = w,
    r = 0,
    t = h,
    b = 0,
    count = 0
  for (let k = 0; k < w * h; k++) {
    if (p[k * 4 + 3] < 35) continue
    const x = k % w,
      y = Math.floor(k / w)
    l = Math.min(l, x)
    r = Math.max(r, x)
    t = Math.min(t, y)
    b = Math.max(b, y)
    count++
  }
  if (count < 30) return ''
  const width = r - l + 1,
    height = b - t + 1,
    scale = Math.min(1, 920 / Math.max(width, height))
  const out = surface(Math.max(1, Math.round(width * scale)) + 8, Math.max(1, Math.round(height * scale)) + 8)
  out.drawImage(mask.canvas, l, t, width, height, 4, 4, out.canvas.width - 8, out.canvas.height - 8)
  return out.canvas.toDataURL('image/webp', 0.94)
}
// Save alpha in full-frame coordinates so a later edit can restore trimmed edges.
export function encodeMask(layer) {
  const { width, height } = layer.canvas
  const out = surface(width, height)
  out.drawImage(layer.canvas, 0, 0)
  out.globalCompositeOperation = 'source-in'
  out.fillStyle = 'white'
  out.fillRect(0, 0, width, height)
  return out.canvas.toDataURL('image/png')
}
export async function readPhoto(file, segment = true) {
  if (!file?.type.startsWith('image/') || file.size > 32 * 1024 * 1024) throw Error('Выберите фото до 32 МБ')
  const im = await createImageBitmap(file)
  const ratio = Math.min(1, 1440 / Math.max(im.width, im.height))
  const w = Math.max(1, Math.round(im.width * ratio)),
    h = Math.max(1, Math.round(im.height * ratio))
  const ctx = surface(w, h)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(im, 0, 0, w, h)
  im.close()
  const original = ctx.getImageData(0, 0, w, h).data
  let transparent = 0
  for (let j = 3; j < original.length; j += 4) if (original[j] < 60) transparent++
  const originalMask = transparent > 0.04 * w * h
  let mask
  if (segment && originalMask) {
    mask = surface(w, h)
    mask.drawImage(ctx.canvas, 0, 0)
  }
  ctx.globalCompositeOperation = 'destination-over'
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'source-over'
  const photo = ctx.canvas.toDataURL('image/jpeg', 0.9)
  if (segment && !mask) {
    try {
      mask = await infer(ctx, w, h)
      mask.globalCompositeOperation = 'source-in'
      mask.drawImage(ctx.canvas, 0, 0)
      mask.globalCompositeOperation = 'source-over'
    } catch (e) {
      console.warn('Автовырезание:', e.message)
    }
  }
  const cut = mask ? crop(mask) : ''
  return {
    photo,
    cut,
    view: cut ? 'cut' : 'photo',
    mask: cut ? mask : null,
    matte: cut ? encodeMask(mask) : '',
  }
}
export async function imageContext(src) {
  const im = new Image()
  im.src = src
  await im.decode()
  const out = surface(im.width, im.height)
  out.drawImage(im, 0, 0)
  return out
}
// Brush strokes operate on the full frame. Cropping happens only on confirmation.
export async function retouch(photo, mask, container, done) {
  const original = await imageContext(photo)
  const { width: w, height: h } = original.canvas
  if (!container.isConnected) return
  const layer = surface(w, h)
  if (typeof mask === 'string') {
    const alpha = await imageContext(mask)
    if (!container.isConnected) return
    layer.drawImage(alpha.canvas, 0, 0, w, h)
    layer.globalCompositeOperation = 'source-in'
    layer.drawImage(original.canvas, 0, 0)
    layer.globalCompositeOperation = 'source-over'
  } else layer.drawImage((mask || original).canvas, 0, 0)
  const canvas = container.querySelector('canvas'),
    ctx = canvas.getContext('2d')
  canvas.width = w
  canvas.height = h
  const range = container.querySelector('input'),
    history = []
  let erasing = true,
    last
  function draw() {
    ctx.clearRect(0, 0, w, h)
    ctx.globalAlpha = 0.16
    ctx.drawImage(original.canvas, 0, 0)
    ctx.globalAlpha = 1
    ctx.drawImage(layer.canvas, 0, 0)
  }
  function stroke(e) {
    const rect = canvas.getBoundingClientRect()
    const x = ((e.clientX - rect.x) * w) / rect.width,
      y = ((e.clientY - rect.y) * h) / rect.height
    const radius = (range.value * w) / rect.width / 2
    layer.save()
    layer.beginPath()
    const distance = last ? Math.hypot(last.x - x, last.y - y) : 0
    const n = Math.max(1, Math.ceil(distance / (radius * 0.45)))
    for (let j = 1; j <= n; j++) {
      const px = last ? last.x + ((x - last.x) * j) / n : x,
        py = last ? last.y + ((y - last.y) * j) / n : y
      layer.moveTo(px + radius, py)
      layer.arc(px, py, radius, 0, Math.PI * 2)
    }
    layer.clip()
    if (erasing) layer.clearRect(0, 0, w, h)
    else layer.drawImage(original.canvas, 0, 0)
    layer.restore()
    last = { x, y }
    draw()
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    if (history.length >= 5) history.shift()
    history.push(layer.getImageData(0, 0, w, h))
    last = null
    stroke(e)
  }
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) stroke(e)
  }
  container.onclick = (e) => {
    const op = e.target.closest('button')?.dataset.tool
    if (op === 'undo' && history.length) {
      layer.putImageData(history.pop(), 0, 0)
      draw()
    }
    if (op === 'erase' || op === 'add') {
      erasing = op === 'erase'
      for (const b of container.querySelectorAll('.seg button'))
        b.classList.toggle('on', b.dataset.tool === op)
    }
    if (op === 'done') {
      const cut = crop(layer)
      if (cut) done(cut, layer)
      else container.querySelector('small').textContent = 'Верните часть вещи кистью.'
    }
    if (op === 'cancel') done()
  }
  draw()
}
