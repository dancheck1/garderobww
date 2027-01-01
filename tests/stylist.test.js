import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { item, blank, upgrade, validate, removeItem } from '../app/src/main/assets/model.js'
import { candidates, rankLooks, addReaction } from '../app/src/main/assets/recommend.js'
import { regionsFor, referenceHints } from '../app/src/main/assets/inspiration.js'
import { patternScore, shapeOf, personalPatterns } from '../app/src/main/assets/patterns.js'
import { catalogRows, catalogTypes, catalogStyles, catalogCuts } from '../app/src/main/assets/catalog.js'
import { stylePhotos } from '../app/src/main/assets/samples.js'
import { fitKey,reuseFit } from '../app/src/main/assets/vision.js'
import { aesthetics } from '../app/src/main/assets/traits.js'

const wardrobe = (...items)=>({...blank(),items})
const top = (color='#ffffff',cut='regular')=>Object.assign(item('tee',color),{silhouette:cut,fashion:['casual']})
function best(db,query={}) {
  const {ranked} = candidates(db,query)
  return rankLooks(ranked)[0].items[0]
}

test('Fashionpedia · unique train images, disjoint validation records and valid attribute codes',()=>{
  const keys = new Set()
  const labels = new Set()
  for (const row of catalogRows) {
    const [key,record] = row.split(':')
    assert.ok(!keys.has(+key))
    keys.add(+key)
    const style=catalogStyles[parseInt(record[0],36)]
    assert.ok(aesthetics[style])
    labels.add(style)
    assert.ok(record.length>=5 && record.length%2===1)
    for (let k=1;k<record.length;k+=2) {
      assert.ok(catalogTypes[parseInt(record[k],36)])
      assert.ok(catalogCuts[record[k+1]]!==undefined)
    }
  }
  assert.equal(keys.size,25883)
  assert.equal(labels.size,12)
  const val = JSON.parse(readFileSync(new URL('./fashionpedia-val.json', import.meta.url)))
  assert.equal(val.length,435)
  for(const [key] of val) assert.ok(!keys.has(key))
  const score = (a,b)=>patternScore({item:item(a)},{item:item(b)})
  assert.ok(score('shirt','pants')>score('shirt','shorts'))
  assert.ok(score('tank','skirt')>score('tank','jeans'))
  assert.equal(score('tee','shoe'),undefined)
})

test('All 12 photo cards load from the app and 3.4 style votes do not imply votes on new pictures',()=>{
  assert.deepEqual(Object.keys(stylePhotos),Object.keys(aesthetics))
  for (const [k,p] of Object.entries(stylePhotos)) {
    assert.ok(p.author && p.pieces)
    assert.ok(statSync(new URL('../app/src/main/assets/taste-'+k+'.jpg',import.meta.url)).size>5000)
  }
  const a=top('#fdfdfd','regular')
  const old = {votes:{casual:1},events:[]}
  assert.equal(personalPatterns(old).feature(a).preference,0)
  assert.ok(personalPatterns({...old,photoVotes:{casual:1}}).feature(a).preference>0)
  const db = wardrobe(a)
  db.taste = {...old,photoVotes:{casual:1}}
  assert.deepEqual(upgrade(structuredClone(db)),db)
  db.taste.photoVotes.casual=-1
  assert.throws(()=>validate(db))
  delete db.taste
  a.silhouette='invalid'
  assert.throws(()=>validate(db))
})

test('Colour, cut and pair preferences transfer to new items and disappear on removal',()=>{
  const a=top('#ffffff'), b=top('#181818'), c=top('#181818','oversize'), d=item('jeans')
  const db=wardrobe(a,b,c,d)
  const source = top('#171717','oversize')
  source.status='basket'
  db.items.push(source)
  addReaction(db,'wear',[source,d])
  assert.equal(best(db),c)
  assert.equal(best(db,{excluded:[c.id]}),b)
  const history=personalPatterns({})
  history.learn([source,d],2)
  const pair = (x,y)=>history.pair(history.feature(x),history.feature(y))
  assert.ok(pair(c,d)>pair(a,d) && pair(c,d)>pair(c,item('shorts')))
  assert.equal(shapeOf(item('tee','#ffffff','Футболка оверсайз')),'oversize')
  assert.equal(shapeOf(item('tee')),'')
  removeItem(db,source.id)
  assert.equal(best(db),a)
})

