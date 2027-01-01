// CPU pattern construction, in centimetres. The finished vertex buffer is shared
// by the whole outfit. The camera, textures and draw submission belong to OGL.
const turnCircle = Math.PI*2
export const satFit = x=>Math.max(0,Math.min(1,x))
export const gaussFit = x=>Math.exp(-x*x)
const crossFit = (a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unitFit = a=>{const n=Math.hypot(...a)||1;return a.map(v=>v/n)}
const dyeCache = new Map()
function fabricRGB(c) {
  if(Array.isArray(c)) return c
  if(!dyeCache.has(c)) {
    const n=parseInt(c.slice(1),16)
    dyeCache.set(c,[(n>>16)/255,((n>>8)&255)/255,(n&255)/255])
  }
  return dyeCache.get(c)
}
export function tintFabric(c,k) {
  return fabricRGB(c).map(n=>Math.min(1,n*Math.sqrt(k)))
}

export function figureMesh(person,level=1) {
  const pos=[],rgb=[],tex=[],ids=[],seams=[],arms=[]
  let surface=0
  const {height}=person
  const legShift=(person.legs-100)*.70
  // Preserve head, hand and sole size. Changing inseam relocates the entire
  // pelvis and garment hems, including accessories attached at that height.
  function projectY(y) {
    return y+(height-180)*satFit((y-10)/140)+legShift*satFit((y-13)/73)*satFit((145-y)/50)
  }
  function vertex(x,y,z,c,light=1,u=0,v=0,kind=surface,p=0,q=0,arm=0,outside=0,length=0,localZ=0) {
    const colour=fabricRGB(c)
    const shade=Math.sqrt(Math.max(.01,light))
    // Deform the assembled outfit together, including seams and accessories.
    const shoulders=satFit((y-109)/29)*satFit((160-y)/11)
    const trapezius=shoulders*satFit((y-125)/19)*satFit((24-Math.abs(x))/15)
    const relaxed=person.pose!==1
    const hip=relaxed?satFit((y-14)/73)*satFit((144-y)/49):0
    const tilt=relaxed?x*(.038*shoulders-.031*hip):0
    pos.push(x+2.32*hip-(relaxed?.36*shoulders:0),projectY(y)+2.61*shoulders+1.52*trapezius+tilt,
      z+(relaxed?.118*x*hip+.83*satFit((y-140)/22):0))
    rgb.push(colour[0]*shade,colour[1]*shade,colour[2]*shade,kind)
    tex.push(u,v,p,q)
    arms.push(arm*32767,outside*32767,length*32767,localZ*1024)
    return pos.length/3-1
  }
  function link(start,rows,cols,wrap=false) {
    for(let i=1;i<rows;i++){
      const row=start+(i-1)*cols
      for(let j=0;j<cols-(wrap?0:1);j++){
        const a=row+j,b=row+(j+1)%cols
        ids.push(a,b,a+cols,b,b+cols,a+cols)
      }
    }
  }

  // Smooth interpolation only between adjacent pattern sections. Don't
  // overshoot a fitted cuff, the inner edge of a coat or a padded seam.
  function subdivide(rows,step) {
    const out=[]
    for(let i=0;i<rows.length-1;i++){
      const a=rows[i],b=rows[i+1],n=Math.max(1,Math.ceil((b[0]-a[0])/step))
      out.push(a)
      for(let j=1;j<n;j++) {
        const f=j/n
        out.push([0,1,2,3,4,5].map(k=>{
          const x=a[k]??(k===5?1:0),y=b[k]??(k===5?1:0)
          if(k===0||k===5) return x+(y-x)*f
          const d0=rows[i-1]?.[k]??x,d1=rows[i+2]?.[k]??y
          const slope=(l,r)=>l*r>0 ? 2*l*r/(l+r) : 0
          const v=slope(x-d0,y-x),w=slope(y-x,d1-y)
          return x+(y-x)*f*f*(3-2*f)+f*(1-f)*((1-f)*v-f*w)
        }))
      }
    }
    out.push(rows.at(-1))
    return out
  }
  // [elevation, half width, depth, centre x, centre z, ambient occlusion].
  function loft(colour,controls,options={}) {
    const {gap=0,fabric=0,print=false,round=1,kind=surface,bend,open=false}=options
    const base=options.n||22
    const n=Math.max(8,Math.round(base*(level===0 ? .73:level===2&&fabric?1.18:1)))
    const rows=fabric?subdivide(controls,[3.5,2.1,1.55][level]):controls
    const first=pos.length/3, from=rows[0][0],span=rows.at(-1)[0]-from
    const pow=x=>Math.sign(x)*Math.abs(x)**round
    const perimeter=3.14*(controls[Math.floor(controls.length/2)][1]+controls[Math.floor(controls.length/2)][2])
    for(const [y,w,d,cx=0,cz=0,shade=1] of rows) {
      const slit=typeof gap==='function'?gap(y):gap
      for(let j=0;j<=n;j++) {
        const u=j/n,v=(y-from)/(span||1)
        const a=gap ? slit+(turnCircle-2*slit)*u : turnCircle*(u-.5)
        const side=Math.sin(a), front=Math.cos(a)
        let fold=0,dy=0,occlusion=1
        if(fabric) {
          const s=y-from
          const vertical=Math.cos(9*a+.053*y+Math.sin(4*a))+.47*Math.sin(16*a-.09*y)
          const kink=Math.sin(1.37*s+2.6*side-.4*front)*gaussFit((s-6)/5.5)
          fold=fabric*(vertical*(1-.66*v)+kink*.86)
          dy=.48*fabric*Math.sin(4*a+.2*y)
          if(bend) {
            const creases=bend(y,a,side,front,s,v)
            fold+=creases[0];dy+=creases[1]||0;occlusion=creases[2]??1
          }
          occlusion*=1+Math.max(-.35,Math.min(.10,fold*.17))
        }
        let x=cx+pow(side)*(w+fold), z=cz+pow(front)*(d+fold)
        // Transform each leg into half of the same waistband, with a flat
        // inside seam. Overlapping cylinders create a second visible hem.
        if(options.joinLeg && y>71) {
          const s=options.joinLeg,dist=side*s,t=satFit((y-71)/12),f=t*t*(3-2*t)
          const right=Math.max(0,(dist+.46)/1.46)
          const contour=dist<-.46 ? Math.abs(front)/.888:Math.sqrt(1-right*right)
          x+=f*(s*(right*(2*w+fold)-.07)-x)
          z+=f*(cz+Math.sign(front)*(d+.38*fold)*contour-z)
        }
        // A flat panel id is packed above the material bits. Map the local
        // width of every cross-section without winding the print around a seam.
        let px=side
        if(options.joinLeg) {
          const leg=options.joinLeg
          const t=satFit((y-71)/12)
          px=(leg+side)*.5*(1-t)+x/(2*w)*t
        }
        const py=options.panelV ? options.panelV(v) : v
        const arm=options.sleeve||0
        vertex(x,y+dy,z,colour,shade*occlusion,u*perimeter,y,kind+8*Number(print),options.trim?3:px,py,
          arm,.5+.49*arm*side,py,arm?z-cz:0)
      }
      if(!gap) seams.push(pos.length/3-n-1,pos.length/3-1)
    }
    link(first,rows.length,n+1)
    // An open jacket is a shell. A triangle fan across its front would hide the shirt.
    if(gap||open) return
    for(const end of [0,rows.length-1]) {
      const [y,,,x=0,z=0]=rows[end], edge=first+end*(n+1)
      const center=vertex(x,y,z,colour,.56,0,0,0)
      for(let j=0;j<n;j++){
        const a=edge+j,b=a+1
        ids.push(center,end?a:b,end?b:a)
      }
    }
  }

  function oval(c,x,y,z,w,h,d,angle=0,n=12,kind=surface) {
    n=Math.max(7,Math.round(n*(level===0 ? .79:1)))
    const start=pos.length/3, steps=Math.max(5,Math.round(n*.6))
    const sn=Math.sin(angle),cs=Math.cos(angle)
    for(let j=0;j<=steps;j++) {
      const phi=Math.PI*(j/steps-.5),r=Math.max(.001,Math.cos(phi)),dy=h*Math.sin(phi)
      for(let k=0;k<n;k++){
        const a=turnCircle*k/n,dx=w*r*Math.sin(a)
        vertex(x+cs*dx-sn*dy,y+cs*dy+sn*dx,z+d*r*Math.cos(a),c,
          .94+.06*Math.sin(phi),k/n*turnCircle*w,j/steps*h*3,kind)
      }
    }
    link(start,steps+1,n,true)
  }

  // Catmull–Rom centreline, with a parallel-transport frame for each section.
  function strand(c,points,width=.25,segments=7,sides=6,kind=surface) {
    const start=pos.length/3, m=points.length-1
    if(level===0){sides=Math.max(4,sides-2);segments=Math.max(3,Math.ceil(segments*.72))}
    const point=(k,a)=>points[Math.min(m,Math.max(0,k))][a]??1
    const sampled=[]
    for(let k=0;k<=segments;k++){
      const t=k*m/segments,i=Math.min(m-1,Math.floor(t)),f=t-i
      sampled.push([0,1,2,3].map(j=>{
        const a=point(i-1,j),b=point(i,j),c=point(i+1,j),d=point(i+2,j)
        return b+.5*f*((c-a)+f*(2*a-5*b+4*c-d+f*(3*b-a-3*c+d)))
      }))
    }
    let prev
    for(let i=0;i<=segments;i++) {
      const p=sampled[i],q=sampled[Math.min(segments,i+1)],a=sampled[Math.max(0,i-1)]
      const t=unitFit([q[0]-a[0],q[1]-a[1],q[2]-a[2]])
      const ref=prev||(Math.abs(t[2])<.9?[0,0,1]:[0,1,0])
      const b=unitFit(crossFit(t,ref)),u=prev=unitFit(crossFit(b,t))
      for(let j=0;j<sides;j++){
        const ang=turnCircle*j/sides,r=width*Math.max(.015,p[3])
        const v=Math.cos(ang)*r,w=Math.sin(ang)*r
        vertex(p[0]+u[0]*v+b[0]*w,p[1]+u[1]*v+b[1]*w,p[2]+u[2]*v+b[2]*w,
          c,1,j/sides*turnCircle*width,i*1.3,kind)
      }
    }
    link(start,segments+1,sides,true)
  }

  function geometry() {
    const normal=new Float32Array(pos.length)
    for(let i=0;i<ids.length;i+=3) {
      const a=ids[i]*3,b=ids[i+1]*3,c=ids[i+2]*3
      const x=pos[b]-pos[a],y=pos[b+1]-pos[a+1],z=pos[b+2]-pos[a+2]
      const u=pos[c]-pos[a],v=pos[c+1]-pos[a+1],w=pos[c+2]-pos[a+2]
      const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
      const scale=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1)
      for(let k=i;k<i+3;k++){
        const j=ids[k]*3
        normal[j]+=scale*nx;normal[j+1]+=scale*ny;normal[j+2]+=scale*nz
      }
    }
    for(let i=0;i<seams.length;i+=2)
      for(let k=0;k<3;k++){
        const a=seams[i]*3+k,b=seams[i+1]*3+k
        normal[a]=normal[b]=normal[a]+normal[b]
      }
    for(let i=0;i<normal.length;i+=3) {
      const d=Math.sqrt(normal[i]**2+normal[i+1]**2+normal[i+2]**2)
      if(!d) normal[i+1]=1
      else {normal[i]/=d;normal[i+1]/=d;normal[i+2]/=d}
    }
    return {
      position:new Float32Array(pos),normal,color:new Float32Array(rgb),weave:new Float32Array(tex),sleeveMap:new Int16Array(arms),
      index:pos.length/3>65535 ? new Uint32Array(ids) : new Uint16Array(ids),
    }
  }
  return {loft,oval,strand,vertex,geometry,level,triangle:(a,b,c)=>ids.push(a,b,c),
    material(value){surface=value}}
}
