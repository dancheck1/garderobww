import { styles, drawing } from './art.js'
import { esc, icon } from './controls.js'
import { exampleJersey } from './transfer.js'
import { mirrorView } from './mirror.js'

const fitSlots = {
  top:'Верх', bottom:'Низ', shoes:'Обувь', mid:'Слой', outer:'Куртки', head:'На голову', scarf:'Шарф', bag:'Сумка',
}
export function fitSlot(row) {
  if (row.style==='cap'||row.style==='hat') return 'head'
  if (row.style==='bag'||row.style==='scarf') return row.style
  return {'Верх':'top','Платья':'top','Низ':'bottom','Обувь':'shoes','Верхняя одежда':'outer'}[styles[row.style]?.[1]]
}

const fitRanges={
  height:['Рост',145,210,180,' см'], shoulders:['Плечи',86,115,100,'%'],
  chest:['Грудь',84,121,100,'%'], waist:['Талия',80,122,100,'%'],
  hips:['Бёдра',86,116,100,'%'], depth:['Глубина корпуса',83,120,100,'%'],
  arms:['Объём рук',85,115,100,'%'],legs:['Длина ног',88,112,100,'%'],
}
const fitChoices={
  light:['Студия','День','Вечер'],pose:['Свободно','Прямо'],motion:['Пауза','Дыхание'],
  headModel:['Классическая','MakeHuman'],face:['Овальное','Широкое','Узкое'],
  cut:['С пробором','Короткая','Кудри','Каре','Хвост','Волны'],
  glasses:['Без очков','В очках'], fit:['Slim','Regular','Oversize','По вещам'],
  quality:['Авто','Экономия','Баланс','Детально'],fastening:['Расстегнуть','Застегнуть'],
  skin:['#f9d6bb','#edb18a','#d99469','#bb744a','#955336','#61372b','#41271f'],
  hair:['#241d26','#4a3028','#764833','#b45c33','#d5a467','#eee1c6','#99959f'],
  eyes:['#57382b','#ac7042','#537b65','#5781ac','#83839b'],
}
const fitDefaults={pose:0,light:0,motion:0,height:180,shoulders:100,hips:100,depth:100,waist:100,chest:100,legs:100,arms:100,quality:0,fastening:0,fit:3,headModel:1,face:0,cut:0,glasses:0,skin:1,hair:1,eyes:0}

export function fitSettings(source) {
  const values={...fitDefaults}
  for (const key of Object.keys(values)) {
    const n=source?.[key]
    const min=fitRanges[key]?.[1]??0, max=fitRanges[key]?.[2]??(fitChoices[key].length-1)
    if (Number.isInteger(n) && n>=min && n<=max) values[key]=n
  }
  return values
}

// Approximate centimetres on the base pattern. An inseam is a length,
// so it follows projectY at the crotch instead of scaling like a girth.
const measures={
  height:['Рост',180], shoulders:['Ширина плеч',42], chest:['Обхват груди',96],
  waist:['Обхват талии',82], hips:['Обхват бёдер',100], arms:['Обхват плеча',31],
  legs:['Шаговый шов',81],
}
function measureBase(k,height){
  return measures[k][1]+(k==='legs'?(height-180)*.51:0)
}
export function fitMeasures(current,input){
  const values=fitSettings(current),limited=[]
  for(const key of Object.keys(measures)){
    const cm=input[key]
    if(!Number.isFinite(cm)||cm<=0)continue
    const base=measureBase(key,values.height)
    const n=Math.round(key==='height'?cm:key==='legs'?100+(cm-base)/.7:100*cm/base)
    const [,min,max]=fitRanges[key]
    values[key]=Math.max(min,Math.min(max,n))
    if(n!==values[key])limited.push(key)
  }
  return {values,limited}
}

