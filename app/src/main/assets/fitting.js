import { styles, drawing } from './art.js'
import { esc, icon } from './controls.js'
import { mirrorView } from './mirror.js'

const fitSlots = {
  top:'Верх', bottom:'Низ', shoes:'Обувь', outer:'Слой', head:'На голову', scarf:'Шарф', bag:'Сумка',
}
export function fitSlot(row) {
  if (row.style==='cap'||row.style==='hat') return 'head'
  if (row.style==='bag'||row.style==='scarf') return row.style
  return {'Верх':'top','Платья':'top','Низ':'bottom','Обувь':'shoes','Верхняя одежда':'outer'}[styles[row.style]?.[1]]
}

const fitRanges={
  height:['Рост',145,210,180,' см'], shoulders:['Плечи',86,115,100,'%'],
  hips:['Бёдра',86,116,100,'%'], depth:['Объём',83,120,100,'%'],
}
const fitChoices={
  face:['Овальное','Широкое','Узкое'],
  cut:['С пробором','Короткая','Кудри','Каре','Хвост','Волны'],
  glasses:['Без очков','В очках'], fit:['По фигуре','Обычный','Свободный'],
  skin:['#f9d6bb','#edb18a','#d99469','#bb744a','#955336','#61372b','#41271f'],
  hair:['#241d26','#4a3028','#764833','#b45c33','#d5a467','#eee1c6','#99959f'],
  eyes:['#57382b','#ac7042','#537b65','#5781ac','#83839b'],
}
const fitDefaults={height:180,shoulders:100,hips:100,depth:100,fit:1,face:0,cut:0,glasses:0,skin:1,hair:1,eyes:0}

export function fitSettings(source) {
  const values={...fitDefaults}
  for (const key of Object.keys(values)) {
    const n=source?.[key]
    const min=fitRanges[key]?.[1]??0, max=fitRanges[key]?.[2]??(fitChoices[key].length-1)
    if (Number.isInteger(n) && n>=min && n<=max) values[key]=n
  }
  return values
}

export function fitProfile(p) {
  return {...p,fit:p.fit-1,skin:fitChoices.skin[p.skin],hair:fitChoices.hair[p.hair],eyes:fitChoices.eyes[p.eyes],
    blush:['#e9ad97','#d78e76','#bd7258','#a05a42','#81422e','#54291f','#382019'][p.skin],
    cut:['sweep','short','curls','bob','tail','waves'][p.cut]}
}

const fitSamples = [
  ['Кэжуал','tee:7384b4','jeans:334664','shoe:fdf6e9'],
  ['Стрит','hoodie:bf6342','jogger:373746','sneaker:f3eee2','hat:324437'],
  ['Классика','shirt:fff6e3','pants:9b8064','blazer:303c52','loafer:462e24'],
  ['Платье','dress:287163','highboot:48332f','bag:c47944'],
  ['Зима','knit:f6ece2','jeans:506684','down:455064','boot:674133','cap:c29268','scarf:ece1cf'],
].map(([title,...entries])=>({
  title,items:entries.map((value)=>{
    const [style,color]=value.split(':')
    return {style,color:'#'+color,name:styles[style][0]}
  }),
}))
export const fitBasics={top:{style:'tee',color:'#f9f4e8'},bottom:{style:'pants',color:'#3e4659'},shoes:{style:'sneaker',color:'#fbfaf3'}}
export function fitOutfit(items) {
  const chosen={}
  for (const row of items) {
    const slot=fitSlot(row)
    if (!slot) continue
    if (slot==='top' && row.style==='dress') delete chosen.bottom
    if (slot==='bottom' && chosen.top?.style==='dress') delete chosen.top
    chosen[slot]=row
  }
  return chosen
}

