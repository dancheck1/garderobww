import { dominantColors, rgbOf } from './traits.js'
import { styles } from './art.js'

export const framingChoices = {
  outfit:'В полный рост', whole:'Весь кадр', left:'Образ слева', right:'Образ справа',
}

export function zoneFor(item) {
  const part = styles[item.style][1]
  if (part==='Верх' || part==='Верхняя одежда') return 'top'
  if (part==='Низ') return 'bottom'
  return 'all'
}

// Fractions of the chosen frame. These are intentionally user-selectable
// crops, not a pose detector. Flat lays and product shots use "whole".
export function regionsFor(frame) {
  if (frame==='whole') return {all:[0,0,1,1]}
  const x = frame==='right' ? .5 : 0
  const w = frame==='left' || frame==='right' ? .5 : 1
  return {
    all:[x,0,w,1], top:[x+w*.15,.15,w*.7,.39], bottom:[x+w*.16,.49,w*.68,.42],
  }
}

export async function readReference(src) {
  const img = new Image()
  img.src = src
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 32
  const ctx = canvas.getContext('2d',{willReadFrequently:true})
  const frames = {}
  for (const name of Object.keys(framingChoices)) {
    const crops = regionsFor(name)
    const colors = {}
    for (const [part,[x,y,w,h]] of Object.entries(crops)) {
      const margin = part==='all' ? .15 : .29
      ctx.clearRect(0,0,32,32)
      ctx.drawImage(img,(x+w*margin)*img.width,(y+.14*h)*img.height,
        w*(1-2*margin)*img.width,h*.72*img.height,0,0,32,32)
      colors[part] = dominantColors(ctx.getImageData(0,0,32,32).data).slice(0,2)
    }
    frames[name] = {src,crops,colors,embeddings:new Map()}
  }
  return {src,frames,initial:img.height>img.width*1.14 ? 'outfit' : 'whole'}
}

// Cheap slot-aware palette matching runs before the eight-item shortlist.
// Only shortlisted photos will need the expensive encoder.
export function referenceHints(frame,items) {
  const hints = new Map()
  for (const item of items) {
    const zone = zoneFor(item)
    const colors = frame.colors[zone] || frame.colors.all
    if (!colors?.length) continue
    const rgb = rgbOf(item.color)
    const distance = Math.min(...colors.map((hex,n) =>
      Math.hypot(...rgbOf(hex).map((value,k)=>value-rgb[k])) + n*24))
    const strength = frame.colors[zone] && zone!=='all' ? 1 : .52
    hints.set(item.id,.5+strength*(Math.exp(-distance/112)-.5))
  }
  return hints
}
