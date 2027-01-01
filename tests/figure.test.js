import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { installAvatar } from '../app/src/main/assets/avatar.js'
import { printWidth, printHeight, printLayout, photoColours } from '../app/src/main/assets/transfer.js'
import { fittingQuality } from '../app/src/main/assets/studio-light.js'
import { styles } from '../app/src/main/assets/art.js'
import { item } from '../app/src/main/assets/model.js'
import { makeFigure, garmentCut, fabricKind } from '../app/src/main/assets/figure.js'
import { fitBasics, fitMeasures, fitOutfit, fitProfile, fitSettings, fitSlot } from '../app/src/main/assets/fitting.js'

const baked=readFileSync(new URL('../app/src/main/assets/avatar.bin',import.meta.url))
installAvatar(baked.buffer.slice(baked.byteOffset,baked.byteOffset+baked.byteLength))

test('Примерка сохраняет только совместимые слои и оставляет одну вещь каждого типа', () => {
  const garments=['dress','pants','tee','hoodie','shoe','down','bag','hat','scarf'].map((type)=>item(type))
  const chosen=fitOutfit(garments)
  assert.equal(chosen.bottom.style,'pants')
  assert.equal(chosen.top.style,'tee')
  assert.equal(chosen.mid.style,'hoodie')
  assert.equal(Object.keys(chosen).length,8)
  const dress=fitOutfit([...garments,garments[0]])
  assert.equal(dress.top.style,'dress')
  assert.ok(!dress.bottom)
  assert.deepEqual(fitOutfit([item('underwear'),item('socks'),item('other')]),{})
})

test('Недопустимые параметры аватара сбрасываются без изменения других настроек', () => {
  const initial=fitSettings()
  assert.deepEqual(fitSettings({height:0,depth:NaN,cut:77,skin:null,eyes:-1,fit:1.5,quality:4,chest:123,legs:87}),initial)
  assert.equal(fitSettings({height:175,cut:-9}).height,175)
  assert.equal(fitSettings({cut:5}).cut,5)
})

test('Мерки учитывают рост, сохраняют незаполненные поля и сообщают о пределах модели',()=>{
  const preset=fitSettings({hips:92,light:2,cut:4})
  const {values,limited}=fitMeasures(preset,{height:170,chest:105.6,legs:83,waist:62,arms:NaN})
  assert.deepEqual(limited,['waist'])
  assert.deepEqual(values,{...preset,height:170,chest:110,legs:110,waist:80})
  assert.equal(preset.waist,100)
  assert.deepEqual(fitMeasures(preset,{}).values,preset)
  assert.deepEqual(fitSettings({light:4,pose:-1,motion:7}),fitSettings())
})

test('У всех шести причёсок есть развертка, поза сохраняет опору и проекцию принтов',()=>{
  const figure=(cut,pose)=>makeFigure(fitProfile(fitSettings({cut,pose})),fitBasics,true,0)
  assert.equal(readFileSync(new URL('../app/src/main/assets/groom.bin',import.meta.url)).length,6*256*256*2)
  for(let cut=0;cut<6;cut++){
    const g=figure(cut,0)
    let hair=0,hand=0
    for(let i=0;i<g.color.length/4;i++){
      const mat=g.color[i*4+3]
      if(mat===6&&g.weave[i*4+2]===cut+1)hair++
      if(mat===5&&g.position[i*3+1]<88&&Math.abs(g.position[i*3])>19)hand++
    }
    assert.ok(hair>100&&hand>100)
  }
  const a=figure(0,0),b=figure(0,1)
  assert.deepEqual(a.weave,b.weave)
  let changed=false
  for(let i=0;i<a.position.length;i+=3){
    const y=a.position[i+1]
    if(y<10)assert.deepEqual(a.position.subarray(i,i+3),b.position.subarray(i,i+3))
    if(y>70&&Math.abs(a.position[i]-b.position[i])>1.5)changed=true
  }
  assert.ok(changed)
})