export function openFitting(wardrobe, picked, art) {
  if (document.getElementById('fitting')) return
  const root=document.createElement('dialog')
  root.id='fitting'
  root.setAttribute('aria-labelledby','fitTitle')
  const rows=wardrobe.filter(fitSlot)
  const presets=structuredClone(fitSamples)
  const samples=presets.flatMap((s)=>s.items)
  const dyes=['#f5eee2','#343341','#5876a1','#96babe','#496953','#9b6b50','#be4e42','#e2a04b','#b89acc']
  const supported=picked.filter(fitSlot)
  let sample=picked.length || rows.length ? -1 : 0
  let chosen=fitOutfit(picked.length ? supported : rows.length ? starter(rows) : presets[0].items)
  let slot=fitSlot(supported[0] || rows[0] || presets[0].items[0])
  let page='outfit', zoom=0, print=true, values=fitSettings(), timer
  function starter(items) {
    const unique=new Map()
    for (const row of items) {
      const key=fitSlot(row)
      if (!unique.has(key) && (['top','bottom','shoes'].includes(key) || rows.length===1)) unique.set(key,row)
    }
    if (unique.get('top')?.style==='dress') unique.delete('bottom')
    return [...unique.values()]
  }
  try { values=fitSettings(JSON.parse(localStorage.getItem('avatar-v1'))) } catch {}
  const button=(name,label,cls='',selected,help='')=>`<button type="button" class="${cls}" data-fit="${name}"
    ${selected===undefined?'':'aria-pressed="'+selected+'"'} ${help?'aria-label="'+esc(help)+'"':''}>${label}</button>`
  const circle=(name,svg,label)=>button(name,icon(svg,19),'fitRound',undefined,label)
  root.innerHTML=`
    <div class="fitStage" data-zoom="0">
      <div class="fitCanvas" tabindex="0" role="group" aria-label="Модель. Вращайте пальцем или стрелками на клавиатуре"></div>
      <div class="fitTop"><h2 id="fitTitle">3D-примерка</h2>${circle('exit','x','Закрыть примерку')}</div>
      <div class="fitScale">${circle('zoomIn','plus','Приблизить')}${circle('zoomOut','minus','Отдалить')}</div>
      <div class="fitSpin">
        ${circle('left','chevron-left','Повернуть влево')}
        ${button('front',icon('rotate-cw',16)+'<output>344°</output>','fitDegree',undefined,'Вид спереди')}
        ${circle('right','chevron-right','Повернуть вправо')}
      </div>
      <div class="fitReport" role="status"></div>
    </div>
    <div class="fitDock">
      <div class="fitTabs">${[['outfit','Вещи'],['face','Лицо'],['body','Фигура']].map(([k,v])=>button('page:'+k,v,'',page===k)).join('')}</div>
      <div class="fitPanel"></div>
    </div>`
  const el=(selector)=>root.querySelector(selector)
  const panel=el('.fitPanel')
  document.body.append(root)
  root.showModal()
  document.dispatchEvent(new Event('fitting-state'))
  function report(message) {
    const note=el('.fitReport')
    note.textContent=message
    clearTimeout(timer)
    timer=setTimeout(()=>{note.textContent=''},2800)
  }
  const viewer=mirrorView(el('.fitStage'),report)
  const canPrint=()=>['tee','long','sweat','hoodie','tank','polo','shirt','blouse'].includes(chosen.top?.style) &&
    !!((chosen.top.view==='cut' && chosen.top.cut) || chosen.top.stripe)
  function redraw() {
    viewer.update(fitProfile(values),{...fitBasics,...chosen},print && canPrint())
  }
  function focus(level) {
    zoom=Math.max(0,Math.min(2,level))
    el('[data-fit=zoomIn]').disabled=zoom===2
    el('[data-fit=zoomOut]').disabled=zoom===0
    viewer.focus(zoom)
  }
  function remember() {
    try { localStorage.setItem('avatar-v1',JSON.stringify(values)) }
    catch { report('Настройки доступны до закрытия примерки') }
  }
  const rowOf=(key,label,colours=false)=>`<div class="fitSet"><h3>${label}</h3>
    <div class="${colours?'fitSwatches':'fitSelect'}">${fitChoices[key].map((v,n)=>
      button(key+':'+n,colours?'<span style="background:'+v+'"></span>':v,'',values[key]===n,
        colours?label+' '+(n+1):'')).join('')}</div></div>`
  function settings() {
    if (page==='face') return rowOf('face','Лицо')+rowOf('skin','Тон кожи',true)+rowOf('cut','Причёска')+
      rowOf('hair','Цвет волос',true)+rowOf('eyes','Цвет глаз',true)+rowOf('glasses','Очки')
    return rowOf('fit','Крой одежды')+Object.entries(fitRanges).map(([k,[title,min,max,,unit]])=>
      `<label class="fitSlider">${title}<output>${values[k]}${unit}</output>
      <input type="range" min="${min}" max="${max}" data-size="${k}" value="${values[k]}"></label>`).join('')+
      '<p>100% — исходные пропорции аватара. Примерка показывает силуэт и сочетание цветов. Размер и натяжение ткани она не рассчитывает.</p>'
  }

  function clothing() {
    const active=chosen[slot]
    const layers=Object.keys(fitSlots).filter((key)=>!rows.length || ['top','bottom','shoes','outer'].includes(key) ||
      chosen[key] || rows.some((r)=>fitSlot(r)===key))
    const pool=rows.filter((r)=>fitSlot(r)===slot)
    const garment=(row,label,code,selected)=>button(code,
      '<span>'+(row.id ? art(row) : drawing(row))+'</span><b>'+esc(label)+'</b>','fitItem',selected)
    const base=fitBasics[slot]
    const basic=base ? garment(base,'Базовое','remove',!active) :
      button('remove','<span>'+icon('x')+'</span><b>Без вещи</b>','fitItem',!active)
    const itemList=pool.map((row)=>garment(row,row.name,'item:'+row.id,active===row)).join('')
    const extra=rows.length ? (active && !active.id ? garment(active,'Пример','example',true) : '') :
      samples.map((row,i)=>fitSlot(row)===slot ? garment(row,row.name,'demo:'+i,row===active) : '').join('')
    return `
      <h3 class="fitCaption">Готовые примеры</h3>
      <div class="fitPresets">${presets.map(({title},i)=>button('sample:'+i,title,'',sample===i)).join('')}</div>
      <h3 class="fitCaption">${rows.length?'Мой шкаф':'Соберите свой вариант'}</h3>
      <div class="fitSlots">${layers.map((key)=>button('slot:'+key,fitSlots[key],'',slot===key)).join('')}</div>
      <div class="fitRack">${basic+extra+itemList}</div>
      ${canPrint() ? button('print',icon(print?'check':'image',16)+(chosen.top.view==='cut' && chosen.top.cut?'Принт с фото':'Полоски'),'fitPrint',print):''}
      ${active && !active.id ? '<div class="fitSwatches fitFabric">'+dyes.map((c,i)=>
        button('fabric:'+i,'<span style="background:'+c+'"></span>','',active.color===c,'Цвет вещи '+(i+1))).join('')+'</div>':''}
      <p>${!rows.length?'Поверните модель пальцем или мышью. Можно менять вещи и цвета.':
        'Вещи показаны по типу и цвету. Для пустых мест используется базовая одежда.'}</p>`
  }
  function show(keep=false) {
    const top=panel.scrollTop
    const scroll=['.fitPresets','.fitSlots','.fitRack'].map((key)=>el(key)?.scrollLeft || 0)
    for (const b of root.querySelectorAll('.fitTabs button')) b.setAttribute('aria-pressed',b.dataset.fit==='page:'+page)
    panel.innerHTML=page==='outfit'?clothing():settings()+button('reset','Сбросить настройки','fitReset')
    panel.scrollTop=keep ? top : 0
    if (page==='outfit') {
      for (const [k,selector] of ['.fitPresets','.fitSlots','.fitRack'].entries()) {
        const rail=el(selector), item=rail.querySelector('[aria-pressed=true]')
        if (keep) rail.scrollLeft=scroll[k]
        if (item && (item.offsetLeft<rail.scrollLeft || item.offsetLeft+item.offsetWidth>rail.scrollLeft+rail.clientWidth))
          rail.scrollLeft=item.offsetLeft-(rail.clientWidth-item.offsetWidth)/2
      }
    }
  }

  root.oninput=(e)=>{
    const range=e.target, key=range.dataset.size
    if (!key) return
    values[key]=Number(range.value)
    range.previousElementSibling.value=range.value+fitRanges[key][4]
    remember()
    redraw()
  }
  root.onclick=(e)=>{
    const node=e.target.closest('button[data-fit]')
    if (!node) return
    const [key,id]=node.dataset.fit.split(':')
    switch (key) {
      case 'exit': return root.close()
      case 'left': return viewer.turn(-45)
      case 'right': return viewer.turn(45)
      case 'front': return viewer.turn(0)
      case 'zoomIn': return focus(zoom+1)
      case 'zoomOut': return focus(zoom-1)
      case 'page':
        page=id
        el('.fitReport').textContent=''
        focus(page==='face'?2:0)
        if (page==='face') viewer.turn(0)
        show()
        return
      case 'slot':
        slot=id
        show(true)
        return
      case 'sample':
        sample=Number(id)
        chosen=fitOutfit(presets[sample].items)
        slot='top'
        focus(0)
        break
      case 'fabric':
        if (chosen[slot] && !chosen[slot].id) chosen[slot].color=dyes[Number(id)]
        break
      case 'demo':
      case 'item': {
        const row=key==='demo' ? samples[Number(id)] : rows.find((i)=>i.id===id)
        chosen=fitOutfit([...Object.values(chosen),row])
        sample=-1
        break
      }
      case 'remove':
        delete chosen[slot]
        if (slot==='bottom' && chosen.top?.style==='dress') delete chosen.top
        sample=-1
        break
      case 'print': print=!print; break
      case 'example': return
      case 'reset':
        for (const k of page==='face'?['skin','eyes','hair','cut','glasses','face']:['fit',...Object.keys(fitRanges)])
          values[k]=fitDefaults[k]
        remember()
        break
      default:
        values[key]=Number(id)
        remember()
        if (['cut','hair'].includes(key) && chosen.head) {
          delete chosen.head
          sample=-1
          report('Головной убор снят, чтобы показать причёску')
        }
    }
    show(true)
    redraw()
  }
  root.onkeydown=(e)=>{
    if (e.target.type==='range') return
    if (e.key==='ArrowRight'||e.key==='ArrowLeft') {
      e.preventDefault()
      viewer.turn(e.key==='ArrowRight'?15:-15)
    }
  }
  root.onclose=()=>{
    clearTimeout(timer)
    viewer.dispose()
    root.remove()
    document.dispatchEvent(new Event('fitting-state'))
  }
  if (Object.keys(chosen).length<supported.length && picked.length)
    report('По одной вещи каждого типа. Сменить их можно внизу.')
  if (supported.length<picked.length) report('Часть вещей не имеет 3D-формы. Остальные доступны в примерке.')
  focus(0)
  show()
  redraw()
}
