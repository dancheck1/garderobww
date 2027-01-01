// Bind-pose skinning, asset extraction and cavity shading are done once by
// tools/bake-avatar.py. Only the exposed joints are submitted on the phone.
import { gaussFit, satFit } from './figure-mesh.js'

let patterns
export function installAvatar(data){
  const view=new DataView(data)
  if(view.getUint32(0,true)!==3801||view.getUint32(4,true)!==6)throw Error('Avatar format')
  let offset=8
  const result={}
  for(let i=0;i<13;i++){
    const name=String.fromCharCode(...new Uint8Array(data,offset,16)).split('\0')[0]
    const count=view.getUint32(offset+16,true),faces=view.getUint32(offset+20,true)
    offset+=24
    const points=new Int16Array(data,offset,count*5)
    offset+=points.byteLength
    const indices=new Uint16Array(data,offset,faces*3)
    offset+=indices.byteLength
    result[name]={points,indices}
  }
  result.colour=new Uint8Array(data,offset)
  if(result.colour.length!==4254*3)throw Error('Avatar palette')
  patterns=result
}
export const portraitColour=()=>patterns?.colour
function emitPattern(mesh,name,vertex,reverse=false){
  const {points,indices}=patterns[name]
  const map=new Int32Array(points.length/5)
  for(let i=0,j=0;i<points.length;i+=5,j++)
    map[j]=vertex(points[i]*.01,points[i+1]*.01,points[i+2]*.01,points[i+3]*.0001,points[i+4]*.0001)
  for(let i=0;i<indices.length;i+=3){
    const a=map[indices[i]],b=map[indices[i+1]],c=map[indices[i+2]]
    if(a>=0&&b>=0&&c>=0)mesh.triangle(a,reverse?c:b,reverse?b:c)
  }
}

export function hairPattern(mesh,person,wide){
  const style=['sweep','short','curls','bob','tail','waves'].indexOf(person.cut)
  if(!patterns||style<0||person.headModel!==1)return false
  emitPattern(mesh,'cut'+style,(x,y,z,u,v)=>{
    const k=satFit((y-1.6)/10.4), back=satFit((-y-6)/6)
    return mesh.vertex(x*wide*(1.042-.15*k),168.48+y-2.47*k,z*(1.04-.15*k)-back*1.1,
      person.hair,.89,u,v,6,style+1)
  })
  return true
}

export function armPattern(mesh,person,s,reach,cap,offset){
  if(!patterns)return false
  emitPattern(mesh,mesh.level===0?'armSmall':'arm',(x,y,z,weight,ao)=>{
    if(y>cap)return -1
    const upper=satFit((y-90)/51),wrist=satFit((y-83)/10)
    const radius=1+(person.arms/100-1)*wrist
    const midX=26.5-2.1*upper-5.8*upper*upper
    const midZ=y>113?-2+(y-113)*.048:Math.min(6,-2+(113-y)*.262)
    const relax=satFit((85-y)/13)
    const bend=relax*relax
    const finger=satFit((82-y)/7)
    const tuck=1-.12*satFit((y-cap+5)/5)
    const dx=(reach-26.25)*(1-upper)+offset*upper+relax*.52-.98*bend
    const light=ao*(.54+.46*satFit((cap-y-1)*.12))*(1-.09*finger)
    return mesh.vertex(s*(midX+dx+(x-midX)*radius*tuck),y+.51*bend,midZ+(z-midZ)*radius*tuck*(1-relax*.27)+.6*finger,person.skin,light,x,y,5)
  },s<0)
  return true
}

export function legPattern(mesh,person,s,high){
  if(!patterns)return false
  emitPattern(mesh,'leg',(x,y,z,_,ao)=>{
    if(high&&y<34)return -1
    const extra=person.hips/100-1
    return mesh.vertex(s*(x*(1+extra*.7)+extra*3),y,z*(1+extra*.45),person.skin,
      ao*(1-.34*satFit((y-40)/16)),x,y,5)
  },s<0)
  return true
}

export function trouserPattern(mesh,person,row,fit,panel,kind,shoe){
  if(!patterns||row.style!=='pants'||shoe==='highboot')return false
  const hips=person.hips/100,depth=person.depth/100
  const hem=shoe==='boot'?16:9.55
  emitPattern(mesh,'wool',(x,y,z,_,ao)=>{
    const s=Math.sign(x),k=satFit((y-7)/98)
    const split=satFit((82-y)/18)
    const center=s*(11.7-2.2*k)
    const ease=fit*(fit>0?.29:.16)
    const widen=1+ease*(.23+.72*split)+.14*gaussFit((y-19)/16)
    const radius=(x-center*split)*widen
    let X=(center*split+radius)*(1+(hips-1)*(.64+.36*k))
    let Z=(z*widen+satFit((y-61)/20)*1.3)*(1+(depth-1)*k)
    const crease=Math.sin(1.05*y+.36*x)*gaussFit((y-45)/6)+.94*Math.sin(y*1.2-.48*x)*gaussFit((y-14)/6)
    Z+=crease*.2*Math.sign(z)
    X+=crease*.22*s
    X+=s*(1.08*gaussFit((y-51)/12)-1.13*gaussFit((y-31)/9))
    X*=1-.056*satFit((y-78)/11)
    Z*=1-.24*satFit((y-72)/19)
    const ankle=satFit((26-y)/15)
    const foot=12.34+10.4*(hips-1)+Math.max(0,fit)*.82
    X+=(s*foot-center*(1+(hips-1)*(.64+.36*k)))*ankle
    const Y=hem+(y-6.8)*(96-hem)/98.4
    const px=split*(s*.5+(x-center)/15)+(1-split)*(x/19.4)
    return mesh.vertex(X,Y,Z,row.color,ao*(1+.10*crease),x,y,kind+panel*8,px,k)
  })
  return true
}