export function fitProfile(p) {
  return {...p,byItem:p.fit===3,fit:p.fit===3?0:p.fit-1,skin:fitChoices.skin[p.skin],hair:fitChoices.hair[p.hair],eyes:fitChoices.eyes[p.eyes],
    blush:['#e9ad97','#d78e76','#bd7258','#a05a42','#81422e','#54291f','#382019'][p.skin],
    cut:['sweep','short','curls','bob','tail','waves'][p.cut]}
}

const fitFaces=[
  ['Пробор',{cut:0,face:0,skin:1,hair:1,eyes:0,glasses:0}],
  ['Каре',{cut:3,face:2,skin:0,hair:3,eyes:2,glasses:0}],
  ['Кудри',{cut:2,face:1,skin:4,hair:0,eyes:0,glasses:1}],
  ['Волны',{cut:5,face:0,skin:2,hair:2,eyes:3,glasses:0}],
]
const fitSamples = [
  ['Кэжуал','tee:f8f1df','jeans:50698b','shoe:f0e8d9','jacket:926247'],
  ['Стрит','hoodie:49675a','jogger:373746','sneaker:f3eee2','hat:324437'],
  ['Классика','shirt:fff6e3','pants:9b8064','blazer:303c52','loafer:462e24'],
  ['Платье','dress:287163','highboot:48332f','bag:c47944'],
  ['Зима','knit:f6ece2','jeans:506684','down:455064','boot:674133','cap:c29268','scarf:ece1cf'],
  ['Слои','tee:fdf9f2','pants:565b62','cardigan:b39573','coat:38434d','boot:3c3128'],
].map(([title,...entries])=>({
  title,items:entries.map((value)=>{
    const [style,color]=value.split(':')
    return {style,color:'#'+color,name:styles[style][0]}
  }),
}))
export const fitBasics={top:{style:'tee',color:'#f9f4e8'},bottom:{style:'pants',color:'#3e4659'},shoes:{style:'sneaker',color:'#fbfaf3'}}
const middleLayer=row=>['cardigan','shirt','hoodie','sweat','knit','jumper'].includes(row.style)
export function fitOutfit(items) {
  const chosen={}
  for (const row of items) {
    const slot=fitSlot(row)
    if (!slot) continue
    if (slot==='top' && row.style==='dress') delete chosen.bottom
    if (slot==='bottom' && chosen.top?.style==='dress') delete chosen.top
    if(slot==='top' && chosen.top && middleLayer(row) && chosen.top!==row) chosen.mid=row
    else chosen[slot]=row
  }
  return chosen
}

