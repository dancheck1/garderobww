// Entry point for the small standalone try-on file. No database or inference sessions.
const demoHome=document.querySelector('main')
demoHome.innerHTML=`
  <h1>3D-примерка</h1>
  <p>Поворачивайте модель и меняйте причёску, пропорции и одежду.</p>
  <button class="primary full" id="sampleLooks">Примерить готовые образы</button>
  <h3>Вещи из «Шкафа»</h3>
  <p>Выберите сохранённую копию JSON. Вещи откроются только для просмотра в этой вкладке.</p>
  <label class="secondary full">${icon('upload')} Открыть копию
    <input type="file" id="openWardrobe" hidden accept="application/json,.json">
  </label>
  <div id="importedLooks"></div>
  <p id="fileStatus" role="status"></p>`
// This standalone build does not ship the matting network. Use only a photo
// explicitly selected for this preview and keep the result in memory.
async function localPanel(file){
  if(!file.type.startsWith('image/')||file.size>32*1024*1024)throw Error('Фото до 32 МБ')
  const im=await createImageBitmap(file)
  try {
    const canvas=document.createElement('canvas'),k=Math.min(1,1024/Math.max(im.width,im.height))
    canvas.width=Math.max(1,Math.round(im.width*k))
    canvas.height=Math.max(1,Math.round(im.height*k))
    canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height)
    return canvas.toDataURL('image/webp',.94)
  }finally{im.close()}
}
const openSample=()=>openFitting([],[],drawing,localPanel)
document.getElementById('sampleLooks').onclick=openSample
document.getElementById('openWardrobe').onchange=async(e)=>{
  const file=e.target.files?.[0]
  if (!file) return
  e.target.value=''
  const list=document.getElementById('importedLooks')
  const status=document.getElementById('fileStatus')
  try {
    const data=upgrade(JSON.parse(await file.text()))
    const rows=data.items.filter(fitSlot)
    if (!rows.length) {
      status.textContent='В этой копии пока нет вещей для примерки.'
      return
    }
    const display=(parts)=>openFitting(rows,parts,(row)=>row.view!=='shape' && row[row.view] ?
      picture(row,row.view,'garment '+row.view) : drawing(row))
    const byId=new Map(rows.map((i)=>[i.id,i]))
    list.replaceChildren()
    const append=(label,items)=>{
      const b=document.createElement('button')
      b.className='fitLink'
      b.textContent=label
      b.onclick=()=>display(items)
      list.append(b)
    }
    append('Открыть шкаф · '+rows.length,[])
    for (const outfit of data.looks) {
      const picked=outfit.parts.map((p)=>byId.get(p.id)).filter(Boolean)
      if (picked.length) append(outfit.name,picked)
    }
    status.textContent=''
    display([])
  } catch {
    status.textContent='Не удалось открыть копию. Выберите JSON из раздела «Итоги → Настройки».'
  }
}
openSample()
