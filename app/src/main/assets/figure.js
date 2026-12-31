import { figureMesh } from './figure-mesh.js'
import { makePortrait } from './portrait.js'

// The avatar always wears a complete outfit, including when a single item is selected.
export function makeFigure(T, person, clothes, print) {
  const mesh=figureMesh(T,person.height)
  const { loft, oval, strand }=mesh
  const { skin }=person
  const { top, bottom, shoes, outer, head, scarf, bag }=clothes
  const jacket = outer?.style, padded=jacket==='down', formal=['blazer','coat'].includes(jacket)
  const dress = top.style==='dress', skirt = dress || bottom.style==='skirt'
  const upper = top.style, lower = bottom.style
  const shoulder=person.shoulders/100, hips=person.hips/100, depth=person.depth/100
  const fit=person.fit, extra=fit*1.3, shirt=top.color
  const waist=17.7*(hips+shoulder)/2 + extra
  const hip=18.8*hips+extra, chest=19.3*shoulder+extra
  const hem=dress ? 95 : 92-fit*3
  const tone=(c,k) => '#' + new T.Color(c).multiplyScalar(k).getHexString()
  const white='#fbfaf3'
  const D=(rows) => rows.map(([y,w,d,x,z,shade]) => [y,w,d*depth,x,z,shade])

  function footwear(s,x) {
    const {color:c,style}=shoes
    const sporty=['shoe','sneaker'].includes(style), sandal=style==='sandal'
    const boot=['boot','highboot'].includes(style)
    const sole=sporty || sandal ? '#f0eee7' : tone(c,.36)
    const shoeW=6.9+extra*.23
    const at=(z)=>x+s*z*.105
    const foot=(rows) => loft(c,rows.map(([y,w,d,z,a]) => [y,w,d,at(z),z,a]),{round:.78})
    loft(sole,[[.25,shoeW-.6,12.2,at(5),5,.63],[.76,shoeW+.27,13.2,at(5),5,.88],
      [sporty ? 3.49 : 2.45,shoeW+.31,13.3,at(5),5],[sporty ? 4.12 : 2.7,shoeW-.12,12.9,at(5),5]],{round:.78})
    foot([[2.05,shoeW,13,5,.88],[4.3,shoeW,12.9,5],[6.3,shoeW-.35,12.4,4.7],
      [7.6,shoeW-.68,10.05,2.7],[10.6,5.9,7.85,.85,.85],[12.25,5.7,6.6,.15,.65]])
    if (boot) {
      const high=style==='highboot' ? 39 : 18
      foot([[8,6.12,8.5,1],[13,6.61,7.48,0,.92],[high-1,7.48,8.02,0],[high,7.44,8.01,0,.76]])
    }
    if (sporty || boot) {
      for (let k=0;k<3;k++) {
        const y=8.04+k*1.11, z=12.9-k*1.78
        strand(sporty?white:tone(c,.4),[[at(z)-2.9,y-.89,z-.15],[at(z),y,z],[at(z)+2.9,y-.89,z-.15]],.34,4,5)
      }
      strand(tone(c,.58),[[at(-1)+s*6.66,6,-1],[at(2)+s*6.71,7.4,2],
        [at(7)+s*6.66,5.66,7]],.47,6)
    }
    if (sandal) for (const z of [8,13]) oval(tone(c,.62),at(z),z>9?6.85:8.45,z,6.48,.93,1.66)
  }

  for (const s of [-1,1]) {
    const x=10.4*hips+1.55, high=shoes.style==='highboot'
    const thigh=9.55*hips+extra*.48, leg=lower==='jogger' ? 5.94 : 7.87+extra*.55
    const short=lower==='shorts', cutoff=skirt?72:short?57:high?36:lower==='jogger'?12:8.25
    const c=bottom.color
    footwear(s,s*x)
    if (short||skirt) {
      const bareLeg=[[9,4.55,5.1,s*x],[17,4.86,5.28,s*x],[28,6.69,6.8,s*(x-.4),-1],
        [36,6.87,7.53,s*(x-.91),-1],[46,6.37,7.72,s*(x-1.11),.4],[54,7.51,8.1,s*(x-1.38)],
        [62,8.16*hips,8.5,s*(x-1.8)],[82,9.12*hips,9.76,s*8*hips]]
      loft(skin,D(high ? [[37,5.61,5.76,s*x],...bareLeg.slice(4)] : bareLeg))
      if (shoes.style!=='sandal' && shoes.style!=='highboot') loft(white,[[10,5.21,6.1,s*x],
        [17,5.58,6.34,s*x],[18,5.62,6.35,s*x,.9]])
    }
    if (skirt) continue
    const end=short ? thigh+1 : high ? 6.65 : leg
    const center=short ? x-1.45 : x
    const z=short ? 10.91 : high ? 7.3 : leg+1.2
    const sections=[[cutoff,end,z,s*center,0,.84],[cutoff+.95,end+.1,z+.13,s*center],
      [cutoff+1.44,end-.15,z-.1,s*center,0,.87]]
    if (!short) {
      if (!high) sections.push([cutoff+4,leg+.6,leg+1.55,s*x,.32],[cutoff+6.6,leg+.16,leg+1.22,s*x],
        [30,leg+.7,leg+1.16,s*(x-.5),-.7])
      sections.push([45,8.18+extra*.42,9.33,s*(x-1.35),.66],[48,7.93+extra*.42,9.11,s*(x-1.38),.43,.93])
    }
    sections.push([62,thigh+.05,10.41,s*(x-1.86)],[76,thigh+.52,11.31,s*9.63*hips],
      [83,thigh+.94,11.97,s*8.96*hips,-.45,.94],[90,thigh+1.5,12.17,s*7.65*hips,-.3,.8],
      [98,10.54*hips,11.65,s*6.47*hips,0,.8])
    loft(c,D(sections),{fabric:.13,n:20})
    if (lower==='jeans') {
      const stitch=tone(c,1.58)
      strand(stitch,[[s*9.52*hips,91,11.6*depth],[s*14.21*hips,85,10.12*depth],
        [s*18.1*hips,83,6.2*depth]],.21,8)
      strand(stitch,[[s*5.91*hips,88,-12*depth],[s*6.86*hips,79,-11.4*depth],
        [s*10.4*hips,77,-11.45*depth],[s*14.7*hips,79,-10*depth],[s*15.3*hips,88,-9.6*depth]],.19,12)
    }
    const seam = sections.map(([y,w,,cx,cz]) => [cx+s*w,y,cz||0])
    strand(tone(c,.69),seam,.145,12,5)
  }
  if (skirt) {
    const bottomY=dress?50:58, c=dress ? shirt : bottom.color
    loft(c,D([[bottomY,hip+5.73,15.8,0,0,.8],[bottomY+.95,hip+5.8,15.9],
      [bottomY+1.3,hip+5.45,15.6,0,0,.9],[75,hip+2.55,14.4],[86,hip+1.24,13.44],
      [94,waist+.3,12.4],[100,waist-.3,11.64,0,0,.7]]),{fabric:.53,n:44})
  } else {
    loft(bottom.color,D([[77,2,1.66,0,-1,.71],[80,7.32,6.62,0,-1,.88],
      [84,12.61*hips,9.37,0,-.66],[90,hip-.32,11.15,0,-.55],[98,waist,12]]),{n:26})
  }

  // Neck and torso
  loft(skin,D([[137,7.42,7.15],[145,6.05,6.43,0,0,.78],[149,5.98,6.38,0,0,.65],[155,7.4,7.6,0,0,.6]]))
  const knit=['jumper','knit','cardigan'].includes(upper)
  const collar=['shirt','polo','blouse'].includes(upper)
  const hood=upper==='hoodie' || jacket==='windbreaker'
  const sleeves=outer || !['tee','tank','polo','dress','blouse'].includes(upper)
  const tank=upper==='tank' && !outer
  const hemWidth=dress?waist+.7:Math.max(hip+.9,waist+1.25)
  const shoulders=tank ? chest-2.25 : chest+1.16
  const depthHem=dress?12.96:14.19
  loft(shirt,D([[hem,hemWidth,depthHem,0,0,.88],[hem+1.13,hemWidth+.07,depthHem+.07],
    [hem+3.1,hemWidth+.01,depthHem-.13],[104,waist+.35,12.24],[113,waist+.4,12.28],
    [126,chest+.18,13.34],[133,chest,12.87],[138,shoulders,11.92],[141,shoulders-1.53,10.64],
    [144,12.6,8.47,0,0,.92],[145.4,7.34,7.28,0,0,.72]]),
    {n:print?41:28,fabric:.23,print})
  loft(tone(shirt,.89),D([[144.17,9.96,9.44,0,0,.8],[145.46,8.5,8.17],
    [knit ? 148.2:146.2,7.81,7.64],[knit ? 148.59:146.53,6.45,6.94,0,0,.79]]))
  if (knit || upper==='sweat' || upper==='hoodie') {
    loft(tone(shirt,.85),D([[hem-.21,hemWidth+.37,depthHem+.43],[hem+3.72,hemWidth+.51,depthHem+.58]]))
  }
  if ((collar || upper==='cardigan') && !scarf) {
    const mid=upper==='polo'?129:hem+2
    for (let y=mid;y<141;y+=7) {
      const z= y<104 ? 13.65 : y<120 ? 12.5 : y<136 ? 13.31 : 12.24
      oval(tone(shirt,.52),0,y,z*depth,.56,.58,.72)
    }
    if (!outer) for (const s of [-1,1]) loft(tone(shirt,1.12),D([[137,.25,.26,6*s,12.79],
      [141,3.98,1.51,s*5.2,11.4],[145,4.64,2.31,s*5.38,8.62],[146.82,3,1.69,s*5.34,7]]))
  }
  if (hood) {
    const c=jacket==='windbreaker'?outer.color:shirt
    oval(c,0,140,-9*depth,15.9,9.8,8.65,0,20)
    for (const s of [-1,1]) {
      oval(c,s*9.51,144.06,2.4,6.77,4.04,9.52,s*.26,16)
      if (!outer) strand(white,[[s*6.32,143,10.4*depth],[s*5.1,137,12.53*depth],
        [s*4.05,130,13.63*depth],[s*4.71,124+s,13.59*depth]],.32,10)
    }
  }

  if (upper==='hoodie' && !outer && !print) {
    const shadow=tone(shirt,.86)
    loft(shadow,D([[95,12.41,2.71,0,11.71],[96,12.55,3.01,0,11.68],
      [101,12.48,2.72,0,11.51],[108,7.69,1.96,0,11.42],[109,7.71,1.88,0,11.22]]))
    for (const s of [-1,1]) strand(tone(shirt,.65),[[s*7.51,108,11.81*depth],[s*9.7,104,11.92*depth],
      [s*12.32,101,11.88*depth]],.39,5)
  }

  // Open outer layers leave the front panel of the shirt visible.
  if (outer) {
    const c=outer.color, bottomY=jacket==='coat'?63:hem-2
    const width=Math.max(hip,chest)+3+(padded?1.2:0)
    const gap=(y)=>formal ? (y>139 ? .22 : y>123 ? .43 : .22) : .46
    const rows=[[bottomY,width+1,16.3,0,0,.76],[bottomY+1,width+1.24,16.61]]
    if (jacket==='coat') rows.push([88,width+.46,16.21])
    if (padded) {
      for (let y=bottomY+3;y<132;y+=8) {
        rows.push([y,width-.42,15.52,0,0,.8],[y+2,width+.51,16.54],
          [y+5,width+.62,16.64],[y+7.5,width-.32,15.57])
      }
    } else rows.push([107,width-.94,14.55],[123,width-.16,15.34],[132,width,15.47])
    rows.push([140,width-.44,13.55],[143,width-3,12.58],[146,11,10.6,0,0,.88])
    loft(c,D(rows),{n:32,gap,fabric:.12})
    for (const s of [-1,1]) {
      const edge=rows.map(([y,w,d])=>[s*w*Math.sin(gap(y)),y,d*Math.cos(gap(y))*depth])
      strand(tone(c,.57),edge,.39,20)
      if (formal) {
        strand(tone(c,1.37),[[s*6,117,14.61*depth,.1],[s*10.51,133,14.35*depth,1.37],
          [s*10.57,141,11.98*depth,1.28],[s*7.88,145,8.48*depth,.46]],2.2,12)
        for (const y of [103,112]) oval(tone(c,.49),s*7.3,y,14.75*depth,.91,.91,.69)
      } else strand(tone(c,.61),[[s*(width-5),106,11.44*depth],[s*(width-8),99,13.56*depth]],.48,4)
    }
  }

  for (const s of [-1,1]) {
    const shoulderX=chest+.37, reach=Math.max(hip+8.1,chest+6.84)+(outer?2.16:0)
    const ax=(y) => s*(reach-(reach-shoulderX)*Math.max(0,(y-88)/48))
    const z=(y) => y>111 ? -.81 : (111-y)*.194-.81
    const x=s*reach
    const hand=[[73.21,1.66,2.21,x,5.41,.84],[74.37,2.59,3.43,x,5.31],
      [78.54,3.24,4.37,x,5.02],[82.4,3.45,4.06,x,4.81],[85.51,3.4,3.65,x,4]]
    if (sleeves) hand.push([88,3.49,3.81,x,3.58,.81])
    else {
      const arm=[[93,3.89,4.12],[104,4.71,4.91],[111,4.61,4.82],
        [121,5.46,5.68],[133,5.9,6.38],[137,4.84,5.54],[140,2.1,3.24]]
      hand.push(...arm.map(([y,r,d])=>[y,r,d,ax(y),z(y),y>122 && !tank ? .8 : 1]))
    }
    loft(skin,hand,{n:16})
    const cuff=sleeves ? 86 : 119-fit*2
    if (!tank) {
      const c=outer?.color || shirt, add=padded?2.18:outer?1.31:0
      const w=(sleeves ? 5.31 : 7.59)+add+extra*.41
      const rows=[[cuff,w,w+.62],[cuff+1,w+.14,w+.74],[cuff+3.45,w+.09,w+.61]]
      if (sleeves) rows.push([91,w+.84,w+1.28],[102,6.78+add,7.36+add],
        [109,6.51+add,7+add],[112,6.83+add,7.51+add])
      rows.push([125,7.46+add+extra*.34,8.25+add],[133,7.69+add,8.52+add],
        [137,7.2+add,8.17+add],[140,5.85+add,7.01+add],[142+add,3.36,4.67],[142.6+add,1.12,2.13])
      loft(c,rows.map(([y,r,d])=>[y,r,d*depth,ax(y),z(y),y===cuff?.75:1]),{n:18,fabric:.09})
      loft(tone(c,.84),[[cuff-.23,w+.34,(w+.91)*depth,ax(cuff),z(cuff)],
        [cuff+(sleeves?3:1.04),w+.51,(w+1.18)*depth,ax(cuff+1),z(cuff+1)]],{n:18})
    }
    oval(skin,x-1.42*s,80.14,8.08,1.79,3.49,1.61,s*-.34)
  }

  if (scarf) {
    const c=scarf.color
    loft(c,D([[139.4,9.21,10.48,0,2,.75],[142.4,13.93,12.03,0,2],
      [145.14,13.1,11.81,0,1.77,.82],[148.61,11.9,10.84,0,1.5]]))
    loft(c,D([[114.63,3.53,1.06,5.87,15.8],[127,3.98,1.36,6.19,16.91],[142,3.8,1.9,5,14.61]]))
  }
  if (bag) {
    const c=bag.color, x=hip-3.1, d=(outer?15.57:12.58)*depth
    strand(tone(c,.64),[[-16,144,-5],[-16,144.1,5],[-10,135,d],[0,123,d+1.91],[4,119,d+1.62],[x,102,d-.53]],1.15,15)
    strand(tone(c,.64),[[-16,144,-5],[-12,140,-d*.86],[-3,126,-d*1.14],[7,111,-d*1.07],[x,98,-d*.68],[x,101,d]],1.15,17)
    loft(c,[[86,7,2.1,x,d],[87,9.8,3.9,x,d],[101,10.2,3.91,x,d],[103,9.12,3.44,x,d]],{round:.39})
    loft(tone(c,1.13),[[95,9.8,4.62,x,d],[102,10.31,4.72,x,d],[103.2,8.86,3.88,x,d]],{round:.41})
    oval('#e3bb79',x,95,d+4.62,1.42,1.47,.5)
  }
  makePortrait(mesh,person,head)
  return mesh.geometry()
}
