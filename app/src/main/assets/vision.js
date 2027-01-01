import { zoneFor } from './inspiration.js'
import { binary } from './resources.js'
import { loadImage, cacheVector, savedVector, vectorRevision } from './storage.js'
import { captions } from './captions.js'
import { colorName } from './traits.js'
import { styles } from './art.js'

const categoryIds = { 'Верх':12, 'Низ':5, 'Платья':3, 'Верхняя одежда':8, 'Обувь':10, 'Аксессуары':2 }
const specialIds = { bag:4, hat:6, cap:6, scarf:9 }
let textTable
async function captionTable() {
  if (!textTable) {
    const data = new Float32Array(await binary('captions.bin'))
    if (data.length !== captions.length * 512) throw Error('Неверный размер словаря')
    textTable = new Map(captions.map((key,i) => [key, data.subarray(i*512, (i+1)*512)]))
  }
  return textTable
}

async function clipPixels(src, crop) {
  const img = new Image()
  img.src = src
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 224
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0,0,224,224)
  // Fit the whole inspiration photo. Product shots use FitCheck's central crop.
  const [x,y,width,height] = crop || [0,0,1,1]
  const iw = img.width*width, ih = img.height*height
  const scale = 224 / (crop ? Math.max : Math.min)(iw,ih)
  const w = Math.round(iw*scale), h = Math.round(ih*scale)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img,img.width*x,img.height*y,iw,ih,(224-w)/2,(224-h)/2,w,h)
  const rgba = ctx.getImageData(0,0,224,224).data
  const size = 224 * 224
  const pixels = new Float32Array(size * 3)
  const mean = [0.48145466, 0.4578275, 0.40821073]
  const dev = [0.26862954, 0.26130258, 0.27577711]
  for (let c = 0; c < 3; c++)
    for (let k = 0; k < size; k++) pixels[c*size+k] = (rgba[k*4+c]/255 - mean[c]) / dev[c]
  return pixels
}

function dot(a,b) {
  let total = 0
  for (let k = 0; k < a.length; k++) total += a[k] * b[k]
  return total
}

function invokeModel(worker, payload, signal) {
  signal.throwIfAborted()
  return new Promise((resolve,reject) => {
    const timer = setTimeout(() => finish(null, Error('Истекло время анализа')), 90000)
    function cancel() { finish(null, signal.reason) }
    function finish(value, error) {
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
      worker.onmessage = worker.onerror = null
      if (error) reject(error)
      else resolve(value)
    }
    signal.addEventListener('abort',cancel,{once:true})
    worker.onerror = (e) => finish(null, Error(e.message))
    worker.onmessage = ({ data }) => finish(data.result, data.error && Error(data.error))
    const transfers = payload.wasm ? [payload.wasm, payload.fit, ...(payload.parts || [])] :
      Object.values(payload).filter(ArrayBuffer.isView).map((v) => v.buffer)
    worker.postMessage(payload, transfers)
  })
}

async function createSession(needImages, signal) {
  const [ort, workerCode, wasm, fit] = await Promise.all(
    ['ort.js','score-worker.js','engine.wasm','fitcheck.onnx'].map(binary),
  )
  const parts = []
  if (needImages) {
    for (let i = 0; i < 5; i++) {
      signal.throwIfAborted()
      parts.push(await binary('fashion-' + i + '.bin'))
    }
  }
  signal.throwIfAborted()
  const url = URL.createObjectURL(new Blob([ort,'\n;',workerCode], { type:'text/javascript' }))
  const worker = new Worker(url)
  URL.revokeObjectURL(url)
  try {
    await invokeModel(worker, { wasm, fit, parts: needImages ? parts : null }, signal)
    return worker
  } catch (e) {
    worker.terminate()
    throw e
  }
}

function fitBatch(looks, vectors, table) {
  const count = looks.length
  const features = new Float32Array(count * 5 * 1024)
  const categories = new Int32Array(count * 5)
  const mask = new Float32Array(count * 6)
  looks.forEach((items, n) => {
    mask.fill(-10000, n*6 + items.length + 1, (n+1)*6)
    items.forEach((item, k) => {
      const index = n*5+k
      const title = table.get(item.style + '/' + colorName(item.color))
      categories[index] = specialIds[item.style] || categoryIds[styles[item.style][1]]
      features.set(vectors.get(item.id), index*1024)
      features.set(title, index*1024+512)
    })
  })
  return { count, categories, mask, features }
}

