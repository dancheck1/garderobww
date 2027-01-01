import { binary } from './resources.js'
import { removeBorder } from './transfer.js'
import { dominantColors } from './traits.js'
function surface(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d', { willReadFrequently: true })
}
// Reuse a warm WASM runtime for classification after matting. Never share
// in-flight workers between edits, and release the runtime after a brief idle period.
let idleVision, idleTimer
function releaseIdle() {
  clearTimeout(idleTimer)
  idleVision?.terminate()
  idleVision = null
}
async function runVision(tensor, side, filename) {
  const model = await binary(filename)
  let worker = idleVision,
    timer,
    wasm
  idleVision = null
  clearTimeout(idleTimer)
  if (!worker) {
    const [ort, code, engine] = await Promise.all(['ort.js', 'matte.js', 'engine.wasm'].map(binary))
    wasm = engine
    const url = URL.createObjectURL(new Blob([ort, '\n;', code], { type: 'text/javascript' }))
    try {
      worker = new Worker(url)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  try {
    const values = await new Promise((ok, fail) => {
      timer = setTimeout(() => fail(Error('Время обработки истекло')), 30000)
      worker.onerror = (e) => fail(Error(e.message))
      worker.onmessage = ({ data }) => (data.error ? fail(Error(data.error)) : ok(data.values))
      worker.postMessage(
        { wasm, model, tensor, side },
        wasm ? [wasm, model, tensor.buffer] : [model, tensor.buffer],
      )
    })
    worker.onmessage = worker.onerror = null
    releaseIdle()
    idleVision = worker
    idleTimer = setTimeout(releaseIdle, 6000)
    return values
  } catch (e) {
    worker.terminate()
    throw e
  } finally {
    clearTimeout(timer)
  }
}
function normalizeRGB(input, side) {
  const size = side * side,
    rgb = input.getImageData(0, 0, side, side).data
  const channels = new Float32Array(size * 3)
  for (let p = 0; p < size; p++) {
    channels[p] = (rgb[4 * p] / 255 - 0.485) / 0.229
    channels[size + p] = (rgb[4 * p + 1] / 255 - 0.456) / 0.224
    channels[2 * size + p] = (rgb[4 * p + 2] / 255 - 0.406) / 0.225
  }
  return channels
}
// Output order is the sorted list of training labels from tools/train_types.py.
const classes = [
  'bag',
  'blouse',
  'dress',
  'hat',
  'jacket',
  'jeans',
  'jogger',
  'knit',
  'loafer',
  'pants',
  'sandal',
  'scarf',
  'shirt',
  'shoe',
  'shorts',
  'skirt',
  'sneaker',
  'socks',
  'sweat',
  'tank',
  'tee',
  'underwear',
]
export async function recognizeType(src) {
  const im = new Image()
  im.src = src
  await im.decode()
  const input = surface(224, 224)
  input.fillStyle = 'white'
  input.fillRect(0, 0, 224, 224)
  const scale = 224 / Math.max(im.width, im.height),
    w = Math.round(scale * im.width),
    h = Math.round(scale * im.height)
  input.imageSmoothingQuality = 'high'
  input.drawImage(im, Math.floor((224 - w) / 2), Math.floor((224 - h) / 2), w, h)
  const logits = await runVision(normalizeRGB(input, 224), 224, 'types.onnx')
  const ranking = classes.map((key, i) => ({ key, value: logits[i] })).sort((a, b) => b.value - a.value)
  const total = ranking.reduce((sum, row) => sum + Math.exp(row.value - ranking[0].value), 0)
  const confidence = Number.isFinite(total) ? 1 / total : 0
  if (confidence < 0.2) return { keys: [], confident: false }
  const keys = ranking.slice(0, 3)
    .filter((r) => Math.exp(r.value - ranking[0].value) / total > 0.035)
    .map((r) => r.key)
  return { keys, confident: confidence >= 0.60 }
}
async function infer(ctx, w, h) {
  const input = surface(320, 320)
  input.drawImage(ctx.canvas, 0, 0, 320, 320)
  const result = await runVision(normalizeRGB(input, 320), 320, 'u2netp.onnx')
  const alpha = input.createImageData(320, 320)
  let high = 0,
    low = 1
  for (const value of result) {
    high = Math.max(value, high)
    low = Math.min(value, low)
  }
  if (high - low < 0.09) throw Error('Не удалось выделить предмет')
  for (let j = 0; j < result.length; j++) {
    const a = Math.max(0, Math.min(1, ((result[j] - low) / (high - low) - 0.22) / 0.56))
    alpha.data[j * 4 + 3] = 255 * a * a * (3 - 2 * a)
  }
  input.putImageData(alpha, 0, 0)
  const out = surface(w, h)
  out.imageSmoothingQuality = 'high'
  out.drawImage(input.canvas,0,0,w,h)
  refineBoundary(ctx,out,w,h)
  return out
}
// Snap uncertain pixels of the 320px mask to similar colours in the
// original image. Confident foreground, fine prints and holes stay intact.
function refineBoundary(ctx,out,w,h){
  const step=Math.max(1,Math.round(Math.max(w,h)/320))
  const src=ctx.getImageData(0,0,w,h).data
  const mask=out.getImageData(0,0,w,h),data=mask.data
  const alpha=new Uint8Array(w*h)
  for(let i=0;i<alpha.length;i++)alpha[i]=data[i*4+3]
  const offsets=[-step,step,-step*w,step*w,-step*w-step,-step*w+step,step*w-step,step*w+step]
  for(let y=step;y<h-step;y++)for(let x=step;x<w-step;x++){
    const i=y*w+x,a=alpha[i],j=i*4
    if(a<4||a>251)continue
    let weight=1,total=a
    for(const delta of offsets){
      const k=(i+delta)*4
      const d=Math.abs(src[j]-src[k])+Math.abs(src[j+1]-src[k+1])+Math.abs(src[j+2]-src[k+2])
      const similarity=1/(1+d*d/900)
      weight+=similarity
      total+=similarity*alpha[i+delta]
    }
    const edge=total/weight
    data[j+3]=Math.min(255,Math.max(0,a+(edge-a)*1.6))
  }
  out.putImageData(mask,0,0)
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
  if(!segment){
    ctx.globalCompositeOperation='destination-over'
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,w,h)
    return {photo:ctx.canvas.toDataURL('image/jpeg',.9),cut:'',view:'photo',mask:null,matte:''}
  }
  const pixels=ctx.getImageData(0,0,w,h)
  const original=pixels.data
  let transparent = 0
  for (let j = 3; j < original.length; j += 4) if (original[j] < 60) transparent++
  const originalMask = transparent > 0.04 * w * h
  let mask
  if (originalMask) {
    mask = surface(w, h)
    mask.drawImage(ctx.canvas, 0, 0)
  } else if(!transparent&&removeBorder(original,w,h,true)){
    mask=surface(w,h)
    mask.putImageData(pixels,0,0)
  }
  ctx.globalCompositeOperation = 'destination-over'
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'source-over'
  const photo = ctx.canvas.toDataURL('image/jpeg', 0.9)
  if (!mask) {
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

export function fabricPalette(mask) {
  if (!mask) return []
  const sample = surface(96, 96)
  sample.drawImage(mask.canvas, 0, 0, 96, 96)
  const rgba=sample.getImageData(0,0,96,96).data
  // Exclude the fringe where foreground mixes with a light/dark backdrop.
  const inside=rgba.slice()
  let count=0
  for(let y=0;y<96;y++)for(let x=0;x<96;x++){
    const a=4*(96*y+x)+3
    if(!x||!y||x===95||y===95||Math.min(rgba[a-4],rgba[a+4],rgba[a-384],rgba[a+384])<240)inside[a]=0
    if(inside[a]>=215)count++
  }
  const source=count>150?inside:rgba
  // Use a channel median within a colour family. Shadows and scattered
  // highlights should not tint a white or black garment.
  return dominantColors(source).map(hex=>{
    const ref=[1,3,5].map(k=>parseInt(hex.slice(k,k+2),16))
    const hist=new Uint16Array(3*256)
    let n=0
    for(let i=0;i<source.length;i+=4){
      if(source[i+3]<215)continue
      const d=(source[i]-ref[0])**2+(source[i+1]-ref[1])**2+(source[i+2]-ref[2])**2
      if(d>45*45)continue
      n++
      for(let j=0;j<3;j++)hist[256*j+source[i+j]]++
    }
    if(n<15)return hex
    return '#'+ref.map((_,j)=>{
      let sum=0,k=0
      while(k<255&&(sum+=hist[256*j+k])<n/2)k++
      return k.toString(16).padStart(2,'0')
    }).join('')
  })
}
