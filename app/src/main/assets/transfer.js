// The photo stays in memory. Sample the outline once when a source changes.
// The shader can then move the print without re-reading any image pixels.
export const printWidth=352, printHeight=416, sleeveWidth=80
const W=printWidth,H=printHeight

// For flat-lay photos without alpha, remove only background connected to
// a consistent border. Leave a busy background or a full-frame print alone.
export function removeBorder(data,W=printWidth,H=printHeight,strict=false){
  if(W<24||H<24)return false
  const edge=[]
  for(let i=0;i<32;i++){
    const x=Math.floor(i*W/32),y=Math.floor(i*H/32)
    edge.push(x,(H-1)*W+x,y*W,y*W+W-1)
  }
  if(edge.some(i=>data[i*4+3]<230))return false
  const rgb=[0,1,2].map(c=>edge.map(i=>data[i*4+c]).sort((a,b)=>a-b)[64])
  const distance=i=>Math.max(Math.abs(data[4*i]-rgb[0]),Math.abs(data[4*i+1]-rgb[1]),Math.abs(data[4*i+2]-rgb[2]))
  const sorted=edge.map(distance).sort((a,b)=>a-b)
  if(sorted[109]>=18||strict&&sorted[122]>5)return false
  const tolerance=Math.min(24,Math.max(9,sorted[109]*2+6))
  const queue=new Int32Array(W*H),visited=new Uint8Array(W*H)
  let count=0
  function visit(i){
    if(visited[i])return
    visited[i]=1
    if(distance(i)<tolerance)queue[count++]=i
  }
  for(const i of edge)visit(i)
  for(let j=0;j<count;j++){
    const i=queue[j]
    if(i>=W)visit(i-W)
    if(i<W*(H-1))visit(i+W)
    if(i%W)visit(i-1)
    if(i%W<W-1)visit(i+1)
  }
  if(count<W*H*.08||count>W*H*.92)return false
  if(strict){
    // Avoid treating an edge-to-edge picture or a textured scene as a
    // studio backdrop. Fall back to the segmentation network instead.
    if(count<W*H*.18||edge.some(i=>distance(i)>tolerance))return false
    let interior=0,ambiguous=0
    for(let y=2;y<H-2;y+=5)for(let x=2;x<W-2;x+=5){
      const d=distance(y*W+x)
      if(d<tolerance)continue
      interior++
      if(d<tolerance+8)ambiguous++
    }
    if(interior<W*H*.003||ambiguous>interior*.12)return false
  }
  for(let j=0;j<count;j++)data[4*queue[j]+3]=0
  return true
}

export function printLayout(data,slot){
  if(data.length!==4*W*H)throw Error('Photo dimensions')
  const masked=removeBorder(data)
  const on=(x,y)=>data[4*(y*W+x)+3]>85
  let x0=W,y0=H,x1=0,y1=0
  const left=new Int16Array(H).fill(W),right=new Int16Array(H).fill(-1)
  for(let y=0;y<H;y++){
    for(let x=0;x<W;x++)if(on(x,y)){
      left[y]=Math.min(left[y],x)
      right[y]=x
    }
    if(right[y]-left[y]<4)continue
    x0=Math.min(x0,left[y]);x1=Math.max(x1,right[y])
    y0=Math.min(y0,y);y1=y
  }
  if(x1-x0<8||y1-y0<8)throw Error('Empty print')
  const originalWidth=x1-x0,h=y1-y0
  const opaque=x0<4&&x1>=W-4&&y0<4&&y1>=H-4&&edgeFilled()
  function edgeFilled(){
    return [[0,0],[0,H-1],[W-1,H-1],[W-1,0]].every(([x,y])=>on(x,y))
  }
  const sleeves=[null,null]
  if(slot!=='bottom'&&!opaque){
    // Use the central contiguous run, excluding detached sleeves and shoulders.
    const lo=[],hi=[],middle=Math.round((x0+x1)/2)
    for(let j=0;j<21;j++){
      const y=Math.round(y0+h*(.43+.021*j))
      if(!on(middle,y))continue
      let a=middle,b=middle
      while(a>0&&on(a-1,y))a--
      while(b<W-1&&on(b+1,y))b++
      if(b-a>originalWidth*.31){lo.push(a);hi.push(b)}
    }
    if(lo.length>=9){
      const median=arr=>arr.sort((a,b)=>a-b)[arr.length>>1]
      x0=median(lo);x1=median(hi)
      for(const s of [-1,1]){
        const edge=s<0?x0:x1
        const reach=y=>s*((s<0?left[y]:right[y])-edge)
        const rows=[]
        for(let y=y0;y<=y1;y++)if(reach(y)>Math.max(7,(x1-x0)*.05))rows.push(y)
        const span=rows.reduce((m,y)=>Math.max(m,reach(y)),0)
        if(span<12||rows.length<h*.09||rows[0]>y0+h*.29)continue
        // A hanging sleeve has a visible inner edge. For a spread one,
        // walk horizontally from shoulder to cuff and sample perpendicular
        // to that direction. Both strips run from armpit to outside seam.
        const lines=[]
        if(rows.at(-1)-rows[0]>h*.47){
          for(const y of rows){
            const outer=s<0?left[y]:right[y]
            let a=outer
            while(s*(a-edge)>1&&on(a-s,y))a-=s
            if(Math.abs(a-outer)>=5)lines.push([a,y,outer,y])
          }
        }else{
          for(let t=2;t<=span;t++){
            const x=edge+s*t
            let a=y0,b=y0
            while(a<y1&&!on(x,a))a++
            b=a
            while(b<y1&&on(x,b+1))b++
            if(b-a>=5&&a<y0+h*.42)lines.push([x,b,x,a])
          }
        }
        if(lines.length>=9)sleeves[s<0?0:1]=lines
      }
    }
  }
  const w=x1-x0
  const padX=w*(opaque&&slot!=='bottom'?.205:.033),padY=h*(opaque?.069:.026)
  return {masked,opaque,sleeves,body:[x0+padX,y0+padY,w-2*padX,h-2*padY]}
}