// FitCheck receives the garments in order. Keep just the previous batch's
// numbers, never photos or an idle WASM runtime. A restored wardrobe may
// reuse an id, so compare every model input, including the actual embedding.
let lastFit={vectors:new Map(),scores:new Map()}
export function clearFitScores(){lastFit={vectors:new Map(),scores:new Map()}}
export function fitKey(items){
  return JSON.stringify(items.map(i=>[i.id,i.style,colorName(i.color)]))
}
export function reuseFit(sets,vectors,previous){
  const identical=new Set()
  for(const [id,v] of vectors){
    const old=previous.vectors.get(id)
    if(old?.length===v.length&&v.every((x,j)=>x===old[j]))identical.add(id)
  }
  const scores=new Map(),missing=[]
  for(const set of sets){
    if(set.length<2||!set.every(i=>vectors.has(i.id)))continue
    const saved=set.every(i=>identical.has(i.id))?previous.scores.get(fitKey(set)):undefined
    if(saved!==undefined)scores.set(set,saved)
    else missing.push(set)
  }
  return {scores,missing}
}

// Only sets with all photos are scored by FitCheck. Missing scores use rules.
// Reference search can use a text vector for a garment without a photograph.
export async function analyzeLooks(sets, reference, tag, signal, progress) {
  const items = [...new Map(sets.flat().map((i) => [i.id, i])).values()]
  const photos = items.filter((i) => i.cut || i.photo)
  if (!reference && !photos.length) return {}
  if (!reference && !tag && !sets.some((set) => set.length >= 2 && set.every((i) => i.cut || i.photo)))
    return {}
  const revision = vectorRevision()
  const vectors = new Map()
  const pending = []
  const table = await captionTable()
  const saved=await Promise.all(photos.map(i=>savedVector(i.id)))
  signal.throwIfAborted()
  photos.forEach((i,j)=>{
    if(saved[j])vectors.set(i.id,saved[j])
    else pending.push(i)
  })
  progress(pending.length ? 'Загружаем FashionCLIP…' : 'Сравниваем образы…')
  const zones = reference ? [...new Set(['all',...items.map(zoneFor)])]
    .filter((name)=>reference.crops[name] && !reference.embeddings.has(name)) : []
  const imagesNeeded=!!(pending.length||zones.length)
  const cached=imagesNeeded?null:reuseFit(sets,vectors,lastFit)
  const worker=imagesNeeded||cached.missing.length?await createSession(imagesNeeded,signal):null
  try {
    async function encode(src, crop) {
      const pixels = await clipPixels(src,crop)
      const vector = await invokeModel(worker, { pixels }, signal)
      if (vector.length !== 512 || !vector.every(Number.isFinite)) throw Error('Ошибка признаков фото')
      return vector
    }
    for (const [n,name] of zones.entries()) {
      progress('Сравниваем с примером · '+(n+1)+' из '+zones.length)
      const embedding = await encode(reference.src,reference.crops[name])
      reference.embeddings.set(name,embedding)
    }
    const ref = reference && reference.embeddings.get('all')
    for (const [k,i] of pending.entries()) {
      progress('Анализ фото · ' + (k+1) + ' из ' + pending.length)
      const field = i.cut ? 'cut' : 'photo'
      const src = i[field] === true ? await loadImage(i.id + field) : i[field]
      const vector = await encode(src,false)
      vectors.set(i.id,vector)
      cacheVector(i.id,vector,revision)
    }
    const referenceScores = new Map(), referenceText = new Map(), visualStyle = new Map()
    for (const item of items) {
      const image = vectors.get(item.id)
      if (ref) {
        const embedding = image || table.get(item.style+'/'+colorName(item.color))
        const region = reference.embeddings.get(zoneFor(item))
        const similarity = region ? .38*dot(embedding,ref) + .62*dot(embedding,region) : dot(embedding,ref)
        const scores = image ? referenceScores : referenceText
        scores.set(item.id, similarity)
      }
      if (tag && image) visualStyle.set(item.id, dot(image,table.get(tag)))
    }
    const {scores:fit,missing:complete}=cached||reuseFit(sets,vectors,lastFit)
    for (let start=0; start < complete.length; start+=16) {
      const group = complete.slice(start, start+16)
      const scores = await invokeModel(worker, fitBatch(group,vectors,table), signal)
      if (!scores.every(Number.isFinite)) throw Error('Ошибка оценки комплекта')
      group.forEach((set,k) => fit.set(set,scores[k]))
    }
    signal.throwIfAborted()
    lastFit={vectors,scores:new Map([...fit].map(([set,score])=>[fitKey(set),score]))}
    return { fit, referenceScores, referenceText, visualStyle, encoded: vectors.size, computed: pending.length }
  } finally { worker?.terminate() }
}
