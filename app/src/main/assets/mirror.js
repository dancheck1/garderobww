import { printWidth, printHeight, sleeveWidth, printLayout, paintSleeve, photoColours } from './transfer.js'
import { binary } from './resources.js'
import { loadImage } from './storage.js'
import { tintFabric } from './figure-mesh.js'
import { makeFigure } from './figure.js'
import { installAvatar } from './avatar.js'
import { wardrobeVertex, wardrobeFragment, fittingQuality } from './studio-light.js'

let studioRuntime, mirrorRenderer
async function getStudio(){
  const [code,cloth,avatar,groom]=await Promise.all(['ogl.js','cloth.bin','avatar.bin','groom.bin'].map(binary))
  installAvatar(avatar)
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
  try{return {O:await import(url),cloth:new Uint8Array(cloth),groom:new Uint8Array(groom)}}
  finally{URL.revokeObjectURL(url)}
}

// Share only the WebGL context across visits. A disposed mirror keeps neither
// wardrobe data nor photo textures. Motion is opt-in and pauses offscreen.
export function mirrorView(surface, report, onFacing) {
  let O,renderer,gl,camera,model,program,swatches,groom,artwork
  let animation=0,turning=false
  let lastShape='',lastCamera='',lastAngle
  let angle=-16,zoom=0,frame=0,dirty=true,sizeChanged=true,closed=false
  let person,clothes,active,request=0,drag,pending
  const label=surface.querySelector('.fitDegree output')
  const host=surface.querySelector('.fitCanvas')
  const adjust=Array(16).fill(0),tune=Array(24).fill(0)
  const dyeSet=Array(24*4).fill(0),baseLight=[1,1,1,1]
  const defaultPlacement=()=>[100,0,100,0,0,100,100,0,100,100]
  const placements=new Map()
  function updatePlacement(){
    places.forEach((slot,i)=>{
      const row=clothes[slot]
      const [r,g,b]=tintFabric(row?.color||'#ffffff',1)
      baseLight[i]=.299*r+.587*g+.114*b
      const shift=placements.get(row?.id||row?.photoKey||slot)||defaultPlacement()
      for(let j=0;j<4;j++)adjust[4*i+j]=shift[j]/100
      for(let j=0;j<6;j++){
        const side=j>=3?!row?.backCut:!(row?.cut&&row.view==='cut')
        const index=side?(j+3)%6:j
        tune[6*i+j]=shift[4+index]/100
      }
    })
  }
  const quality=fittingQuality({cores:navigator.hardwareConcurrency,memory:navigator.deviceMemory,ratio:devicePixelRatio})
  const unavailable=()=>{
    if(closed)return
    host.innerHTML='<p>Для вращения нужен WebGL 2. Откройте примерку в браузере с аппаратным ускорением.</p>'
    surface.classList.add('noMirror')
  }
  const queue=()=>{
    if(!closed&&program&&!frame&&!document.hidden)frame=requestAnimationFrame(draw)
  }
  const resize=new ResizeObserver(()=>{sizeChanged=true;lastCamera='';queue()})
  function draw(time){
    frame=0
    clearTimeout(animation)
    if(closed||!person||document.hidden||surface.classList.contains('noMirror'))return
    try {
      if(turning&&!dirty&&!sizeChanged&&quality.frame(time))dirty=sizeChanged=true
      turning=false
      const level=quality.get()
      if(dirty) {
        const g=makeFigure(person,clothes,active,level)
        const geometry=new O.Geometry(gl,{
          position:{size:3,data:g.position},normal:{size:3,data:g.normal},
          color:{size:4,data:g.color},weave:{size:4,data:g.weave},
          sleeveMap:{size:4,type:gl.SHORT,normalized:true,data:g.sleeveMap},index:{data:g.index}
        })
        model?.geometry.remove()
        model=new O.Mesh(gl,{geometry,program,frustumCulled:false})
        program.uniforms.detail.value=level+1
        surface.dataset.triangles=g.index.length/3
        surface.dataset.level=level
        const title=['Экономия','Баланс','Детально'][level]
        const badge=surface.querySelector('.fitQuality')
        badge.textContent=(person.quality?'':'Авто · ')+title
        badge.title='Настроить качество графики'
        dirty=false
      }
      if(sizeChanged) {
        const [w,h]=quality.size(host.clientWidth,host.clientHeight)
        if(gl.canvas.width!==w||gl.canvas.height!==h) {
          renderer.setSize(w,h)
          gl.canvas.style.cssText='width:100%;height:100%'
        }
        sizeChanged=false
      }
      // Breathing only changes one uniform. Rebuild the camera and touch
      // layout when the viewport, framing or height actually changes.
      const cameraKey=[gl.canvas.width,gl.canvas.height,person.height,zoom].join('/')
      const moved=lastCamera!==cameraKey
      if(moved){
        lastCamera=cameraKey
        const aspect=gl.canvas.width/gl.canvas.height
        const {height}=person
        const span=Math.max([height+15,113,48,92][zoom],[109,96,44,74][zoom]/aspect)
        const center=[height/2+1,height-47,height-18,height*.252][zoom]
        const half=span/2
        camera.orthographic({top:half,bottom:-half,left:-half*aspect,right:half*aspect,near:.1,far:900})
        camera.position.set(0,center+(zoom===2?3:18),430)
        camera.lookAt([0,center,0])
        const h=host.clientHeight
        const shade=surface.querySelector('.fitShadow')
        shade.style.top=(host.offsetTop+h*(.5+center/span))+'px'
        shade.style.width=(h*81/span)+'px'
      }
      model.rotation.y=angle*Math.PI/180
      if(angle!==lastAngle){
        lastAngle=angle
        label.value=Math.round((angle%360+360)%360)%360+'°'
        const facing=Math.cos(model.rotation.y)
        if(Math.abs(facing)>.02)onFacing?.(facing<0)
        const sx=.74+.26*Math.abs(facing)
        surface.querySelector('.fitShadow').style.transform='translate(-50%,-50%) scaleX('+sx+')'
      }
      program.uniforms.breath.value=person.motion?Math.sin(time*.00147):0
      program.uniforms.bodyHeight.value=person.height
      program.uniforms.lighting.value=person.light
      renderer.render({scene:model,camera,sort:false,frustumCull:false})
      if(!gl.canvas.isConnected)host.replaceChildren(gl.canvas)
      if(!surface.dataset.engine)surface.dataset.engine='ogl'
      if(person.motion)animation=setTimeout(queue,level?42:66)
    }catch(error){console.warn('Примерка',error);unavailable()}
  }
  function lost(e){
    e.preventDefault()
    mirrorRenderer=null
    unavailable()
  }
  function cleanup(){
    if(!gl)return
    gl.canvas.removeEventListener('webglcontextlost',lost)
    gl.canvas.remove()
    model?.geometry.remove()
    if(program){
      for(const location of program.uniformLocations.values())renderer.state.uniformLocations.delete(location)
      program.remove()
    }
    if(swatches)gl.deleteTexture(swatches.texture)
    if(groom)gl.deleteTexture(groom.texture)
    if(artwork)gl.deleteTexture(artwork.texture)
    program=undefined;model=undefined
  }
  async function init(){
    try{
      const data=await(studioRuntime??=getStudio().catch(e=>{studioRuntime=null;throw e}))
      if(closed)return
      O=data.O
      if(!mirrorRenderer||mirrorRenderer.gl.isContextLost()){
        const canvas=document.createElement('canvas')
        if(!canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'low-power'}))
          return unavailable()
        mirrorRenderer=new O.Renderer({canvas,alpha:true,antialias:true,premultipliedAlpha:true,webgl:2})
      }
      renderer=mirrorRenderer
      gl=renderer.gl
      gl.canvas.addEventListener('webglcontextlost',lost)
      gl.clearColor(0,0,0,0)
      camera=new O.Camera(gl)
      swatches=new O.Texture(gl,{target:gl.TEXTURE_2D_ARRAY,internalFormat:gl.RGBA8,width:320,height:320,length:4,
        image:data.cloth,flipY:false,wrapS:gl.REPEAT,wrapT:gl.REPEAT,generateMipmaps:true,minFilter:gl.LINEAR_MIPMAP_LINEAR})
      groom=new O.Texture(gl,{target:gl.TEXTURE_2D_ARRAY,internalFormat:gl.RG8,format:gl.RG,width:256,height:256,length:6,
        image:data.groom,flipY:false,generateMipmaps:true,minFilter:gl.LINEAR_MIPMAP_LINEAR})
      artwork=new O.Texture(gl,{generateMipmaps:false,minFilter:gl.LINEAR})
      program=new O.Program(gl,{vertex:wardrobeVertex,fragment:wardrobeFragment,cullFace:null,
        uniforms:{breath:{value:0},bodyHeight:{value:180},lighting:{value:0},
          swatches:{value:swatches},groom:{value:groom},artwork:{value:artwork},photoFit:{value:adjust},photoTune:{value:tune},photoDye:{value:dyeSet},baseLight:{value:baseLight},detail:{value:1}}})
      if(!gl.getProgramParameter(program.program,gl.LINK_STATUS))throw Error('WebGL shader')
      resize.observe(host)
      if(pending)update(...pending)
    }catch(e){console.warn('Примерка',e);cleanup();unavailable()}
  }
  // Each row has a front and an independent rear tile. The atlas is replaced
  // atomically so a late decode cannot paste the previous garment into this look.
  const places=['top','mid','outer','bottom']
  function sources(items,print){
    const panels={}
    for(const slot of places){
      const row=items[slot]
      if(!print || !row || slot==='bottom' && items.top.style==='dress')continue
      const cut=row.view==='cut'&&row.cut
      if(cut||row.backCut||row.stripe)panels[slot]={id:row.id,cut,backCut:row.backCut,stripe:row.stripe}
    }
    return panels
  }
  function unchanged(a,b){
    return a&&places.every(k=>['id','cut','backCut','stripe'].every(field=>a[k]?.[field]===b[k]?.[field]))
  }
  async function printPanel(panels,ticket){
    const canvas=document.createElement('canvas'),W=printWidth,H=printHeight,S=sleeveWidth
    const stride=W+2*S
    canvas.width=stride*2
    canvas.height=H*4
    const ctx=canvas.getContext('2d')
    const valid=()=>ticket===request&&!closed
    const tile=document.createElement('canvas')
    tile.width=W;tile.height=H
    const brush=tile.getContext('2d',{willReadFrequently:true})
    const pigments=new Float32Array(dyeSet.length)
    function transferPhoto(im,slot,side,i){
      brush.clearRect(0,0,W,H)
      brush.drawImage(im,0,0,W,H)
      const raster=brush.getImageData(0,0,W,H)
      const layout=printLayout(raster.data,slot)
      const {body,sleeves,masked}=layout
      const colours=photoColours(raster.data,layout)
      pigments.set(colours,12*(2*i+side))
      if(!panels[slot][side?'cut':'backCut']){
        // Continue just the base colours around the seam. Never mirror a logo.
        const other=12*(2*i+1-side)
        pigments.set(colours.slice(0,4),other)
        pigments.set(colours.slice(8),other+4)
        pigments.set(colours.slice(4,8),other+8)
      }
      const origin=side*stride
      paintSleeve(ctx,raster.data,sleeves[0],origin,i*H)
      paintSleeve(ctx,raster.data,sleeves[1],origin+W+S,i*H)
      if(masked){
        const cut=document.createElement('canvas')
        cut.width=W;cut.height=H
        cut.getContext('2d').putImageData(raster,0,0)
        im=cut
      }
      const [x,y,w,h]=body
      brush.clearRect(0,0,W,H)
      brush.drawImage(im,x*im.width/W,y*im.height/H,w*im.width/W,h*im.height/H,0,0,W,H)
    }
    for(const [i,slot] of places.entries()){
      const row=panels[slot]
      if(!row)continue
      for(const [side,key] of ['cut','backCut'].entries()){
        if(!row[key]&&!(!side&&row.stripe))continue
        try{
          if(row[key]){
            const im=new Image()
            im.src=row[key]===true?await loadImage(row.id+key):row[key]
            if(!valid())return
            await im.decode()
            if(!valid())return
            transferPhoto(im,slot,side,i)
          }else{
            brush.clearRect(0,0,W,H)
            brush.fillStyle='#ffffff88'
            for(let y=25;y<H;y+=43)brush.fillRect(0,y,W,13)
          }
          brush.save()
          brush.globalCompositeOperation='destination-in'
          for(const [dx,dy,pad] of [[W,0,.127],[0,H,.074]]){
            const gradient=brush.createLinearGradient(0,0,dx,dy)
            for(const t of [0,pad,1-pad,1])gradient.addColorStop(t,t===0||t===1?'transparent':'black')
            brush.fillStyle=gradient
            brush.fillRect(0,0,W,H)
          }
          brush.restore()
          ctx.drawImage(tile,side*stride+S,i*H)
        }catch(e){
          if(!valid())return
          report(side?'Не удалось прочитать фото спинки.':'Не удалось прочитать принт спереди.')
        }
      }
    }
    if(!valid())return
    artwork.width=canvas.width;artwork.height=canvas.height
    pigments.forEach((value,i)=>{dyeSet[i]=value})
    artwork.image=canvas
    artwork.needsUpdate=true
    queue()
  }
  function update(settings,items,print){
    pending=[settings,items,print]
    if(person?.quality!==settings.quality){
      quality.set(settings.quality)
      sizeChanged=true
    }
    surface.dataset.light=settings.light
    person=settings;clothes=items
    updatePlacement()
    if(!program)return
    const source=sources(items,print)
    // Keep only small scalar inputs. Never serialise a photo. Swapping the
    // image on an active panel changes the atlas but not the garment mesh.
    const {motion,light,...shape}=settings
    const key=JSON.stringify([shape,...Object.entries(items).map(([slot,row])=>[
      slot,row.style,row.color,row.material,row.silhouette,row.fitPreview,
      row.hemPreview,row.sleevePreview,!!source[slot]
    ])])
    if(key!==lastShape){lastShape=key;dirty=true}
    if(!unchanged(active,source)){
      active=source
      const ticket=++request
      dyeSet.fill(0)
      artwork.image=new Uint8Array(4)
      artwork.width=artwork.height=1
      artwork.needsUpdate=true
      if(Object.keys(source).length)printPanel(source,ticket).catch(()=>{
        if(ticket===request&&!closed)report('Не удалось прочитать принт. Показываем основной цвет.')
      })
    }
    queue()
  }
  host.onpointerdown=(e) => {
    if (e.button!==0 || !e.isPrimary) return
    host.setPointerCapture(e.pointerId)
    drag={x:e.clientX,angle}
  }
  host.onpointermove=(e) => {
    if (!drag || !host.hasPointerCapture(e.pointerId)) return
    turning=true
    angle=drag.angle+(e.clientX-drag.x)*320/host.clientWidth
    queue()
  }
  host.onlostpointercapture=()=>{ drag=null }
  function visibility(){
    clearTimeout(animation)
    quality.pause()
    if(!document.hidden)queue()
  }
  document.addEventListener('visibilitychange',visibility)
  init()
  return {
    update,
    placement(id){return placements.get(id)||defaultPlacement()},
    align(id,index,value){
      const params=this.placement(id)
      params[index]=value
      placements.set(id,params)
      updatePlacement()
      queue()
    },
    turn(degrees) { turning=true; angle=degrees===0 ? 0 : angle+degrees; queue() },
    focus(level) { zoom=level; surface.dataset.zoom=level; queue() },
    dispose() {
      closed=true
      request++
      cancelAnimationFrame(frame)
      resize.disconnect()
      clearTimeout(animation)
      document.removeEventListener('visibilitychange',visibility)
      cleanup()
    },
  }
}