test('Геометрия всех фасонов, обеих туфель и крайних пропорций остаётся в пределах бюджета', () => {
  const types=Object.keys(styles).filter((style)=>fitSlot({style}))
  assert.equal(types.length,32)
  for (const [k,style] of types.entries()) {
    const person=fitProfile(fitSettings({height:k%2?145:210,shoulders:k%2?86:115,hips:k%2?116:86,
      depth:k%2?120:83,legs:k%2?112:88,chest:k%2?121:84,arms:k%2?85:115,waist:k%2?122:80,fit:k%3,face:k%3,cut:k%6,glasses:1}))
    const outfit={...fitBasics,...fitOutfit([item('down'),item('bag'),item('scarf'),item(style)])}
    for (const level of [0,1,2]) {
      const g=makeFigure(person,outfit,k%2===0,level)
      const {position,normal,color,weave,index}=g
      assert.ok([position,normal,color,weave].every(a=>a.every(Number.isFinite)),style)
      assert.equal(position.length,normal.length)
      assert.equal(position.length/3,color.length/4)
      assert.equal(color.length,weave.length)
      assert.equal(color.length,g.sleeveMap.length)
      assert.ok(index.every(id=>id<position.length/3),style)
      assert.ok(index.length/3<[35000,62000,70000][level],style+' '+level+': '+index.length/3)
      const sides=new Set()
      let top=0
      for (let i=0;i<position.length;i+=3) {
        if (position[i+1]<1) sides.add(Math.sign(position[i]))
        top=Math.max(top,position[i+1])
      }
      assert.deepEqual([...sides].sort(),[-1,1],style)
      assert.ok(Math.abs(top-person.height)<6,style)
    }
  }
})

test('Посадка вещи имеет приоритет, слой пальто расширяется вслед за кардиганом',()=>{
  const person=fitProfile(fitSettings())
  const mid={...item('cardigan'),silhouette:'oversize'}
  const outer={...item('coat'),silhouette:'slim'}
  assert.equal(garmentCut(mid,person),1)
  assert.equal(garmentCut(outer,person),-1)
  assert.equal(garmentCut({...mid,fitPreview:0},person),0)
  assert.equal(garmentCut(mid,fitProfile(fitSettings({fit:0}))),-1)
  const shape=(override={},p=person)=>makeFigure(p,{...fitBasics,mid:{...mid,...override},outer})
  const [a,b]=shape().outerShapes
  const [,narrow]=shape({fitPreview:-1}).outerShapes
  assert.ok(b.width>a.width && b.depth>a.depth && b.shellY<a.shellY)
  assert.ok(b.width>narrow.width && b.depth>narrow.depth)
  assert.deepEqual(shape({},{...person,fastening:1}).outerShapes.map(s=>s.opening),[true,false])
  assert.equal(shape({style:'knit'}).outerShapes[0].opening,false)
  const make=(key,value)=>makeFigure({...person,[key]:value},fitBasics).position
  for(const key of ['legs','chest','arms','waist','hips','depth','shoulders']){
    const small=make(key,90),big=make(key,110)
    assert.ok(small.some((v,i)=>Math.abs(v-big[i])>.5),key)
  }
  assert.deepEqual(['tee','jeans','knit','boot'].map(style=>fabricKind({style})),[1,2,3,4])
  assert.equal(fabricKind({style:'jacket',material:'Кожа'}),4)
})

test('Развёртки четырёх слоёв разделены, у платья одна непрерывная область',()=>{
  const person=fitProfile(fitSettings({headModel:1}))
  function verify(items,ids){
    const g=makeFigure(person,items,{top:true,mid:true,outer:true,bottom:true})
    const panels=new Map()
    for(let i=0;i<g.color.length;i+=4){
      const code=g.color[i+3],panel=code>>3
      if(!panel)continue
      assert.ok(code%8>=1&&code%8<=4)
      const v=g.weave[i+3]
      assert.ok(v>=0&&v<=1)
      if(!panels.has(panel))panels.set(panel,new Set())
      panels.get(panel).add(Math.round(v*10))
    }
    assert.deepEqual([...panels.keys()].sort(),ids)
    for(const samples of panels.values())assert.ok(samples.has(0)&&samples.has(10))
  }
  verify({...fitBasics,mid:item('cardigan'),outer:item('coat')},[1,2,3,4])
  verify({...fitBasics,top:item('dress')},[1])
})