export function openFitting(wardrobe, picked, art, localPanel) {
  if (document.getElementById('fitting')) return
  const root=document.createElement('dialog')
  root.id='fitting'
  root.setAttribute('aria-labelledby','fitTitle')
  const rows=wardrobe.filter(fitSlot)
  const presets=structuredClone(fitSamples)
  if(localPanel)presets.push({title:'Фото',items:structuredClone(presets[0].items.slice(0,3))})
  const presetOrder=presets.map((_,i)=>i)
  if(localPanel)presetOrder.unshift(presetOrder.pop())
  const jerseyIndex=presets.length
  const jersey={...presets[0].items[0],name:'Джерси',color:'#193050',photoKey:'jersey'}
  presets.push({title:'Принт',items:[jersey,{...presets[0].items[1],color:'#5d7087'},presets[0].items[2]]})
  presetOrder.splice(1,0,jerseyIndex)
  const samples=presets.flatMap((s)=>s.items)
  const dyes=['#f5eee2','#343341','#5876a1','#96babe','#496953','#9b6b50','#be4e42','#e2a04b','#b89acc']
  const supported=picked.filter(fitSlot)
  let sample=picked.length || rows.length ? -1 : localPanel ? jerseyIndex-1 : 0
  let chosen=fitOutfit(picked.length ? supported : rows.length ? starter(rows) : presets[sample].items)
  let slot=fitSlot(supported[0] || rows[0] || presets[0].items[0])
  let cuts={},alterations={}
  let page='outfit', zoom=0, rear=false, print=true, values=fitSettings(), timer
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
      <div class="fitShadow"></div>
      <div class="fitCanvas" tabindex="0" role="group" aria-label="Модель. Вращайте пальцем или стрелками на клавиатуре"></div>
      <div class="fitTop"><div><h2 id="fitTitle">Примерочная</h2><button class="fitQuality" type="button" data-fit="graphics">Авто</button></div>${circle('exit','x','Закрыть примерку')}</div>
      <div class="fitScale">${circle('zoomIn','plus','Приблизить')}${circle('zoomOut','minus','Отдалить')}</div>
      <div class="fitFocus">${button('focus:0','Рост','',true)}${button('focus:1','Верх','',false)}${button('focus:3','Низ','',false)}</div>
      <div class="fitSpin">
        ${circle('left','chevron-left','Повернуть влево')}
        ${button('front',icon('rotate-cw',16)+'<output>344°</output>','fitDegree',undefined,'Вид спереди')}
        ${circle('right','chevron-right','Повернуть вправо')}
      </div>
      <div class="fitReport" role="status"></div>
    </div>
    <div class="fitDock">
      <div class="fitTabs">${[['outfit','Вещи'],['face','Лицо'],['body','Фигура'],['scene','Студия']].map(([k,v])=>button('page:'+k,v,'',page===k)).join('')}</div>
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
  const viewer=mirrorView(el('.fitStage'),report,(back)=>{
    if(rear===back)return
    rear=back
    if(page!=='outfit'||!photoRows().some(row=>row.backCut))return
    const expanded=el('.fitAdjust')?.open, scroll=panel.scrollTop
    show(true)
    if(expanded&&el('.fitAdjust')){
      el('.fitAdjust').open=true
      panel.scrollTop=scroll
    }
  })
  const photoRows=()=>['top','mid','outer','bottom'].map(k=>chosen[k]).filter(Boolean)
  const canPrint=()=>photoRows().some(row=>row.backCut||row.view==='cut'&&row.cut||row.stripe)
  function redraw() {
    const styled={...fitBasics,...chosen}
    for(const [key,cut] of Object.entries(cuts)){
      if(styled[key])styled[key]={...styled[key],fitPreview:cut}
    }
    for(const [key,edits] of Object.entries(alterations)){
      if(styled[key])styled[key]={...styled[key],...edits}
    }
    viewer.update(fitProfile(values),styled,print && canPrint())
  }
  function focus(level) {
    zoom=Math.max(0,Math.min(3,level))
    for(const b of root.querySelectorAll('.fitFocus button'))
      b.setAttribute('aria-pressed',b.dataset.fit==='focus:'+zoom)
    el('[data-fit=zoomIn]').disabled=zoom>=2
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
    if(page==='scene')return rowOf('light','Освещение')+rowOf('pose','Поза')+
      rowOf('motion','Движение')+
      '<p>Для сравнения цветов выберите студийный свет. На паузе неподвижная модель не расходует заряд на перерисовку.</p>'
    if (page==='face') return '<div class="fitSelect">'+fitFaces.map(([name,props],index)=>
      button('portrait:'+index,name,'',Object.entries(props).every(([k,v])=>values[k]===v))).join('')+'</div>'+
      rowOf('headModel','Модель лица')+rowOf('face','Форма лица')+rowOf('skin','Тон кожи',true)+rowOf('cut','Причёска')+
      rowOf('hair','Цвет волос',true)+rowOf('eyes','Цвет глаз',true)+rowOf('glasses','Очки')
    return rowOf('fit','Посадка комплекта')+rowOf('quality','Качество графики')+
      '<p>«Авто» подбирает разрешение и детализацию при вращении. «По вещам» учитывает силуэт из карточки каждой вещи.</p>'+
      `<details class="fitAdjust fitCm"><summary>Ввести мерки в сантиметрах</summary>
      <p>Заполните любые поля. Серые числа показывают примерные мерки текущей модели. Шаговый шов измеряют по внутренней стороне ноги.</p>
      <div>${Object.keys(measures).map(k=>{
        const base=measureBase(k,values.height)
        const cm=k==='height'?values.height:k==='legs'?base+(values.legs-100)*.7:base*values[k]/100
        return `<label>${measures[k][0]}<input type="number" step="any" min="1" inputmode="decimal"
          placeholder="${Math.round(cm)}" data-measure="${k}"></label>`
      }).join('')}</div>${button('measure','Применить мерки')}</details>`+
      Object.entries(fitRanges).map(([k,[title,min,max,,unit]])=>
      `<label class="fitSlider">${title}<output>${values[k]}${unit}</output>
      <input type="range" min="${min}" max="${max}" data-size="${k}" value="${values[k]}"></label>`).join('')+
      '<p>100% — исходные пропорции аватара. Примерка показывает силуэт и сочетание цветов. Размер и натяжение ткани она не рассчитывает.</p>'
  }

  function placement(row){
    if(!row||!print||(!row.backCut&&!(row.cut&&row.view==='cut')))return ''
    const values=viewer.placement(row.id||row.photoKey||slot)
    const side=(rear&&row.backCut)||!(row.cut&&row.view==='cut') ? 2:0
    const offset=side?7:4
    const fields=[['Масштаб',75,160,side],['По высоте',-25,25,side+1],
      ['По горизонтали',-35,35,offset],['Видимость фото',0,100,offset+1]]
    if(slot!=='bottom'&&row.style!=='tank')fields.push(['Рисунок на рукавах',0,100,offset+2])
    return '<details class="fitAdjust"><summary>Подогнать принт '+(side?'сзади':'спереди')+'</summary>'+
      fields.map(([label,min,max,i])=>
        '<label class="fitSlider">'+label+'<output>'+values[i]+'%</output>'+
        '<input type="range" min="'+min+'" max="'+max+'" data-align="'+i+'" value="'+values[i]+'"></label>').join('')+
      (fields.length===5?'<p>Рукава переносятся отдельно, если на фото различим их контур. Лучше разложить их в стороны.</p>':'')+
      button('restorePrint:'+side,'Сбросить эту сторону','fitReset')+'</details>'
  }
  function tailor(row){
    if(!row||!['top','outer','mid'].includes(slot))return ''
    const visible=slot===(chosen.outer?'outer':chosen.mid?'mid':'top')
    const fields=[[row.style==='dress'?'Длина платья':'Длина вещи','hemPreview',-4,7]]
    if(visible&&row.style!=='tank')fields.push(['Длина рукавов','sleevePreview',-4,5])
    return '<details class="fitTailor"><summary>Подогнать длину</summary>'+
      fields.map(([label,key,min,max])=>{
        const value=alterations[slot]?.[key]||0
        return `<label class="fitSlider">${label}<output>${value} см</output>
          <input type="range" min="${min}" max="${max}" data-alter="${key}" value="${value}"></label>`
      }).join('')+'<p>Примерное изменение на модели. Настройки действуют до смены вещи или закрытия примерки.</p>'+
      button('restoreLength','Вернуть исходную длину','fitReset')+'</details>'
  }
  function clothing() {
    const active=chosen[slot]
    const layers=Object.keys(fitSlots).filter((key)=>!rows.length || ['top','bottom','shoes','outer','mid'].includes(key) ||
      chosen[key] || rows.some((r)=>fitSlot(r)===key))
    const accepts=r=>slot==='mid'?middleLayer(r)&&r!==chosen.top:fitSlot(r)===slot&&r!==chosen.mid
    const pool=rows.filter(accepts)
    const garment=(row,label,code,selected)=>button(code,
      '<span>'+(row.id ? art(row) : drawing(row))+'</span><b>'+esc(label)+'</b>','fitItem',selected)
    const base=fitBasics[slot]
    const basic=base ? garment(base,'Базовое','remove',!active) :
      button('remove','<span>'+icon('x')+'</span><b>Без вещи</b>','fitItem',!active)
    const itemList=pool.map((row)=>garment(row,row.name,'item:'+row.id,active===row)).join('')
    const extra=rows.length && !(slot==='mid'&&!pool.length) ? (active && !active.id ? garment(active,'Пример','example',true) : '') :
      samples.map((row,i)=>accepts(row) &&
        (row===active || !samples.some((other,j)=>other.style===row.style && accepts(other) && (other===active||j<i))) ?
        garment(row,row.name,'demo:'+i,row===active) : '').join('')
    return `
      <h3 class="fitCaption">Готовые примеры</h3>
      <div class="fitPresets">${presetOrder.map(i=>button('sample:'+i,presets[i].title,'',sample===i)).join('')}</div>
      <h3 class="fitCaption">${rows.length?'Мой шкаф':'Соберите свой вариант'}</h3>
      <div class="fitSlots">${layers.map((key)=>button('slot:'+key,fitSlots[key],'',slot===key)).join('')}</div>
      ${localPanel&&active&&['top','bottom','mid','outer'].includes(slot)?`
        <div class="fitLoad">${[['cut','Фото спереди'],['backCut','Фото сзади']].map(([key,title])=>
          '<label>'+icon(active[key]?'check':'image',16)+title+'<input type="file" accept="image/*" data-panel="'+key+'"></label>').join('')}</div>
        <p>Фото вещи на однотонном фоне или PNG без фона. Снимки удалятся при закрытии примерки.</p>
        `:''}
      <div class="fitActions">
      ${localPanel&&(active?.cut||active?.backCut)?button('clearPhotos','Убрать снимки','fitPrint'):''}
      ${canPrint() ? button('print',icon(print?'check':'image',16)+(photoRows().some(r=>r.cut||r.backCut)?'Принты с фото':'Полоски'),'fitPrint',print):''}
      ${photoRows().some(row=>row.backCut)?button('rear',icon('rotate-cw',16)+(rear?'Спереди':'Со спины'),'fitPrint'):''}
      </div>
      ${placement(active)}
      <div class="fitRack">${basic+extra+itemList}</div>
      ${['top','mid','bottom','outer'].includes(slot)&&(active||base)&&!(slot==='bottom'&&chosen.top?.style==='dress') ?
        '<div class="fitCut"><b>Посадка</b>'+['Общая','Slim','Regular','Oversize'].map((v,n)=>
          button('ease:'+n,v,'',n===0?cuts[slot]==null:cuts[slot]===n-2)).join('')+'</div>':''}
      ${tailor(active||base)}
      ${(slot==='outer'&&chosen.outer||slot==='mid'&&['shirt','cardigan'].includes(chosen.mid?.style)&&!chosen.outer)?rowOf('fastening','Застёжка'):''}
      ${slot==='mid'&&!pool.length&&!extra?'<p>Добавьте в шкаф кардиган, рубашку, свитер, худи или свитшот для второго слоя.</p>':''}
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

  let photoRequest=0
  root.onchange=async e=>{
    const key=e.target.dataset.panel
    if(!localPanel||!key)return
    e.stopPropagation()
    const file=e.target.files?.[0]
    if(!file)return
    const row=chosen[slot],ticket=++photoRequest
    try {
      const data=await localPanel(file)
      if(!root.isConnected||ticket!==photoRequest||row!==chosen[slot])return
      row[key]=data
      row.view='cut'
      rear=key==='backCut'
      print=true
      viewer.turn(0)
      if(rear)viewer.turn(180)
      show(true);redraw()
    }catch{report('Выберите JPG или PNG до 32 МБ.')}
  }
  root.oninput=(e)=>{
    const range=e.target, key=range.dataset.size
    if(range.dataset.align!==undefined){
      const i=+range.dataset.align
      range.previousElementSibling.value=range.value+'%'
      viewer.align(chosen[slot].id||chosen[slot].photoKey||slot,i,+range.value)
      viewer.turn(0)
      rear=i===2||i===3||i>=7
      if(rear)viewer.turn(180)
      return
    }
    if(range.dataset.alter){
      const params=alterations[slot]??={}
      params[range.dataset.alter]=+range.value
      range.previousElementSibling.value=range.value+' см'
      redraw()
      return
    }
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
      case 'front':
        viewer.turn(0)
        if(rear){rear=false;show(true)}
        return
      case 'rear':
        rear=!rear
        viewer.turn(0)
        if(rear)viewer.turn(180)
        show(true)
        return
      case 'portrait':
        Object.assign(values,fitFaces[+id][1])
        delete chosen.head
        sample=-1
        remember()
        break
      case 'zoomIn': return focus(zoom+1)
      case 'zoomOut': return focus(zoom===3?0:zoom-1)
      case 'focus': return focus(+id)
      case 'graphics':
        page='body'
        show()
        return
      case 'ease':
        if(+id===0)delete cuts[slot]
        else cuts[slot]=+id-2
        break
      case 'page':
        page=id
        el('.fitReport').textContent=''
        focus(page==='face'?2:0)
        if (page==='face') {viewer.turn(0);rear=false}
        show()
        return
      case 'slot':
        slot=id
        show(true)
        return
      case 'sample':
        sample=Number(id)
        if(sample===jerseyIndex){
          if(!jersey.cut&&!jersey.backCut){
            jersey.cut=exampleJersey(false);jersey.backCut=exampleJersey(true)
            jersey.view='cut'
          }
          print=true;rear=false;viewer.turn(0)
        }
        cuts={};alterations={}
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
        if(!row)return
        if(slot==='top'&&row.style==='dress')delete chosen.bottom
        if(slot==='bottom'&&chosen.top?.style==='dress')delete chosen.top
        chosen[slot]=row
        delete alterations[slot]
        delete cuts[slot]
        sample=-1
        break
      }
      case 'restorePrint': {
        const key=chosen[slot].id||chosen[slot].photoKey||slot
        const base=+id?7:4
        for(const [i,n] of [[+id,100],[+id+1,0],[base,0],[base+1,100],[base+2,100]])viewer.align(key,i,n)
        show(true)
        el('.fitAdjust').open=true
        return
      }
      case 'restoreLength':
        delete alterations[slot]
        show(true)
        el('.fitTailor').open=true
        redraw()
        return
      case 'remove':
        delete alterations[slot]
        delete chosen[slot]
        delete cuts[slot]
        if (slot==='bottom' && chosen.top?.style==='dress') delete chosen.top
        sample=-1
        break
      case 'clearPhotos':
        if(localPanel&&chosen[slot]){
          ++photoRequest
          rear=false
          viewer.turn(0)
          delete chosen[slot].cut
          delete chosen[slot].backCut
        }
        break
      case 'print': print=!print; break
      case 'example': return
      case 'measure': {
        const input={}
        for(const field of panel.querySelectorAll('[data-measure]')){
          if(!field.reportValidity())return
          if(field.value)input[field.dataset.measure]=field.valueAsNumber
        }
        if(!Object.keys(input).length)return report('Укажите хотя бы одну мерку')
        const result=fitMeasures(values,input)
        values=result.values
        remember()
        report(result.limited.length?'Предел модели — '+result.limited.map(k=>measures[k][0].toLowerCase()).join(', '):'Мерки применены')
        break
      }
      case 'reset':
        if(page==='body'){cuts={};alterations={}}
        for (const k of page==='scene'?['light','pose','motion']:page==='face'?['skin','eyes','hair','cut','glasses','face','headModel']:['fit','fastening','quality',...Object.keys(fitRanges)])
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
    if (e.target.type==='range'||e.target.type==='number') return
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