export function shirtPattern(mesh,person,row,fit,panel,kind,reach){
  const name={tee:'tee',polo:'polo',knit:'sweater',jumper:'sweater'}[row.style]
  if(!patterns||!name)return false
  const long=name==='sweater'
  const ease=fit>0?3.12*fit:1.32*fit,shoulder=person.shoulders/100
  const depth=person.depth/100,hip=person.hips/100
  const lower=name==='tee'?94.5:name==='polo'?84.7:88.7
  const length=88-fit*3.2-(row.hemPreview||0)
  const texture=kind===4?.42:kind===3?.79:1
  const roomScale=fit>0?.94:1.04
  emitPattern(mesh,name,(x,y,z,arm,ao)=>{
    arm=satFit(arm)
    const s=Math.sign(x),w=Math.abs(x)
    const chest=satFit((y-111)/15),waist=satFit((y-96)/20),neck=satFit((y-137)/10)
    const mid=satFit((y-lower)/(148-lower))
    const torso=1+(person.waist/100-1)*(1-chest)+(person.chest/100-1)*chest
    const horizontal=(1-waist)*hip+waist*torso
    const broad=(1-neck)*horizontal+neck*(1+(shoulder-1)*satFit((w-6)/10))
    const hemWeight=satFit((107-y)/12)
    const scale=long?1.045:name==='tee'?1.105:1
    const cloth=(scale-hemWeight*Math.max(0,hip-1)*.34)*(1-neck)+neck
    const room=2.63*roomScale*gaussFit((y-110)/12)
    const X=x*(broad*cloth+(ease*(1-.35*hemWeight)+room)/17.4*(1-neck))
    const waistD=gaussFit((y-101)/13)
    const gravity=.6*gaussFit((y-114)/12)
    const drape=(1-neck)*(ease*.49+gravity+waistD*.81)
    const hemBubble=satFit((105-y)/10)
    const Z=(z+Math.sign(z)*(drape+1.24*hemBubble)+.8*waistD)*(1+(depth-1)*satFit((137-y)/10))
    const upper=satFit((y-90)/51)
    const midX=26.5-2.1*upper-5.8*upper*upper
    const armX=midX+(reach-26.25)*(1-upper)+(18.4*(shoulder-1)+ease*.46)*upper
    const armZ=y>113?-2+(y-113)*.048:Math.min(6,-2+(113-y)*.262)
    const sleeve=person.arms/100+.105+ease*.057
    const sleeveY=y-((long?1.7*fit:2+3.4*fit)+(row.sleevePreview||0))*satFit((140-y)/12)
    const tx=X*(1-arm)+s*(armX+(w-midX)*sleeve)*arm
    const ty=(y+(length-lower)*(1-mid))*(1-arm)+sleeveY*arm
    // Ease the hem around the waistband in garment space. The same
    // clearance works with a short fitted top and a long relaxed one.
    const side=tx/(20.7*hip+Math.max(0,ease*.8))
    const clearance=depth*(13.85+Math.max(0,ease*.44))*Math.sqrt(Math.max(0,1-side*side))
    const cover=satFit((108-ty)/8)*satFit((Math.abs(z)-1.5)/4)
    const shell=Z+Math.sign(z)*cover*Math.max(0,clearance-Math.abs(Z))
    const tz=shell*(1-arm)+(armZ+(z-armZ)*sleeve)*arm
    const fold=.41*Math.sin(.82*y+.37*x)*gaussFit((y-104)/8)
      +.29*Math.sin(.53*y-.45*x)*gaussFit((y-119)/9)
    const sideDrape=.29*Math.sin(.53*x+.11*y)*gaussFit((y-lower)/13)
    const wrinkle=(fold+sideDrape)*(1-arm)*(.82+.21*fit)*texture
    const hemSeam=gaussFit((y-lower-1.6)/1.07)*.19*(1-arm)
    const armHole=gaussFit((w-15.6)/3.2)*gaussFit((y-129)/6.7)
    const shade=ao*(1+.19*wrinkle-hemSeam-.22*gaussFit((y-145)/5)*gaussFit(w/9)-.15*armHole)
    // Independent UV charts overlap at the shoulder. The rig weight
    // provides a smooth seam even for the coarse T-shirt shoulder mesh.
    const base=long?86:name==='tee'?126.8+(w-19)*.28:116
    const t=satFit((y-base)/(145-base))
    const half=long?3+2.7*t:5.8
    const center=long?midX-.68:midX-1.42
    const outside=satFit(.5+(w-center)/(2*half))
    // The material seam follows a smooth armhole, independent of the rough
    // arm bone weights. Keep the centre of a chest logo almost planar.
    const inset=15.23+.085*(y-129)-.013*z*z
    const join=satFit((y-124)/5)
    const seam=arm*(1-join)+satFit(.46+(w-inset)/6.2)*join
    const printX=x/(16.91-1.11*gaussFit((y-114)/12))
    return mesh.vertex(tx,ty,tz+Math.sign(tz)*wrinkle,row.color,shade,x,y,kind+8*panel,
      printX,mid,s*seam,outside,t,z-armZ)
  })
  return true
}
