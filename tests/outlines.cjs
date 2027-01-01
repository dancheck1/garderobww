// Compare on identical garments. The alpha ground truth comes from a vector
// silhouette. No photograph, profile or remote model is required.
const {chromium}=require('playwright')
const path=require('node:path')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||chromium.executablePath()})
 try{
  for(const name of process.argv.slice(2).length?process.argv.slice(2):['app/src/main/assets']){
   const p=await b.newPage()
   await p.route('**/*',route=>{
     const file=path.basename(new URL(route.request().url()).pathname)
     if(file==='check')return route.fulfill({contentType:'text/html',body:'<!doctype html>'})
     return route.fulfill({path:path.resolve(name,file)})
   })
   await p.goto('https://garment.local/check')
   const rows=await p.evaluate(async()=>{
    const {readPhoto,fabricPalette}=await import('./photo.js')
    const results=[]
    for(const [fabric,background] of [['#f1f0ee','#d7d4d0'],['#22232a','#414047'],['#d43141','#f3eee6'],['#f5f2ea','#252831'],['#1b2435','#eceae8']]){
     const c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true})
     const W=c.width=640,H=c.height=720
     g.fillStyle=fabric
     g.fill(new Path2D('M240 68 Q320 149 400 68 L524 109 L601 258 L491 310 L470 271 L476 642 Q320 661 164 642 L170 271 L149 310 L39 258 L116 109 Z'))
     const target=g.getImageData(0,0,W,H).data
     g.fillStyle=background
     g.fillRect(257,195,126,60)
     g.globalCompositeOperation='destination-over'
     g.fillRect(0,0,W,H)
     const file=await new Promise(ok=>c.toBlob(ok,'image/png'))
     const result=await readPhoto(file)
     const pixels=result.mask?.getImageData(0,0,W,H).data
     let both=0,union=0
     for(let i=3;i<target.length;i+=4){
       const expected=target[i]>127,actual=pixels?.[i]>127
       if(expected&&actual)both++
       if(expected||actual)union++
     }
     results.push([fabric,fabricPalette(result.mask)[0],+(100*both/union).toFixed(2)])
    }
    return results
   })
   console.log(name,JSON.stringify(rows))
   if(name==='app/src/main/assets'){
     for(const [fabric,colour,iou] of rows){
       for(const i of [1,3,5]){
         const channel=hex=>parseInt(hex.slice(i,i+2),16)
         assert.ok(Math.abs(channel(colour)-channel(fabric))<=1,fabric+' detected '+colour)
       }
       assert.ok(iou>97,fabric+' detected '+iou+'%')
     }
   }
   await p.close()
  }
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
