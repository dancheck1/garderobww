import { binary } from './resources.js'
import { loadImage } from './storage.js'
import { makeFigure } from './figure.js'
import { wardrobeVertex, wardrobeFragment, fittingQuality } from './studio-light.js'

let studioRuntime, mirrorRenderer
async function getStudio(){
  const [code,cloth]=await Promise.all([binary('ogl.js'),binary('cloth.bin')])
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
  try{return {O:await import(url),cloth:new Uint8Array(cloth)}}
  finally{URL.revokeObjectURL(url)}
}

// Share only the WebGL context across visits. A disposed mirror keeps neither
// wardrobe data nor photo textures. All draws are requested by an interaction.
export function mirrorView(surface, report) {
  let O,renderer,gl,camera,model,program,swatches,artwork
  let angle=-16,zoom=0,frame=0,dirty=true,sizeChanged=true,closed=false
  let person,clothes,active,request=0,drag,pending
  const label=surface.querySelector('.fitDegree output')
  const host=surface.querySelector('.fitCanvas')
  const quality=fittingQuality({cores:navigator.hardwareConcurrency,memory:navigator.deviceMemory,ratio:devicePixelRatio})
  const unavailable=()=>{
    if(closed)return
    host.innerHTML='<p>Для вращения нужен WebGL 2. Откройте примерку в браузере с аппаратным ускорением.</p>'
    surface.classList.add('noMirror')
  }
  const queue=()=>{
    if(!closed&&program&&!frame&&!document.hidden)frame=requestAnimationFrame(draw)
  }
  const resize=new ResizeObserver(()=>{sizeChanged=true;queue()})
  function draw(time){
    frame=0
    if(closed||!person||document.hidden||surface.classList.contains('noMirror'))return
    try {
      if(!dirty&&!sizeChanged && quality.frame(time))dirty=sizeChanged=true
      const level=quality.get()
      if(dirty) {
        const g=makeFigure(person,clothes,!!active,level)
        const geometry=new O.Geometry(gl,{
          position:{size:3,data:g.position},normal:{size:3,data:g.normal},
          color:{size:4,data:g.color},weave:{size:4,data:g.weave},index:{data:g.index}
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
      const aspect=gl.canvas.width/gl.canvas.height
      const {height}=person
      const span=Math.max([height+15,113,48,92][zoom],[109,96,44,74][zoom]/aspect)
      const center=[height/2+1,height-47,height-18,height*.252][zoom]
      const half=span/2
      camera.orthographic({top:half,bottom:-half,left:-half*aspect,right:half*aspect,near:.1,far:900})
      camera.position.set(0,center+(zoom===2?3:18),430)
      camera.lookAt([0,center,0])
      model.rotation.y=angle*Math.PI/180
      label.value=Math.round((angle%360+360)%360)%360+'°'
      const base=host.offsetTop+host.clientHeight*(.5+center/span)
      const shade=surface.querySelector('.fitShadow')
      shade.style.top=base+'px'
      shade.style.width=(host.clientHeight*81/span)+'px'
      shade.style.transform='translate(-50%,-50%) scaleX('+(.74+.26*Math.abs(Math.cos(model.rotation.y)))+')'
      renderer.render({scene:model,camera,sort:false,frustumCull:false})
      if(!gl.canvas.isConnected)host.replaceChildren(gl.canvas)
      surface.dataset.engine='ogl'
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
    program?.remove()
    if(swatches)gl.deleteTexture(swatches.texture)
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
      artwork=new O.Texture(gl,{generateMipmaps:false,minFilter:gl.LINEAR})
      program=new O.Program(gl,{vertex:wardrobeVertex,fragment:wardrobeFragment,cullFace:null,
        uniforms:{swatches:{value:swatches},artwork:{value:artwork},detail:{value:1}}})
      if(!gl.getProgramParameter(program.program,gl.LINK_STATUS))throw Error('WebGL shader')
      resize.observe(host)
      if(pending)update(...pending)
    }catch(e){console.warn('Примерка',e);cleanup();unavailable()}
  }
  // Cylindrical front panel, feathered into the selected colour. Never use an
  // uncropped camera image, which can include a person or the surrounding room.
  async function printPanel(row, ticket) {
    const canvas=document.createElement('canvas')
    canvas.width=512
    canvas.height=256
    const ctx=canvas.getContext('2d')
    if (row.view==='cut' && row.cut) {
      const image=new Image()
      image.src=row.cut===true?await loadImage(row.id+'cut'):row.cut
      await image.decode()
      if (ticket!==request || closed) return
      const w=image.width, h=image.height
      const portion=Math.min(.69,h/w*.58)
      ctx.drawImage(image,w*(1-portion)/2,h*.06,w*portion,h*.9,173,10,166,238)
      ctx.globalCompositeOperation='destination-in'
      for (const coordinates of [[173,0,339,0],[0,10,0,248]]) {
        const mask=ctx.createLinearGradient(...coordinates)
        for (const t of [0,.14,.86,1]) mask.addColorStop(t,t===0||t===1?'transparent':'black')
        ctx.fillStyle=mask
        ctx.fillRect(0,0,512,256)
      }
    } else {
      ctx.fillStyle='#ffffff88'
      for (let y=21;y<246;y+=27) ctx.fillRect(0,y,512,8)
    }
    if (ticket!==request || closed) return
    artwork.width=512;artwork.height=256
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
    person=settings;clothes=items;dirty=true
    if(!program)return
    const source=print?clothes.top:null
    if(source!==active){
      active=source
      const ticket=++request
      artwork.image=new Uint8Array(4)
      artwork.width=artwork.height=1
      artwork.needsUpdate=true
      if(source)printPanel(source,ticket).catch(()=>{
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
    angle=drag.angle+(e.clientX-drag.x)*320/host.clientWidth
    queue()
  }
  host.onlostpointercapture=()=>{ drag=null }
  document.addEventListener('visibilitychange',queue)
  init()
  return {
    update,
    turn(degrees) { angle=degrees===0 ? 0 : angle+degrees; queue() },
    focus(level) { zoom=level; surface.dataset.zoom=level; queue() },
    dispose() {
      closed=true
      request++
      cancelAnimationFrame(frame)
      resize.disconnect()
      document.removeEventListener('visibilitychange',queue)
      cleanup()
    },
  }
}