// Estimate a base dye from the most frequent colour near the sides of
// each piece. Do not recolour a whole garment from a rectangular logo.
export function photoColours(rgba,{opaque,sleeves,body}){
  const result=new Float32Array(12)
  if(opaque)return result
  const [x,y,w,h]=body
  for(let part=0;part<3;part++){
    const bins=new Map()
    let total=0,best
    function add(a,b){
      const k=4*(Math.round(a)+W*Math.round(b))
      if(rgba[k+3]<176)return
      const r=rgba[k],g=rgba[k+1],b1=rgba[k+2]
      const key=(r>>5)*64+(g>>5)*8+(b1>>5)
      let bucket=bins.get(key)
      if(!bucket){bucket=[0,0,0,0];bins.set(key,bucket)}
      bucket[0]+=r;bucket[1]+=g;bucket[2]+=b1;bucket[3]++
      if(!best||bucket[3]>best[3])best=bucket
      total++
    }
    if(!part){
      for(let j=2;j<40;j++)for(let i=1;i<=5;i++){
        add(x+w*i/32,y+h*j/41)
        add(x+w*(1-i/32),y+h*j/41)
      }
    }else{
      for(const [a,b,c,d] of sleeves[part-1]||[])
        for(let i=1;i<=6;i++)add(a+(c-a)*i/7,b+(d-b)*i/7)
    }
    if(total<24||best[3]<total*.18)continue
    for(let i=0;i<3;i++)result[part*4+i]=best[i]/(255*best[3])
    result[part*4+3]=Math.min(1,2.4*best[3]/total)
  }
  return result
}

// Each strip is warped independently, so a badge on one sleeve remains
// on that side. The two-pixel guard keeps adjacent atlas tiles isolated.
export function paintSleeve(ctx,rgba,lines,x,y){
  if(!lines)return
  const w=sleeveWidth
  const tile=ctx.createImageData(w,H),dst=tile.data
  for(let j=2;j<H-2;j++){
    const [a,b,c,d]=lines[Math.round(j/(H-1)*(lines.length-1))]
    for(let i=2;i<w-2;i++){
      const u=i/(w-1),k=4*(W*Math.round(b+(d-b)*u)+Math.round(a+(c-a)*u))
      const q=4*(j*w+i)
      dst[q]=rgba[k];dst[q+1]=rgba[k+1];dst[q+2]=rgba[k+2]
      dst[q+3]=rgba[k+3]*Math.min(1,(i-1)/7,(w-2-i)/4,(j-1)/29,(H-2-j)/14)
    }
  }
  ctx.putImageData(tile,x,y)
}

// An original two-sided demo. Use the same input path as the wardrobe so
// the user can try moving the logo before photographing their own clothes.
export function exampleJersey(back){
  const c=document.createElement('canvas'),g=c.getContext('2d')
  c.width=800;c.height=720
  const ivory='#fff3d4',gold='#ffb852',blue='#193050'
  const box=(x,y,w,h,colour)=>{g.fillStyle=colour;g.fillRect(x,y,w,h)}
  function disk(x,y,r,colour){
    g.fillStyle=colour
    g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
  }
  function word(label,y,size,colour){
    g.fillStyle=colour
    g.font='bold '+size+'px Arial'
    g.textAlign='center'
    g.fillText(label,400,y)
  }
  box(200,40,400,630,blue)
  for(const s of [-1,1]){
    const x=s<0?32:600
    box(x,45,168,204,s*(back?-1:1)<0?'#b94830':'#168271')
    for(const k of [44,70])box(s<0?32+k:768-k-12,45,12,204,ivory)
  }
  if(back){
    word('NORTH',235,66,ivory)
    word('39',438,213,ivory)
    box(300,478,200,9,gold)
  }else{
    disk(400,276,112,ivory)
    disk(400,276,104,blue)
    g.save()
    g.beginPath();g.arc(400,276,95,0,Math.PI*2);g.clip()
    disk(430,238,37,gold)
    for(const [x,y,w,colour] of [[342,231,96,'#3aa799'],[430,262,95,ivory],[386,301,91,'#ce613b']]){
      g.fillStyle=colour;g.beginPath();g.moveTo(x-w,375);g.lineTo(x,y);g.lineTo(x+w,375);g.fill()
    }
    g.restore()
    word('ALPINE',455,54,ivory)
  }
  return c.toDataURL()
}