test('Exploration changes a repeated outfit, never overriding a pin, exclusion or washing',()=>{
  const a=top(), b=top(), c=top(), d=item('jeans')
  c.status='washing'
  const db=wardrobe(a,b,c,d)
  addReaction(db,'wear',[a,d])
  assert.equal(best(db,{mode:'personal'}),a)
  assert.equal(best(db,{mode:'explore'}),b)
  assert.equal(best(db,{mode:'explore',pinned:[a.id]}),a)
  assert.equal(best(db,{mode:'explore',excluded:[b.id]}),a)
})

test('A two-look photo selects the right half and palette matching happens before truncation',()=>{
  assert.deepEqual(regionsFor('whole'),{all:[0,0,1,1]})
  assert.ok(regionsFor('right').top[0]>.5)
  assert.ok(regionsFor('left').bottom[0]<.5)
  const last=top('#e00101')
  const db=wardrobe(...Array.from({length:12},()=>top()),last,item('jeans','#181818'))
  const referenceHintsMap=referenceHints({colors:{top:['#e00101'],bottom:['#191919'],all:['#cccccc']}},db.items)
  assert.equal(referenceHintsMap.get(last.id),1)
  assert.equal(best(db,{referenceHints:referenceHintsMap}),last)
  assert.notEqual(best(db,{referenceHints:referenceHintsMap,excluded:[last.id]}),last)
})

test('New shoes alone do not turn a recent base into a new suggestion',()=>{
  const a=top(), b=top(), denim=item('jeans'), shoes=item('sneaker'), spare=item('sneaker')
  const db=wardrobe(a,b,denim,shoes,spare)
  addReaction(db,'shown',[a,denim,shoes])
  assert.equal(best(db,{pinned:[spare.id]}),b)
  assert.equal(best(db,{pinned:[spare.id,a.id]}),a)
})

test('Thick loose layers fit better under a relaxed jacket',()=>{
  const hoodie=Object.assign(item('hoodie'),{material:'Флис',silhouette:'oversize'})
  const slim=Object.assign(item('jacket'),{silhouette:'slim'})
  const loose=Object.assign(item('jacket'),{silhouette:'relaxed'})
  const db=wardrobe(hoodie,item('jeans'),slim,loose)
  const {ranked}=candidates(db,{season:'Осень'})
  assert.equal(ranked.length,2)
  assert.ok(ranked.find(x=>x.items.includes(loose)).match>ranked.find(x=>x.items.includes(slim)).match)
})

test('FitCheck reuses only identical vectors, labels and input order',()=>{
  const set=[top(),item('jeans')]
  const vectors=new Map(set.map(i=>[i.id,new Float32Array(512)]))
  const previous={vectors,scores:new Map([[fitKey(set),0]])}
  const same=structuredClone(vectors)
  assert.equal(reuseFit([set],same,previous).scores.get(set),0)
  for(const changed of [[...set].reverse(),[{...set[0],style:'shirt'},set[1]],[{...set[0],color:'#101010'},set[1]]]){
    assert.equal(reuseFit([changed],same,previous).missing.length,1)
  }
  same.get(set[0].id)[511]=.00001
  assert.equal(reuseFit([set],same,previous).missing.length,1)
  same.delete(set[0].id)
  const skipped=reuseFit([set],same,previous)
  assert.equal(skipped.missing.length+skipped.scores.size,0)
})

test('Explore can find a new style before there is any wear history',()=>{
  const a=top(), b=top(), c=item('jeans')
  b.fashion=['minimal']
  c.fashion=['casual','minimal']
  const db=wardrobe(a,b,c)
  db.taste={votes:{casual:1},events:[]}
  assert.equal(best(db),a)
  assert.equal(best(db,{mode:'explore'}),b)
  db.taste.votes.minimal=-1
  assert.equal(best(db,{mode:'explore'}),a)
})
