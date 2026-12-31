import { catalogRows, catalogTypes, catalogCuts, catalogStyles } from './catalog.js'
import { stylePhotos } from './samples.js'
import { colorName } from './traits.js'
import { styles } from './art.js'

export const silhouettes = {
  '':'Авто по названию', slim:'Приталенный', regular:'Прямой', relaxed:'Свободный', oversize:'Оверсайз',
}
export function shapeOf(item) {
  if (!['Верх','Низ','Верхняя одежда','Платья'].includes(styles[item.style][1])) return ''
  if (item.silhouette) return item.silhouette
  const name = [item.name,item.customType].join(' ').toLowerCase()
  if (/оверсайз|over[ -]?size/.test(name)) return 'oversize'
  if (/свободн|широк|бэгги|relaxed|loose|baggy|wide[ -]?leg/.test(name)) return 'relaxed'
  if (/притален|облега|узк|скинни|slim|skinny|в обтяжку/.test(name)) return 'slim'
  if (/прямо|классическ|regular|straight/.test(name)) return 'regular'
  return ''
}

const mappedTypes = { blouse:'shirt', sweat:'tee', long:'tee', jumper:'knit', cap:'hat' }
const kindOf = (item) => mappedTypes[item.style] || item.style
const keyPair = (a,b) => a<b ? a+'|'+b : b+'|'+a
const bump = (m,k,v=1) => m.set(k,(m.get(k)||0)+v)
let catalogIndex

// Aggregate only on first use. Learn directed frequencies for top -> bottom,
// top -> layer, dress -> accessory, etc. Unknown shoes are not treated as trainers.
function buildPatterns() {
  const counts = new Map(), cuts = new Map(), byTag = new Map()
  for (const row of catalogRows) {
    const start = row.indexOf(':')+1
    const tag = catalogStyles[parseInt(row[start],36)]
    for (let a=start+1; a<row.length; a+=2) {
      const first = catalogTypes[parseInt(row[a],36)]
      for (let b=a+2; b<row.length; b+=2) {
        const second = catalogTypes[parseInt(row[b],36)]
        if (second==='shoe') continue
        const base = first+'/'+styles[second][1]
        const pair = base+'/'+second
        bump(counts,base)
        bump(counts,pair)
        bump(byTag,tag+base)
        bump(byTag,tag+pair)
        const left = catalogCuts[row[a+1]], right = catalogCuts[row[b+1]]
        if (left && right) {
          bump(cuts,pair+left)
          bump(cuts,pair+left+right)
        }
      }
    }
  }
  return { counts, cuts, byTag }
}

export function patternScore(a,b,tag) {
  const group = styles[b.item.style][1]
  if (group==='Обувь' || styles[a.item.style][1]==='Обувь') return
  const first = kindOf(a.item), second = kindOf(b.item)
  if (second==='other') return
  const { counts, cuts, byTag } = catalogIndex ??= buildPatterns()
  const base = first+'/'+group, pair = base+'/'+second
  const n = counts.get(base) || 0
  if (n<15 || !counts.has(pair)) return
  const probability = counts.get(pair)/n
  // Back off to the whole collection for small or noisy style slices.
  const conditional = tag ? ((byTag.get(tag+pair)||0) + 60*probability) /
    ((byTag.get(tag+base)||0) + 60) : probability
  let score = Math.sqrt(.82*probability + .18*conditional)
  if (a.shape && b.shape) {
    const count = cuts.get(pair+a.shape) || 0
    const hits = cuts.get(pair+a.shape+b.shape) || 0
    score += .22 * (hits - count*.25) / (count+20)
  }
  return Math.min(1,score)
}

// Personal evidence is rebuilt from the existing event log. Reset, deletion and
// time decay also apply to learned colours, silhouettes, and pairs of garments.
export function personalPatterns(taste) {
  const weights = new Map()
  const describePart = (item) => {
    const group = styles[item.style][1], color = colorName(item.color), shape = shapeOf(item)
    return { type:item.style, color, shape, group }
  }
  function eachPair(a,b,fn) {
    fn('type/'+keyPair(a.type,b.type),.46)
    fn('colors/'+keyPair(a.group+a.color,b.group+b.color),.32)
    if (a.shape && b.shape)
      fn('cuts/'+keyPair(a.group+a.shape,b.group+b.shape),.22)
  }
  function learn(items,value) {
    const parts = items.map(describePart)
    parts.forEach((part,index) => {
      bump(weights,'tone/'+part.color,value*.25)
      bump(weights,part.group+'/'+part.color,value)
      if (part.shape) bump(weights,part.group+'/'+part.shape,value)
      for (let i=0;i<index;i++)
        eachPair(parts[i],part,(key)=>bump(weights,key,value))
    })
  }
  for (const [tag,vote] of Object.entries(taste.photoVotes || {})) {
    const items = stylePhotos[tag].pieces.split(' ').map((part)=>{
      const [style,color,silhouette] = part.split(':')
      return {style,color:'#'+color,silhouette}
    })
    learn(items,.8*vote)
  }
  const score = (name) => Math.tanh((weights.get(name)||0)/2)
  function feature(item) {
    const part = describePart(item)
    const tone = score(part.group+'/'+part.color)*.8 + score('tone/'+part.color)*.2
    const shape = part.shape ? score(part.group+'/'+part.shape) : 0
    return { ...part, tone, shapeVote:shape, preference:.54*tone+.46*shape }
  }
  function pair(a,b) {
    let n=0
    eachPair(a,b,(k,w)=>{ n+=score(k)*w })
    return n
  }
  return {feature, learn, pair}
}
