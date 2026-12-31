// Optional asset build. See docs/fitting.md for source files and versions.
const fs=require('node:fs')
const path=require('node:path')
const { chromium }=require('playwright')
const dir=path.resolve(process.argv[2])
const target=path.resolve('app/src/main/assets')
const src=(file)=>fs.readFileSync(path.join(dir,file))
const put=(file,data)=>fs.writeFileSync(path.join(target,file),data)

async function pack() {
  const names=['cotton_jersey','denim_fabric_06','knitted_fleece','fabric_leather_02']
  // One RGBA8 texture array. RG = tangent normal XY, B = relative reflectance,
  // A = roughness. Strip the swatch's original dye to keep wardrobe colours.
  const browser=await chromium.launch({executablePath:process.env.CHROME})
  const layers=[]
  try {
    const page=await browser.newPage()
    for (const name of names) {
      const maps=['nor_gl','Diffuse','Rough'].map(k=>src(name+'-'+k+'.jpg').toString('base64'))
      const bytes=await page.evaluate(async list=>{
        const size=320, canvas=document.createElement('canvas')
        canvas.width=canvas.height=size
        const ctx=canvas.getContext('2d',{willReadFrequently:true})
        const maps=[]
        for (const jpg of list) {
          const image=new Image()
          image.src='data:image/jpeg;base64,'+jpg
          await image.decode()
          ctx.imageSmoothingQuality='high'
          ctx.drawImage(image,0,0,size,size)
          maps.push(ctx.getImageData(0,0,size,size).data)
        }
        const [normal,diffuse,rough]=maps
        const mean=a=>a.reduce((s,v,i)=>s+(i%4===3?0:v),0)/(size*size*3)
        const lum=mean(diffuse)
        const out=new Uint8ClampedArray(normal.length)
        for(let i=0;i<out.length;i+=4) {
          out[i]=normal[i]
          out[i+1]=normal[i+1]
          out[i+2]=128*(diffuse[i]+diffuse[i+1]+diffuse[i+2])/(3*lum)
          out[i+3]=rough[i]
        }
        let str=''
        for(let i=0;i<out.length;i+=16384) str+=String.fromCharCode(...out.subarray(i,i+16384))
        return btoa(str)
      },maps)
      layers.push(Buffer.from(bytes,'base64'))
    }
  } finally { await browser.close() }
  put('cloth.bin',Buffer.concat(layers))
  const points=[],indices=[]
  for(const line of src('face.obj').toString().split(/\r?\n/)){
    const [type,...args]=line.split(/\s+/)
    if(type==='v') points.push(args.map(x=>+Number(x).toFixed(4)))
    if(type==='f') indices.push(...args.map(x=>Number(x.split('/')[0])-1))
  }
  if(points.length!==468 || indices.length!==898*3) throw Error('Unexpected face mesh')
  put('face-data.js','// Adapted from MediaPipe canonical_face_model.obj. Reduced precision, position indices only. Apache 2.0, Face-LICENSE.txt.\n'+
    'export const facePoints = [\n'+points.map(v=>JSON.stringify(v)).join(',\n')+'\n]\n'+
    'export const faceTriangles = [\n'+indices.join(',').replace(/((?:\d+,){30})/g,'$1\n')+'\n]\n')
  put('Face-LICENSE.txt','MediaPipe canonical face mesh. Copyright The MediaPipe Authors.\n'+
    'https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj\n'+
    'Adapted for this application. See face-data.js and portrait.js.\n\n'+src('Face-LICENSE.txt'))
  const notice=src('ogl/package/README.md').toString()
  put('OGL-LICENSE.txt','OGL 1.0.11 by Nathan Gordon and contributors. https://github.com/oframe/ogl\n'+
    'Tree-shaken module built with esbuild 0.28.2.\n\n'+notice.slice(notice.indexOf('This is free and unencumbered')))
  put('Cloth-LICENSE.txt','Measured surface maps from Poly Haven, CC0. https://polyhaven.com/license\n'+
    'Converted from 1K JPG OpenGL normal, diffuse and roughness into a four-layer RGBA8 material array.\n'+
    names.map(n=>'https://polyhaven.com/a/'+n).join('\n')+'\n')
}
pack().catch(e=>{console.error(e);process.exitCode=1})
