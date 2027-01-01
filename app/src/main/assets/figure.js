import { figureMesh, tintFabric, gaussFit } from './figure-mesh.js'
import { makePortrait } from './portrait.js'
import { armPattern, legPattern, shirtPattern, trouserPattern } from './avatar.js'

// Surface codes 1–4 map directly to the four cloth texture array layers.
export function fabricKind(row) {
  const name=row.material?.toLowerCase()||''
  if (/кож|leather/.test(name)) return 4
  if (/деним|джинс|denim/.test(name)) return 2
  if (/шерст|кашемир|вяза|wool|knit/.test(name)) return 3
  if (/хлоп|cotton|лён|лен\b/.test(name)) return 1
  if (row.style==='jeans') return 2
  if (['knit','cardigan','jumper','scarf','cap','coat'].includes(row.style)) return 3
  if (['bag','boot','loafer','highboot'].includes(row.style)) return 4
  return 1
}

export function garmentCut(row,person) {
  const auto={slim:-1,regular:0,relaxed:.58,oversize:1}
  return row.fitPreview ?? (person.byItem?auto[row.silhouette]:undefined) ?? person.fit
}

export function makeFigure(person,clothes,print=false,level=1) {
  const mesh=figureMesh(person,level)
  const {loft,oval,strand}=mesh
  const {skin}=person
  const {top,bottom,shoes,mid,outer,head,scarf,bag}=clothes
  const photoPanel=k=>print===true||print?.[k]?{top:1,mid:2,outer:3,bottom:4}[k]:0
  const dress=top.style==='dress',skirt=dress||bottom.style==='skirt'
  const upper=top.style,lower=bottom.style
  const shoulder=person.shoulders/100,hips=person.hips/100,depth=person.depth/100
  const fit=garmentCut(top,person),trouserFit=garmentCut(dress?top:bottom,person)
  const volume=fit>0?fit*3.1:fit*1.35
  const hip=18.3*hips,waist=15.9*person.waist/100,chest=18.34*person.chest/100
  const pelvis=hip+1.6+Math.max(0,trouserFit)*.8
  const tone=tintFabric,white='#f6f1e7'
  const D=(rows)=>rows.map(([y,w,d,x,z,shade])=>[y,w,d*depth,x,z,shade])
  const coats=[mid,outer].filter(Boolean)
  const padded=outer?.style==='down'
  const jacket=outer?.style
  const hood=upper==='hoodie'||mid?.style==='hoodie'||jacket==='windbreaker'
  const sleeveRow=outer||mid||top
  const sleeves=coats.length||!['tee','tank','polo','dress','blouse'].includes(upper)
  const tank=upper==='tank'&&!coats.length
  const amount=trouserFit>0?2.16*trouserFit:trouserFit*1.44
  const legSplay=10.4*hips+1.94+Math.max(0,amount)*.38

  function footwear(s,x) {
    const {color:c,style}=shoes
    const sporty=['shoe','sneaker'].includes(style), sandal=style==='sandal'
    const boot=['boot','highboot'].includes(style)
    const sole=sporty || sandal ? '#f0eee7' : tone(c,.36)
    const shoeW=5.96
    const at=(z)=>x+s*z*.105
    const foot=(rows) => loft(c,rows.map(([y,w,d,z,a]) => [y,w,d,at(z),z,a]),{round:.78})
    mesh.material(0)
    loft(sole,[[.25,shoeW-.6,12.2,at(5),5,.63],[.76,shoeW+.27,13.2,at(5),5,.88],
      [sporty ? 3.49 : 2.45,shoeW+.31,13.3,at(5),5],[sporty ? 4.12 : 2.7,shoeW-.12,12.9,at(5),5]],{round:.78})
    mesh.material(sporty?1:4)
    foot([[2.05,shoeW,13,5,.88],[4.3,shoeW,12.9,5],[6.3,shoeW-.35,12.4,4.7],
      [7.6,shoeW-.68,10.05,2.7],[10.6,5.9,7.85,.85,.85],[12.25,5.7,6.6,.15,.65]])
    if (boot) {
      const high=style==='highboot' ? 39 : 18
      foot([[8,6.12,8.5,1],[13,6.61,7.48,0,.92],[high-1,7.48,8.02,0],[high,7.44,8.01,0,.76]])
    }
    mesh.material(0)
    if (sporty || boot) {
      for (let k=0;k<4;k++) {
        const y=8.04+k*1.11, z=12.9-k*1.78
        strand(sporty?white:tone(c,.4),[[at(z)-2.9,y-.89,z-.15],[at(z),y,z],[at(z)+2.9,y-.89,z-.15]],.34,4,5)
      }
      strand(tone(c,.58),[[at(-1)+s*5.94,6,-1],[at(2)+s*6.01,7.4,2],
        [at(7)+s*5.94,5.66,7]],.47,6)
    }
    if (sandal) for (const z of [8,13]) oval(tone(c,.62),at(z),z>9?6.85:8.45,z,6.48,.93,1.66)
  }

  const tailored=!skirt&&trouserPattern(mesh,person,bottom,trouserFit,photoPanel('bottom'),fabricKind(bottom),shoes.style)
  for (const s of [-1,1]) {
    const x=legSplay,high=shoes.style==='highboot'
    const thigh=9.38*hips+amount*.53,leg=lower==='jogger'?5.53:7.02+amount
    const short=lower==='shorts',cutoff=skirt?72:short?57-trouserFit*4:high?36:shoes.style==='boot'?16.9:lower==='jogger'?12:11-trouserFit
    const c=bottom.color
    footwear(s,s*x)
    if (short||skirt) {
      mesh.material(5)
      const calf=[[9,3.98,4.52,s*x],[18,4.24,4.57,s*x],[27,5.67,6.37,s*(x-.57),-1],
        [35,6.28,7.14,s*(x-.9),-1.42],[42,5.63,6.41,s*(x-1.31),-.28],
        [47,5.76,6.7,s*(x-1.5),.72],[51,6.20,7.37,s*(x-1.55),.64],
        [63,7.86*hips,8.5,s*(x-1.87)],[80,9*hips,9.81,s*8*hips]]
      if(!legPattern(mesh,person,s,high))loft(skin,D(high?[[37,5.5,5.61,s*x],...calf.slice(4)]:calf),{n:26})
      if(shoes.style!=='sandal'&&!high) loft(white,[[10,4.94,5.59,s*x],[16,5.09,5.8,s*x],
        [16.8,5.17,5.82,s*x,0,.81]],{kind:3})
    }
    if(skirt||tailored)continue
    const end=short?thigh+.81:high?6.29:shoes.style==='boot'?Math.min(leg,6.52):leg
    const center=short?x-1.45:x
    const z=short?10.3:high?6.9:shoes.style==='boot'?Math.min(leg+.92,7.3/depth):leg+.92
    const sections=[[cutoff,end,z,s*center,0,.82],[cutoff+.89,end+.12,z+.14,s*center],
      [cutoff+1.28,end-.14,z-.06,s*center,0,.85]]
    if(!short) {
      if(!high) sections.push([cutoff+4,leg+.8,leg+1.55,s*x,.32],[cutoff+7,leg+.31,leg+.83,s*x],
        [30,leg+.64,leg+1.28,s*(x-.55),-1.15])
      sections.push([44,7.14+amount*.78,8.07+amount*.72,s*(x-1.47),.51],
        [48,7.18+amount*.73,8.19+amount*.68,s*(x-1.53),.61,.91])
    }
    sections.push([64,thigh+.09,10.06+amount*.6,s*9.87*hips],[76,thigh+.27,10.88+amount*.55,s*9.41*hips],
      [81,thigh+.35,11.81,s*9.45*hips,-.41,.94],[84,(hip+.96)/2,12.25,s*9.12*hips,-.42],
      [87,(hip+.97)/2,12.31,s*9*hips,-.24],[93,hip/2,12.07,s*8*hips],[98,(waist+.42)/2,11.29,s*waist/2])
    mesh.material(fabricKind(bottom))
    const taper=lower==='pants' ? .56:1
    loft(c,D(sections),{print:photoPanel('bottom'),fabric:.15*taper,n:32,joinLeg:s,bend:(y,a,sn,co)=>{
      const ripple=(h,w,rate,bias)=>Math.sin((y-h)*rate+sn*bias*s)*gaussFit((y-h)/w)
      const knee=ripple(46,6,1.08,-3.3)*(.37-.21*co)
      const foot=ripple(16,6,1.17,2.4)*.33
      const lap=ripple(76,6,.86,3.38)*.36
      const inner=gaussFit((y-77)/10)*Math.max(0,-sn*s)
      const seam=sn*s>0?gaussFit(co*13):0
      const crease=lower==='pants'?gaussFit(sn*11)*.4:0
      return [(knee+foot+lap)*taper+crease-.11*seam,.16*sn,1-.34*inner-.26*seam]
    }})
  }
  if(skirt) {
    const bottomY=dress?48-(top.hemPreview||0):57,c=dress?top.color:bottom.color
    const spread=6.2+amount*1.7
    mesh.material(fabricKind(dress?top:bottom))
    loft(c,D([[bottomY,hip+spread,16.9],[bottomY+1,hip+spread,17.1],[bottomY+1.4,hip+spread-.2,16.82,0,0,.91],
      [73,hip+2.55,14.4],[86,pelvis,13.12],[94,waist+1.39,11.9],[100,waist+.62,11.1,0,0,.7]]),
      {print:photoPanel(dress?'top':'bottom'),panelV:dress?v=>v*.515:null,n:60,fabric:.79,bend:(y,a,sn,co,t,v)=>[1.13*Math.cos(12*a+.046*y)*(1-v),.45*Math.sin(6*a)]})
  } else if(!tailored) {
    const c=bottom.color
    mesh.material(fabricKind(bottom))
    strand(tone(c,.56),[[0,81,11.41*depth],[0,85,11.99*depth],[0,91,12.22*depth],
      [0,95,11.92*depth]],.19,13,6,0)
    for(const s of [-1,1]) {
      const stitch=tone(c,lower==='jeans'?1.83:1.26)
      // Follow the curved waistband instead of leaving straight pocket
      // edges suspended in front of slim or shallow jeans.
      const along=(y,angle,w,d,z)=>[s*(w*Math.sin(angle)-.07),y,z+(d*depth+.10)*Math.cos(angle)]
      strand(stitch,[along(93,.56,hip,12.07,0),along(90,.73,hip+.48,12.2,-.12),
        along(87,.91,hip+.97,12.31,-.24),along(84,1.10,hip+.96,12.25,-.42)],.14,12,5,0)
      if(lower==='jeans')strand(stitch,[along(88,2.81,hip+.87,12.28,-.2),
        [s*6.86*hips,79,-11.61*depth],[s*10.4*hips,77,-11.45*depth],
        [s*14.1*hips,79,-10*depth],along(83,2.32,hip+1,12.12,-.41),
        along(88,2.28,hip+.87,12.28,-.2)],.13,16,5,0)
    }
  }

  mesh.material(5)
  loft(skin,[[138,5.16,4.52,0,-.61,.62],[144,5.89,5,0,-.75,.71],
    [148,6.22,5.93,0,-.86,.8],[152,5.47,5.76,0,-1.03,.86],
    [156,5.22,5.51,0,-1.19,.57],[160,5.61,5.57,0,-1.16,.5],[163,5.32,5.16,0,-1.03,.44]],{n:30})

  const hem=dress?94:91-fit*4-(top.hemPreview||0)
  const shoulderSpan=(tank?15.7:19.2)*shoulder+.68*volume
  const hemWidth=Math.max(pelvis+.62,waist+1.26)+Math.max(0,volume*.87)
  const shirtWidth=chest+1.24+volume
  const drapeWaist=waist+1.94+volume
  const layerRows=[
    [hem,hemWidth,14.18+Math.max(0,volume*.43),0,0,.81],
    [hem+1.31,hemWidth+.11,14.36+Math.max(0,volume*.43)],
    [hem+2.35,hemWidth-.08,14.07+Math.max(0,volume*.43)],
    [104,Math.max(drapeWaist,waist+1.22),12.71+volume*.51],
    [113,drapeWaist+.42,12.33+volume*.59],
    [125,shirtWidth,13.07+volume*.48],
    [134,shirtWidth+.26,12.81+volume*.47],
    [140,shoulderSpan+.54,11.86+volume*.29],
    [144,shoulderSpan-.52,10.15+volume*.27],
    [147,13.05,8.29,0,0,.88],
    [149,7.44,6.99,0,0,.71],
  ]
  const gapFor=(y,formal,opening)=>{
    if(!opening)return .025
    return formal ? .19+.29*gaussFit((y-135)/12):.39+.054*Math.sin((y-91)/12)
  }
  const collar=['shirt','polo','blouse'].includes(upper)
  const lapel=coats[0]?.style
  const formalLapel=['coat','blazer','cardigan'].includes(lapel)
  const collarRoom=y=>collar?.37*gaussFit((y-147)/6):0
  const fabric=fabricKind(top)
  const drape=fabric===4?.51:fabric===3?.81:1
  const clothBend=(y,a,sn,co,t,v)=>{
    const tuck=.53*Math.sin(.82*t+4.62*sn+1.22*co)*gaussFit((t-8-4*sn)/9)
    const arm=.46*Math.sin(.66*y-3.1*Math.abs(sn)+3*co)*gaussFit((y-131)/7)*Math.abs(sn)
    const diagonal=.29*Math.sin(.51*y-6.1*sn)*gaussFit((y-114)/14)
    const border=Math.sin(gapFor(y,formalLapel,true)+collarRoom(y))
    const underCoat=coats.length&&co>0?.41*gaussFit((Math.abs(sn)-border)/.185):0
    const shadow=1-underCoat-.23*gaussFit((y-135)/10)*sn**6-.32*gaussFit((y-148)/4)
    return [(tuck+arm+diagonal)*(1+fit*.22)*drape,-.35*Math.cos(2*a)*(1-v),Math.max(.32,shadow)]
  }
  mesh.material(fabric)
  const shirt=top.color
  const handReach=Math.max(pelvis+6.6,shirtWidth+5.25,18.41*shoulder+volume*.46+6.59)
  const fitted=!coats.length&&shirtPattern(mesh,person,top,fit,photoPanel('top'),fabric,handReach)
  if(fitted&&upper==='tee'){
    loft(tone(shirt,.81),[[147.14,8.49,7.85,0,-.8,.82],[147.55,8.41,7.81,0,-.8],
      [149.32,7.41,7.17,0,-.82],[149.45,5.66,5.47,0,-.84,.77]],
      {n:36,kind:3,print:photoPanel('top'),trim:true,fabric:.024,bend:(_y,_a,_s,c)=>[.08,-2.62*c]})
  }
  if(!fitted){
    loft(shirt,D(layerRows),{n:48,print:photoPanel('top'),panelV:dress?v=>.46+v*.54:null,fabric:.37+fit*.11,bend:clothBend})
    const knit=['jumper','knit','cardigan'].includes(upper)
    loft(tone(shirt,.83),D([[147.19,10.7,8.52,0,0,.76],[148.61,8.22,7.58],
      [knit?151.43:149.61,7.18,7.06],[knit?151.71:150,6.16,6.02,0,0,.73]]),{n:32})
    if(knit||upper==='sweat'||upper==='hoodie'){
      loft(tone(shirt,.79),D([[hem-.36,hemWidth+.69,layerRows[0][2]+.79],
        [hem+3.68,hemWidth+.4,layerRows[0][2]+.52]]),{kind:3,n:36})
    }
    if((collar||upper==='cardigan')&&(!coats.length||person.fastening!==1)) {
      const midY=upper==='polo'?133:hem+1.5
      const front=layerRows.filter(r=>r[0]>=midY-1).map(([y,,d])=>[0,y,(d+.16)*depth])
      strand(tone(shirt,.89),front,.54,24,7)
      for(let y=midY+2;y<145;y+=7.16) {
        const i=layerRows.findIndex(r=>r[0]>=y)
        const [a,,d]=layerRows[i-1],[b,,e]=layerRows[i]
        oval(tone(shirt,.46),0,y,(d+(e-d)*(y-a)/(b-a)+.43)*depth,.49,.49,.41,0,10,7)
      }
      for(const s of [-1,1]) loft(tone(shirt,1.08),D([[139.71,.12,.19,s*6.49,12.87],
        [144,3.54,.99,s*5.61,10.83],[148,4.44,1.68,s*5.35,8.19],[150.17,2.38,1.54,s*5.07,6.25]]),{n:14})
    }
    if(upper==='hoodie'&&!photoPanel('top')&&!coats.length){
      const shift=Math.max(0,volume*.35)
      loft(tone(shirt,.94),D([[hem+5,12.8,2.88,0,12.3+shift],[hem+6,13,3.04,0,12.31+shift],
        [hem+11,12.37,2.87,0,12.05+shift],[hem+18,7.52,2.34,0,11.65+shift]]),{n:25,round:.42})
      for(const s of [-1,1])strand(tone(shirt,.64),[[s*7.51,hem+17,13*depth],[s*9.7,hem+12,14*depth],
        [s*12.32,hem+9,13*depth]],.38,6)
    }
  }

  // Every shell follows the preceding envelope, including its ease and hem.
  // Covered sleeves are omitted. Wide fits can never shrink a subsequent shell.
  let extraWidth=0,extraDepth=0,previousHem=hem
  const outerShapes=[]
  for(const layer of coats){
    const kind=layer.style,c=layer.color,puff=kind==='down'
    const formal=['blazer','coat','cardigan'].includes(kind)
    const cut=garmentCut(layer,person)
    const shellY=(kind==='coat'?63:Math.min(previousHem-2,kind==='blazer'?84:89)-cut*2)-(layer.hemPreview||0)
    extraWidth+=(puff?3.7:1.88)+(cut>0?cut*1.72:cut*.52)
    extraDepth+=(puff?3.52:1.83)+(cut>0?cut*1.37:cut*.24)
    const pullover=['hoodie','sweat','knit','jumper'].includes(kind)
    const opening=!pullover&&(person.fastening!==1 || layer!==coats.at(-1))
    const gap=y=>Math.min(.94,gapFor(y,formal,opening)+(opening?collarRoom(y)+(extraWidth>3.75?.12:0):0))
    const shell=[]
    const reach=hemWidth+extraWidth+(kind==='coat'?1.3:0)
    const hemD=layerRows[0][2]+extraDepth+(kind==='coat'?1:0)
    shell.push([shellY,reach,hemD,0,0,.71],[shellY+1.14,reach+.07,hemD+.12])
    if(kind==='coat') shell.push([79,reach-.55,hemD-.43])
    for(const [y,w,d] of layerRows){
      if(y<=shell.at(-1)[0]+.37)continue
      const k=y>144 ? .92:1
      shell.push([y,w+extraWidth*k,d+extraDepth*k])
    }
    const ridge=(y)=>puff?Math.sin((y-shellY)*.76)*.56:0
    const exposed=layer===coats.at(-1)
    const stiffness=fabricKind(layer)===4?.58:formal?.79:1
    const crease=(y,a,sn,co,t,v)=>{
      const [warp,dy,shade]=clothBend(y,a,sn,co,t,v)
      const ribs=ridge(y)
      const edge=opening&&co>0?gaussFit((Math.abs(sn)-Math.sin(gap(y)))/.103):0
      const armpit=gaussFit((y-127)/12)*Math.abs(sn)**6
      const light=exposed?1-.19*armpit-.14*gaussFit((y-148)/4):shade
      return [warp*.47*stiffness+ribs,dy*.4,light*(1+.20*ribs-.23*edge)]
    }
    mesh.material(fabricKind(layer))
    loft(c,D(shell),{print:photoPanel(layer===mid?'mid':'outer'),gap:pullover?0:gap,n:52,fabric:puff ? .12:.17,bend:crease})
    if(kind==='jacket'||pullover) {
      const band=[shellY-.18,shellY+1,shellY+3.89].map((y,i)=>
        [y,reach+(i?.74:.38),hemD+(i?.85:.41),0,0,i?.92:.72])
      loft(tone(c,.73),D(band),{n:48,gap:pullover?0:gap,kind:3})
      if(!pullover)loft(tone(c,.76),D([[146.62,13.7+extraWidth,8.75+extraDepth],[149.5,10.23,9.14],
        [151.16,8.58,8.47],[151.32,7.81,7.66,0,0,.7]]),{gap:y=>gap(y)+.008*(151-y),n:41,kind:3})
    }
    // Hem thickness and piping, pocket welts, lapels and fasteners.
    for(const s of [-1,1]) {
      if(pullover)break
      const rim=shell.map(([y,w,d])=>[s*(w+ridge(y))*Math.sin(gap(y)),y,(d+ridge(y))*Math.cos(gap(y))*depth])
      strand(tone(c,.57),rim,puff ? .69:.39,34,6)
      const zip=rim.map(([x,y,z])=>[x+s*.43,y,z+.18])
      strand(tone(c,1.25),zip,.14,34,5)
      const at=(y,u,offset=0)=>{
        const i=shell.findIndex(r=>r[0]>=y)
        const [a,w,d]=shell[Math.max(0,i-1)], [b,x,z]=shell[Math.max(0,i)]
        const f=(y-a)/((b-a)||1)
        return [s*(w+(x-w)*f+ridge(y))*Math.sin(u),y,((d+(z-d)*f+ridge(y))*Math.cos(u)+offset)*depth]
      }
      if(formal){
        const path=[114,123,136,140.6,142,146,148].map((y,i)=>{
          const w=[.13,.63,1.26,.98,.44,.74,.38][i]
          return [...at(y,gap(y)+.107*w,.49),w]
        })
        strand(tone(c,1.18),path,1.91,23,9)
        for(const y of [102,111,120]) oval(tone(c,.40),...at(y,gap(y)+.12,.62),.65,.67,.61,0,11,7)
      }
      const pocket=kind==='coat'?94:103
      const edge=[at(pocket+5,1.06,.4),at(pocket+.9,.87,.51),at(pocket-2,.67,.48)]
      strand(tone(c,.5),edge,.51,9)
      strand(tone(c,1.17),edge.map(([x,y,z])=>[x,y-.6,z+.21]),.29,8)
    }
    if(!opening&&!pullover) {
      const closure=shell.map(([y,,d])=>[0,y,depth*(d+ridge(y)+.15)])
      strand(tone(c,.74),closure,1.06,36,9)
    }
    outerShapes.push({shellY,opening,width:extraWidth,depth:extraDepth})
    previousHem=shellY
  }
  if(hood){
    const c=jacket==='windbreaker'?outer.color:mid?.style==='hoodie'?mid.color:shirt
    mesh.material(fabricKind(mid||top))
    oval(c,0,143,-(9+extraDepth)*depth,15.46,10.27,8.43,0,22)
    for(const s of [-1,1]){
      oval(c,s*9.41,147.88,2.5,6.26,4.14,9.98,s*.29,17)
      if(!outer)strand(white,[[s*6.3,146.8,11.7*depth],[s*5.1,140,12.71*depth],
        [s*4.05,133,13.95*depth],[s*4.73,127+s,13.48*depth]],.23,11,6)
    }
  }

  const sleeveFit=garmentCut(sleeveRow,person)
  const arm=person.arms/100
  for(const s of [-1,1]){
    const shoulderX=18.41*shoulder+volume*.46+extraWidth*.46
    const reach=Math.max(pelvis+6.6,shirtWidth+5.25,shoulderX+6.59)+extraWidth*.88
    const ax=y=>s*(reach-(reach-shoulderX)*Math.max(0,Math.min(1,(y-88)/51)))
    const az=y=>y>113?-1.49+(y-113)*.046:-1.49+(113-y)*.205
    const x=s*reach
    mesh.material(5)
    const cuff=(sleeves?88-1.6*sleeveFit:121-sleeveFit*4)-(sleeveRow.sleevePreview||0)
    const cap=tank?146:sleeves?Math.max(96,cuff+7):fitted?139:Math.min(139,cuff+10)
    if(!armPattern(mesh,person,s,reach,cap,shoulderX-18.41)){
      const hand=[[80.1,1.64,3.54,x,5.3,.81],[82.27,2.1,4.13,x,5.1],
        [85.21,2.51,4.16,x,4.74],[87.82,2.35,3.31,x,4.26],[90.18,2.51,3.42,x,3.55,.94]]
      if(!sleeves)hand.push(...[[95,3.06,3.72],[104,4.37,4.53],[111,4.08,4.42],
        [120,4.77,5.25],[132,5.29,5.66],[139,5.37,5.94],[142,3.72,4.13],[143.81,1.91,2.51]]
        .map(([y,r,d])=>[y,r*arm,d*arm,ax(y),az(y),y>122&&!tank ? .78:1]))
      else hand.push([93,3.03,3.86,x,2.84,.74])
      loft(skin,hand,{n:18})
      for(let i=0;i<4;i++){
        const len=[6.57,7.36,6.91,5.39][i],z=8.08-i*1.78
        strand(skin,[[x,82.04,z,1.26],[x+s*.21,80.1-len*.41,z+.36,1.01],
          [x-s*.31,80.1-len*.75,z+.48,.91],[x-s*1.16,80.1-len,z+.69,.55]],1.03,8,7)
        oval(skin,x-s*1.04,80.14-len,z+.65,.71,.73,.75,0,8)
      }
      strand(skin,[[x-s*1.45,86.51,6.67,1.37],[x-s*2.39,83.17,8.48,1.12],
        [x-s*2.44,79.48,10.17,.73]],1.37,9,7)
    }
    if(tank||fitted)continue
    const c=sleeveRow.color
    const add=(padded?1.87:coats.length ? .75:0)+coats.length*.33
    const topW=6.85*arm+add+Math.max(volume*.54,sleeveFit*.98)
    const w=Math.max(sleeves?3.92:5.8,(sleeves?4.25:6.42)*arm+add*.72+sleeveFit*.81)
    const rows=[[cuff,w,w+.56],[cuff+1,w+.16,w+.62],[cuff+2.86,w+.08,w+.59]]
    if(sleeves)rows.push([cuff+5.66,w+1.31,w+1.92],[104,topW-.56,topW+.07],
      [111,topW-.83,topW-.27],[113,topW-.66,topW-.07])
    rows.push([Math.max(130,cuff+3.9),topW,topW+.72],[137,topW+.13,topW+1],
      [141,topW-.38,topW+.51],[143.45,topW-1.89,topW-1.25],[144.72+add*.41,2.78,3.62],
      [145+add*.41,.6,1.5])
    const material=fabricKind(sleeveRow)
    mesh.material(material)
    loft(c,rows.map(([y,r,d])=>[y,r,d*(.63+.37*depth),ax(y),az(y),y===cuff ? .8:1]),{
      n:32,fabric:.15,sleeve:s,print:photoPanel(outer?'outer':mid?'mid':'top'),bend:(y,a,sn,co,t)=>{
        const elbow=gaussFit((y-112)/8.65)*Math.sin(y*1.31+sn*s*2.84)*(.45+.12*co)
        const ripple=padded ? .34*Math.sin(t*.71+.31*sn):0
        const gather=gaussFit((t-6.3)/4)*Math.sin(1.61*t+sn*3.1)*.42
        const fold=(elbow+gather)*(material===4?.43:1+sleeveFit*.15)
        return [fold+ripple,.33*sn*s,1-.42*Math.max(0,-sn*s)*gaussFit((y-123)/21)+.16*ripple+.13*gather]
      }})
    const end=cuff+(sleeves?3.7:1.04)
    loft(tone(c,.85),[[cuff-.23,w+.53,(w+1.19)*(.63+.37*depth),ax(cuff),az(cuff)],
      [end,w+.69,(w+1.34)*(.63+.37*depth),ax(end),az(end)]],{n:25,kind:material===2?2:3,trim:true,sleeve:s,print:photoPanel(outer?'outer':mid?'mid':'top')})
  }
  if (scarf) {
    mesh.material(3)
    const c=scarf.color
    // Bring the end under the loop at the neckline and follow the chest.
    const tuck=extraDepth*.71
    loft(c,D([[142,9.94,11.18,0,2+tuck,.62],[144.6,13.68,12.18,0,2+tuck],
      [146.72,13.09,11.48,0,1.8+tuck,.74],[148.31,13.24,11.97,0,1.69+tuck],
      [150.68,11.82,10.51,0,1.56,.91],[151.25,8.48,8.16,0,1,.69]]),
      {n:32,bend:(y,a,sn,co)=>[.27*Math.sin(5*a),1.26*sn-1.09*co]})
    const tail=[[115,3.66,1.14,7.66,15.8,.72],[116,3.69,1.22,7.54,15.89],
      [124,3.91,1.29,6.45,16.68],[133,3.73,1.56,6.21,16.5],[141,3.34,1.54,5.25,14.22,.84],
      [146,2.77,1.72,4.81,11.65,.58]]
    loft(c,tail.map(([y,w,d,x,z,shade])=>[y,w,d*depth,x,(z+extraDepth)*depth,shade]),
      {n:20,bend:(y,a,sn,co)=>[.42*co*Math.sin(6*sn+y*.1),1.21*sn,.91+.09*Math.sin(6*sn+y*.1)]})
  }
  if (bag) {
    mesh.material(4)
    const c=bag.color, x=hip-3.1, d=(14.87+extraDepth)*depth
    strand(tone(c,.64),[[-16,144,-5],[-16,144.1,5],[-10,135,d],[0,123,d+1.91],[4,119,d+1.62],[x,102,d-.53]],1.15,15)
    strand(tone(c,.64),[[-16,144,-5],[-12,140,-d*.86],[-3,126,-d*1.14],[7,111,-d*1.07],[x,98,-d*.68],[x,101,d]],1.15,17)
    loft(c,[[86,7,2.1,x,d],[87,9.8,3.9,x,d],[101,10.2,3.91,x,d],[103,9.12,3.44,x,d]],{round:.39})
    loft(tone(c,1.13),[[95,9.8,4.62,x,d],[102,10.31,4.72,x,d],[103.2,8.86,3.88,x,d]],{round:.41})
    oval('#e3bb79',x,95,d+4.62,1.42,1.47,.5)
  }
  makePortrait(mesh,person,head)
  return {...mesh.geometry(),outerShapes}
}