test('Развёртка отделяет расправленные и опущенные рукава, сохраняет их цвета',()=>{
  const W=printWidth,H=printHeight
  const pixels=new Uint8ClampedArray(W*H*4)
  function box(x0,y0,w,h,rgba){
    for(let y=y0;y<y0+h;y++)for(let x=x0;x<x0+w;x++)pixels.set(rgba,4*(x+y*W))
  }
  assert.throws(()=>printLayout(pixels,'top'),/Empty/)
  for(const hanging of [true,false]){
    box(0,0,W,H,[250,250,250,hanging?0:255])
    box(80,24,192,370,[22,66,154,255])
    box(10,32,hanging?54:70,hanging?322:91,[200,28,12,255])
    box(hanging?288:272,32,hanging?54:70,hanging?322:91,[11,176,27,255])
    box(155,133,35,50,[250,250,250,255])
    const layout=printLayout(pixels,'top')
    assert.equal(layout.masked,!hanging)
    assert.equal(pixels[(150*W+164)*4+3],255,'Светлый значок внутри одежды сохранён')
    assert.ok(layout.sleeves.every(lines=>lines.length>60))
    assert.ok(layout.body[2]>169&&layout.body[2]<194)
    const dye=photoColours(pixels,layout)
    assert.ok(dye[2]>.5&&dye[4]>.7&&dye[9]>.6)
    assert.deepEqual(printLayout(pixels,'bottom').sleeves,[null,null])
  }
  box(0,0,W,H,[20,10,60,255])
  const logo=printLayout(pixels,'top')
  assert.equal(logo.opaque,true)
  assert.ok(photoColours(pixels,logo).every(v=>v===0))
})

test('Посадка меняет длину, сохраняет принт и оставляет только наружные рукава',()=>{
  const p=fitProfile(fitSettings({pose:1}))
  for(const style of ['tee','polo','knit','dress','shirt','hoodie']){
    const make=extras=>makeFigure(p,{...fitBasics,top:{...item(style),...extras}},true,1)
    const a=make({}),b=make({hemPreview:6,sleevePreview:4})
    function hem(g,arm){
      let min=Infinity
      for(let j=0;j<g.position.length/3;j++){
        if((g.color[4*j+3]>>3)!==1||(Math.abs(g.sleeveMap[4*j])>23000)!==arm)continue
        min=Math.min(min,g.position[3*j+1])
      }
      return min
    }
    assert.ok(hem(a,false)>hem(b,false)+4,style+' hem')
    assert.ok(hem(a,true)>hem(b,true)+2,style+' cuff')
  }
  const dressed=makeFigure(p,{...fitBasics,mid:item('shirt'),outer:item('coat')},true)
  const sides=new Set()
  for(let i=0;i<dressed.sleeveMap.length;i+=4)if(dressed.sleeveMap[i]){
    assert.equal(dressed.color[i+3]>>3,3)
    sides.add(Math.sign(dressed.sleeveMap[i]))
  }
  assert.deepEqual([...sides].sort(),[-1,1])
})

test('Автографика снижает нагрузку при медленном вращении, учитывает паузы и ручной выбор',()=>{
  const low=fittingQuality({cores:2,memory:2,ratio:3})
  const q=fittingQuality({cores:8,memory:8,ratio:3})
  assert.equal(low.get(),0)
  assert.equal(q.get(),2)
  let t=1000
  const run=(n,dt)=>{for(let i=0;i<n;i++)q.frame(t+=dt)}
  run(22,400)
  assert.equal(q.get(),2)
  run(12,44)
  assert.equal(q.get(),1)
  run(12,40)
  assert.equal(q.get(),0)
  run(36,16)
  assert.equal(q.get(),1)
  for(const [k,max] of [280000,620000,1240000].entries()){
    q.set(k+1)
    run(60,47)
    assert.equal(q.get(),k)
    const [w,h]=q.size(1200,860)
    assert.ok(w*h<=max && Math.abs(w/h-1200/860)<.01)
  }
  q.set(0)
  assert.equal(q.get(),1)
})
