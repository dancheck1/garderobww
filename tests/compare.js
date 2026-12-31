// From a full checkout: node tests/compare.js
// Top-only completion on a previously unseen split, without photos or profile.
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { item, blank } from '../app/src/main/assets/model.js'
import { catalogRows, catalogTypes } from '../app/src/main/assets/catalog.js'
import * as current from '../app/src/main/assets/recommend.js'

const base = 'a95576537560a689107b68f5095f86210d977afe'
const src = execFileSync('git',['show',base+':app/src/main/assets/recommend.js'],{encoding:'utf8'})
const code = src.replace(/from '\.\/([\w-]+\.js)'/g,(_,name)=>
  "from '"+new URL('../app/src/main/assets/'+name,import.meta.url).href+"'")
const former = await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
const examples = JSON.parse(readFileSync(new URL('./fashionpedia-val.json', import.meta.url)))
const train = new Set(catalogRows.map(row=>Number(row.split(':')[0])))
assert.equal(train.size,catalogRows.length)
const options = ['pants','jeans','skirt','shorts','jogger']
const counts = Object.fromEntries(options.map(t=>[t,0]))
for (const row of catalogRows) {
  const part = catalogTypes[parseInt(row.split(':')[1][3],36)]
  if (Object.hasOwn(counts,part)) counts[part]++
}
const popularity=options.slice().sort((a,b)=>counts[b]-counts[a])
const ranks = {'3.4':[], '3.5':[], 'Popularity':[]}
for (const [id,kind,cut,answer] of examples) {
  assert.ok(!train.has(id) && options.includes(answer))
  const db = blank()
  // Rotate all five positions per case. This averages out 3.4's input-order ties.
  for(let offset=0;offset<options.length;offset++) {
    const order = options.slice(offset).concat(options.slice(0,offset))
    db.items = [Object.assign(item(kind),{silhouette:cut}), ...order.map(x=>item(x))]
    const query = {pinned:[db.items[0].id], season:'Любой', occasion:'any'}
    for (const [name,engine] of [['3.4',former],['3.5',current]]) {
      const {ranked} = engine.candidates(db,query)
      assert.equal(ranked.length,5)
      const result = engine.rankLooks(ranked,{},5)
      const r = result.findIndex(e=>e.items[1].style===answer) + 1
      assert.ok(r>=1 && r<=5)
      ranks[name].push(r)
    }
    ranks.Popularity.push(popularity.indexOf(answer)+1)
  }
}
console.log(examples.length+' separate outfits, 5 rotations per outfit, no photo inputs.')
const mean = xs=>xs.reduce((a,b)=>a+b)/xs.length
const percent = n=>(100*n).toFixed(2)+'%'
for (const [name,r] of Object.entries(ranks))
  console.log(name, 'Top-1', percent(mean(r.map(k=>Number(k===1)))), 'Top-3',
    percent(mean(r.map(k=>Number(k<=3)))), 'MRR',mean(r.map(k=>1/k)).toFixed(4))
