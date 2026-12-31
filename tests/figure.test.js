import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../app/src/main/assets/three.js'
import { styles } from '../app/src/main/assets/art.js'
import { item } from '../app/src/main/assets/model.js'
import { makeFigure } from '../app/src/main/assets/figure.js'
import { fitBasics, fitOutfit, fitProfile, fitSettings, fitSlot } from '../app/src/main/assets/fitting.js'

test('Примерка сохраняет только совместимые слои и оставляет одну вещь каждого типа', () => {
  const garments=['dress','pants','tee','hoodie','shoe','down','bag','hat','scarf'].map((type)=>item(type))
  const chosen=fitOutfit(garments)
  assert.equal(chosen.bottom.style,'pants')
  assert.equal(chosen.top.style,'hoodie')
  assert.equal(Object.keys(chosen).length,7)
  const dress=fitOutfit([...garments,garments[0]])
  assert.equal(dress.top.style,'dress')
  assert.ok(!dress.bottom)
  assert.deepEqual(fitOutfit([item('underwear'),item('socks'),item('other')]),{})
})

test('Недопустимые параметры аватара сбрасываются без изменения других настроек', () => {
  const initial=fitSettings()
  assert.deepEqual(fitSettings({height:0,depth:NaN,cut:77,skin:null,eyes:-1,fit:1.5}),initial)
  assert.equal(fitSettings({height:175,cut:-9}).height,175)
  assert.equal(fitSettings({cut:5}).cut,5)
})

test('Геометрия всех фасонов, обеих туфель и крайних пропорций остаётся в пределах бюджета', () => {
  const types=Object.keys(styles).filter((style)=>fitSlot({style}))
  assert.equal(types.length,32)
  for (const [k,style] of types.entries()) {
    const person=fitProfile(fitSettings({height:k%2?145:210,shoulders:k%2?86:115,hips:k%2?116:86,
      depth:k%2?120:83,fit:k%3,face:k%3,cut:k%6,glasses:1}))
    const outfit={...fitBasics,...fitOutfit([item('down'),item('bag'),item('scarf'),item(style)])}
    const g=makeFigure(T,person,outfit,k%2===0)
    try {
      const {position,normal,color}=g.attributes
      assert.ok([position,normal,color].every((attribute)=>attribute.array.every(Number.isFinite)),style)
      assert.ok(g.index.array.every((id)=>id<position.count),style)
      assert.ok(g.index.count/3<35000,style)
      assert.ok(g.groups.length<=2)
      const sides=new Set()
      for (let i=0;i<position.count;i++)
        if (position.getY(i)<1) sides.add(Math.sign(position.getX(i)))
      assert.deepEqual([...sides].sort(),[-1,1],style)
      g.computeBoundingBox()
      assert.ok(Math.abs(g.boundingBox.max.y-person.height)<6,style)
    } finally { g.dispose() }
  }
})
