import { headXYZ, headFaces } from './head-data.js'
import { portraitColour, hairPattern } from './avatar.js'
import { facePoints, faceTriangles } from './face-data.js'
import { tintFabric } from './figure-mesh.js'

// Generic MediaPipe topology, cm. No camera, tracking, identity or face upload.
export function makePortrait(mesh, person, hat) {
  const {oval,strand,loft,vertex,triangle,level}=mesh
  const {skin,hair,cut,eyes,face,glasses}=person
  const wide=[1,1.08,.94][face],jaw=[1,1.06,.96][face]
  const ink=tintFabric(hair,.24), Y=165.7
  const skinRGB=tintFabric(skin,1)
  mesh.material(5)
  if(person.headModel===1){
    // CC0 MakeHuman head, cropped just below the jaw. Keep the wardrobe's
    // neck, hands, body profile, hair and accessory coordinates.
    const indices=[],pigment=portraitColour()
    for(let i=0;i<headXYZ.length;i+=3){
      const x=headXYZ[i]*.01,y=headXYZ[i+1]*.01,z=headXYZ[i+2]*.01
      const spot=(u,v,a,b)=>Math.exp(-(((Math.abs(x)-u)/a)**2+((y-v)/b)**2))
      const lip=z>7.81?Math.min(1,1.56*spot(0,-6.91,2.1,.65)):0
      const blush=z>5?spot(4.4,-2,2.06,1.55):0
      const rgb=[skinRGB[0]*(1-.16*lip),skinRGB[1]*(1-.36*lip-.07*blush),skinRGB[2]*(1-.32*lip-.04*blush)]
      if(pigment){
        const blend=z>4?.56:.35
        for(let c=0;c<3;c++)rgb[c]*=1+blend*(pigment[i+c]/180-1)
      }
      const ao=z>5?1-.21*spot(3.1,.15,1.91,.91)-.28*spot(.64,-4.42,.58,.34)
        -.21*spot(.1,-8.22,1.5,.51)-.15*spot(1,5,5,1.2):.88
      const w=wide*(1+(jaw-1)*Math.min(1,Math.max(0,-y/7)))
      // Fit the crown inside the hair cap, and blend the nape into the common neck.
      const k=Math.max(0,Math.min(1,(y-1.6)/10.4))
      const neck=Math.max(0,Math.min(1,(-y-6.2)/5.1))*Math.max(0,Math.min(1,(5-z)/2.8))
      indices.push(vertex(x*w*(1-.16*k-.19*neck),Y+2.72+y-2.47*k,z*(1-.17*k-.56*neck)-neck,rgb,ao))
    }
    for(let i=0;i<headFaces.length;i+=4){
      const a=indices[headFaces[i]],b=indices[headFaces[i+1]],c=indices[headFaces[i+2]],d=indices[headFaces[i+3]]
      triangle(a,b,c);triangle(a,c,d)
    }
    for(const s of [-1,1]){
      const x=3.08*wide*s,y=Y+2.72
      oval('#dad1ca',x,y,6.12,1.52*wide,1.32,1.31,0,20,7)
      oval('#392724',x,y+.03,7.36,.51,.5,.097,0,18,7)
      oval(eyes,x,y+.04,7.405,.435,.443,.073,0,14,7)
      oval('#241a1c',x,y+.06,7.45,.246,.249,.062,0,12,7)
      oval('#fffbee',x-.15,y+.19,7.51,.108,.091,.036,0,9,7)
      const lid=[[-1.28,-.04,7.43,.2],[-.61,.44,7.51,.76],[.24,.49,7.36,1],
        [.91,.32,7.02,.74],[1.41,.03,6.61,.12]]
      strand(tintFabric(hair,.54),lid.map(([u,v,z,w])=>[x+s*u*wide,y+v,z,w]),.078,12,5,6)
      const brow=[[1.63,1.66,8.33,.45],[2.51,1.93,8.14,1],[3.57,2.08,7.81,1],
        [4.67,1.93,7.22,.71],[5.47,1.51,6.38,.1]]
      strand(tintFabric(hair,.63),brow.map(([u,v,z,w])=>[s*u*wide,y+v,z,w]),.256,16,7,6)
    }
  }else{
    const outline=[10,109,67,103,54,21,162,127,234,93,132,58,172,136,150,149,176,148,152,
      377,400,378,379,365,397,288,361,323,454,356,389,251,284,332,297,338]
    const upper=[61,185,40,39,37,0,267,269,270,409,291]
    const lower=[61,146,91,181,84,17,314,405,321,375,291]
    const mouthA=[78,191,80,81,82,13,312,311,310,415,308]
    const mouthB=[78,95,88,178,87,14,317,402,318,324,308]
    const mouth=new Set([...mouthA,...mouthB])
    const lip=new Set([...upper,...lower,...mouth,
      76,77,90,89,88,86,85,179,180,181,15,16,11,12,74,73,72,41,42,38,39,40,
      306,307,320,319,318,316,315,403,404,405,304,303,302,271,272,268])
    const coords=facePoints.map(([x,y,z],i)=>{
      const w=wide*(y<0?1+(jaw-1)*Math.min(1,-y/6):1)
      if(mouth.has(i)){
        y=-4.23+.085*(x*x/5)+(mouthA.includes(i)?.022:-.022)
        z=5.52-.265*x*x
      }
      if(lip.has(i)) y=-4.23+(y+4.23)*.86+.21*Math.min(1,x*x/6)
      return [x*w,Y+y*1.04,z+3.26]
    })
    const index=coords.map(([x,y,z],i)=>{
      const fade=(a,b,w,h)=>Math.exp(-((Math.abs(x)-a)**2/(w*w)+(y-Y-b)**2/(h*h)))
      const warm=fade(4.5,-1,2.1,1.6)+.52*fade(.8,-1.7,1.3,1)
      let c=[skinRGB[0],skinRGB[1]*(1-.10*warm),skinRGB[2]*(1-.04*warm)]
      if(lip.has(i)) c=[c[0]*.81,c[1]*.59,c[2]*.68]
      const ao=1-.23*fade(3.1,3.0,1.85,1.05)-.25*fade(.94,-2.16,.85,.39)
        -.17*fade(0,-6,1.7,.44)-.19*fade(0,7.8,7,1.4)
      return vertex(x,y,z,c,ao)
    })
    for(let i=0;i<faceTriangles.length;i+=3)
      triangle(index[faceTriangles[i]],index[faceTriangles[i+1]],index[faceTriangles[i+2]])
    // Extend the front boundary into the cranium, sharing its exact contour.
    let edge=outline.map(i=>index[i])
    for(let j=1;j<=9;j++){
      const t=j/9
      const next=outline.map(i=>{
        const [x,y,z]=coords[i],u=Math.cos(1.54*t)
        const radius=7.95*wide
        const angle=Math.atan2((y-Y)/9,x/radius)
        return vertex(x*u+Math.cos(angle)*radius*.11*Math.sin(Math.PI*t),
          Y+(y-Y)*u+t*1.3+Math.sin(angle)*2.1*Math.sin(t*Math.PI),
          z*(1-t)-10.3*Math.sin(t*1.57),skin,.88)
      })
      for(let i=0;i<edge.length;i++){
        const n=(i+1)%edge.length
        triangle(edge[i],next[i],edge[n]);triangle(edge[n],next[i],next[n])
      }
      edge=next
    }
    strand('#683936',mouthA.map((id,k)=>{
      const [x,y,z]=coords[id];return [x,y,z+.14,k===0||k===10?.23:1]
    }),.073,18,5)
    for(const s of [-1,1]) {
      const x=3.14*s*wide,y=Y+2.72
      oval(skin,7.61*s*wide,Y-.57,.13,1.09,2.82,1.46,-.14*s)
      oval(person.blush,8.05*s*wide,Y-.47,1.18,.54,1.79,.52,-.14*s)
      strand(skin,[[s*7.7*wide,Y+1.49,1.28],[s*8.46*wide,Y+1.52,1.06],
        [s*8.64*wide,Y-.33,1.1],[s*8.03*wide,Y-2.41,1.15]],.22)
      const eye=(u,h,z,w=1)=>[x+s*u*wide,y+h,7.25+z-.23*u-.16*u*u,w]
      oval('#e8ded6',x,y,6.83,1.35*wide,.53,.53,.07*s,18,7)
      oval('#2b2123',x,y+.01,7.31,.48,.47,.13,0,16,7)
      oval(eyes,x,y+.015,7.38,.406,.405,.11,0,14,7)
      oval('#201822',x,y+.06,7.465,.235,.25,.07,0,12,7)
      oval('#fffaee',x-.15,y+.21,7.54,.085,.085,.043,0,8,7)
      strand(ink,[eye(-1.32,-.05,-.04,.21),eye(-.64,.40,.12),eye(.25,.5,.13),
        eye(1.15,.22,.07),eye(1.48,.13,.01,.25)],.094,12,5)
      strand(person.blush,[eye(-1.29,-.06,-.07,.2),eye(-.18,-.43,.04),eye(.79,-.26,.04),eye(1.32,.09,.04,.3)],.077)
      const brow=[107,66,105,63,70].map((id,j)=>{
        const [x,y,z]=coords[id];return [Math.abs(x)*s,y-(face===1?.59:.33),z+.29,[.58,1,1,.65,.08][j]]
      })
      strand(tintFabric(hair,.63),brow,.255,13,7,6)
    }
  }
  for(const s of [-1,1]){
    const x=3.14*s*wide,y=Y+2.72
    if(glasses){
      const rim=[]
      for(let j=0;j<=24;j++){
        const a=j*Math.PI/12
        rim.push([x+2.69*wide*Math.cos(a),y-.17+2.12*Math.sin(a),9.24-.48*(1+s*Math.cos(a))])
      }
      strand('#29252c',rim,.153,32,6,7)
      strand('#29252c',[[x+2.69*s*wide,y+.12,8.37],[s*7.74*wide,y+.3,5.12],[s*8.09*wide,Y+1.3,.12]],.147,10)
    }
  }
  if(glasses) strand('#342c27',[[-.71,Y+3.05,9.17],[0,Y+3.4,9.4],[.71,Y+3.05,9.17]],.15)

  // Hair follows the scalp rather than overlapping the face. The root darkens
  // under the part and the tips taper along swept, individually tinted locks.
  mesh.material(6)
  if(!hat&&hairPattern(mesh,person,wide))return
  const long=['waves','bob','tail'].includes(cut)
  const short=cut==='short'
  const scalp=(a,t,r=0)=>{
    const ca=Math.cos(a),sa=Math.sin(a)
    const start=ca>0 ? 1.25+5.25*Math.pow(ca,.58) : 1.25+7.86*ca
    const phi=Math.asin(start/12.8)+t*(Math.PI/2-Math.asin(start/12.8))
    const lift=(short?.08:hat?.10:.8)+r+.08*Math.sin(27*a+3*t)+.06*Math.sin(43*a-5*t)
    const w=(8.25+lift)*wide
    return [w*sa*Math.cos(phi),Y+(12.85+lift)*Math.sin(phi),-1.08+(11.52+lift)*ca*Math.cos(phi)]
  }
  const n=level===0?36:68
  let row
  for(let k=0;k<=11;k++){
    const next=[]
    for(let j=0;j<n;j++){
      const p=scalp(2*Math.PI*j/n,k/11)
      next.push(vertex(...p,hair,.81+.13*Math.cos(j*2.7+.3*k),j/n,k/11))
    }
    if(row) for(let j=0;j<n;j++){
      const b=(j+1)%n
      triangle(row[j],row[b],next[j]);triangle(row[b],next[b],next[j])
    }
    row=next
  }
  if(long){
    const end=cut==='bob'?150:139
    loft(hair,[[end,5.2,2,0,-10],[end+1.8,8.1,3.2,0,-9.6],[156,9.37*wide,6,0,-6.8],
      [165,9.02*wide,8.39,0,-4.43],[170,8.43*wide,7.62,0,-3]],{n:28})
    if(cut==='tail') {
      oval(hair,0,170,-12,3.85,4.2,4.2)
      strand(hair,[[0,169,-13,.5],[1,164,-17,1],[2,151,-19,.72],[0,139,-18,.04]],4.65,14,10)
      oval('#79688a',0,168,-15.6,3.5,2.3,2.5)
    } else for(const s of [-1,1]) for(let i=0;i<6;i++) {
      const w=i/5, front=cut==='waves'?7:0
      strand(tintFabric(hair,.72+.56*w),[[s*6,173,2+w*3,.5],[s*8.15*wide,166,w*5,1],
        [s*9.09*wide,157,w*4+.9,1],[s*(9.6+w*.35),151,2+front*w,.92],
        [s*(9.12+w),end+(i%3)*1.6,3+w*(front+2),.12]],1.73,15,7)
    }
  }
  if(hat) {
    mesh.material(3)
    const c=hat.color,brim=hat.style==='hat'
    loft(c,[[172.2,9.44*wide,12.4,0,-1,.78],[173.1,9.62*wide,12.6,0,-1],
      [175,9*wide,11.38,0,-1.1],[178.21,6.71*wide,8.81,0,-1],
      [180.59,3.8,5.4,0,-1],[181.41,1,1.7,0,-1]],{n:36})
    if(brim) {
      oval(c,0,172.64,11.48,8.91,.56,7.08,0,26)
      oval(c,0,181.6,-1,.7,.5,.7)
    } else loft(tintFabric(c,.86),[[171.49,9.56*wide,12.51,0,-1],[171.88,9.98*wide,12.92,0,-1],
      [174.78,9.68*wide,12.55,0,-1],[175.24,9.32*wide,12.16,0,-1]],{n:40,fabric:.07})
  } else if(cut==='curls') {
    for(let i=0;i<46;i++){
      const a=i*2.39996,p=scalp(a,(i+.2)/48)
      oval(tintFabric(hair,.8+.22*Math.cos(i)),...p,2.14,2.08,2.4,a,9)
    }
  } else if(!short) {
    const count=level===0?8:15
    for(const s of [-1,1]) for(let i=0;i<count;i++){
      const t=i/count,part=cut==='sweep'?2.86:0
      const offset=part+s*.3
      const p=[[offset,173.1+3*t,8.43-6*t,.37],[part+s*(3.52-s*part*.36),175.24+2.6*t,7.13-5.3*t,1],
        [s*6.75*wide,173.6+1.61*t,6.21-4.1*t,1],[s*8.24*wide,169+2.78*t,3.83-3.98*t,.83],
        [s*8.2*wide,165+.85*t,2.68-3*t,.05]]
      if(cut==='sweep'&&s===-1){
        p[1][1]-=1.17*(1-t);p[1][2]+=1.33*(1-t);p[2][1]-=1.17*(1-t)
      }
      strand(tintFabric(hair,.78+.33*Math.sin(i*2.37)),p,1.03,13,7)
    }
  }
}
