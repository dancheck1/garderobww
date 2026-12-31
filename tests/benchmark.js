// Repeatable local load test. This measures rule-based candidate search only.
import assert from 'node:assert/strict'
import { blank, item, available } from '../app/src/main/assets/model.js'
import { styles, palette } from '../app/src/main/assets/art.js'
import { candidates, rankLooks, addReaction } from '../app/src/main/assets/recommend.js'

const types = Object.keys(styles)
const occasions = ['any','business','walk','active','study','evening']
for (const size of [50,200,500]) {
  const db = blank()
  db.items = Array.from({length:size}, (_,k) => {
    const row = item(types[k%types.length], palette[k%palette.length])
    if (k%11 === 0) row.status = 'basket'
    row.fav = k%7 === 0
    return row
  })
  const times = []
  const pin = db.items.find((i) => available(i) && i.style === 'jeans')
  const exclude = db.items.find((i) => i.style === 'shirt')
  for (let n=0;n<110;n++) {
    const query = {
      occasion:occasions[n%occasions.length], season:n%2 ? 'Осень' : 'Любой',
      pinned:n%3 ? [] : [pin.id], excluded:[exclude.id],
    }
    const start = performance.now()
    const { ranked } = candidates(db,query)
    const result = rankLooks(ranked)
    if (n>=10) times.push(performance.now()-start)
    assert.equal(result.length,3)
    assert.ok(ranked.length<=80)
    for (const {items} of result) {
      assert.ok(items.every((i) => i.id!==exclude.id && available(i,query.season)))
      assert.ok(!query.pinned.length || items.includes(pin))
      const groups = new Set(items.map((i) => styles[i.style][1]))
      assert.equal(groups.size,items.length)
      assert.ok(groups.has('Платья') !== (groups.has('Верх') && groups.has('Низ')))
      addReaction(db,'shown',items)
    }
  }
  times.sort((a,b) => a-b)
  console.log(size+' items, 100 queries, median '+times[49].toFixed(1)+' ms, p95 '+times[94].toFixed(1)+' ms')
}
