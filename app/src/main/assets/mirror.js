import { loadThree } from './sky.js'
import { loadImage } from './storage.js'
import { makeFigure } from './figure.js'

// Reuse one small context across visits. No motion loop, lights or extra shadow passes at rest.
let mirrorRenderer
export function mirrorView(surface, report) {
  let T, renderer, scene, camera, garment, paint, geometry, model, base
  let angle=-16, zoom=0, frame=0, dirty=true, sizeChanged=true, closed=false
  let person, clothes, active, texture, request=0
  const label=surface.querySelector('output')
  const host=surface.querySelector('.fitCanvas')
  const unavailable=() => {
    if (closed) return
    host.innerHTML='<p>Для вращения нужен WebGL 2. Откройте примерку в браузере с аппаратным ускорением.</p>'
    surface.classList.add('noMirror')
  }
  function queue() {
    if (!closed && renderer && !frame) frame=requestAnimationFrame(draw)
  }
  const resize=new ResizeObserver(() => { sizeChanged=true; queue() })
  function draw() {
    frame=0
    if (closed || !person || document.hidden) return
    try {
      if (dirty) {
        const next=makeFigure(T,person,clothes,!!texture)
        if (garment) scene.remove(garment)
        geometry?.dispose()
        geometry=next
        garment=new T.Mesh(geometry,texture ? [base,paint] : base)
        scene.add(garment)
        dirty=false
      }
      if (sizeChanged) {
        const w=Math.max(host.clientWidth,1),h=Math.max(host.clientHeight,1)
        const ratio=Math.min(devicePixelRatio,1.8,Math.sqrt(640000/(w*h)))
        renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false)
        sizeChanged=false
      }
      const aspect=renderer.domElement.width/renderer.domElement.height
      const {height}=person
      const span=Math.max([height+18,113,63][zoom],[109,96,60][zoom]/aspect)
      const center=[height/2+1,height-48,height-25][zoom]
      camera.top=span/2
      camera.bottom=-span/2
      camera.left=-span*aspect/2
      camera.right=span*aspect/2
      camera.position.set(0,center+22,430)
      camera.lookAt(0,center,0)
      camera.updateProjectionMatrix()
      garment.rotation.y=angle*Math.PI/180
      label.value=Math.round((angle%360+360)%360)%360+'°'
      renderer.render(scene,camera)
    } catch (e) {
      console.warn('3D:',e.message)
      unavailable()
    }
  }

  function lost(e) {
    e.preventDefault()
    mirrorRenderer=null
    renderer=null
    unavailable()
  }

  async function init() {
    try {
      T=await loadThree()
      if (closed) return
      if (!mirrorRenderer || mirrorRenderer.getContext().isContextLost()) {
        const canvas=document.createElement('canvas')
        const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
        if (!context) return unavailable()
        mirrorRenderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true})
      }
      renderer=mirrorRenderer
      renderer.domElement.addEventListener('webglcontextlost',lost)
      host.replaceChildren(renderer.domElement)
      scene=new T.Scene()
      camera=new T.OrthographicCamera(-1,1,1,-1,.1,900)
      scene.add(new T.HemisphereLight(0xfffaf4,0xe2d9f5,1.83))
      for (const [x,y,z,colour,intensity] of [
        [-4,6,5,0xfff0de,1.94],[4,2,4,0xe3edff,.69],[3,4,-4,0xfff4e3,2.1],
      ]) {
        const light=new T.DirectionalLight(colour,intensity)
        light.position.set(x,y,z)
        scene.add(light)
      }
      base=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
      paint=base.clone()
      resize.observe(host)
      if (model) update(...model)
      queue()
    } catch (e) { unavailable() }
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
    ctx.globalCompositeOperation='destination-over'
    ctx.fillStyle=row.color
    ctx.fillRect(0,0,512,256)
    if (ticket!==request || closed) return
    texture=new T.CanvasTexture(canvas)
    texture.colorSpace=T.SRGBColorSpace
    paint.map=texture
    paint.needsUpdate=true
    dirty=true
    queue()
  }
  function update(settings,items,print) {
    model=[settings,items,print]
    person=settings
    clothes=items
    dirty=true
    if (!renderer) return
    const source=print ? clothes.top : null
    if (source!==active) {
      active=source
      const ticket=++request
      texture?.dispose()
      texture=null
      paint.map=null
      if (source) printPanel(source,ticket).catch(() => {
        if (ticket===request && !closed) report('Не удалось прочитать принт. Показываем основной цвет.')
      })
    }
    queue()
  }
  let drag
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
      renderer?.domElement.removeEventListener('webglcontextlost',lost)
      renderer?.domElement.remove()
      geometry?.dispose()
      texture?.dispose()
      base?.dispose()
      paint?.dispose()
      scene?.clear()
      renderer?.renderLists.dispose()
    },
  }
}
