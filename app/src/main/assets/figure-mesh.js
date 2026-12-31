// Coordinates are in approximate centimetres. +Z points towards the viewer.
// Batch all coloured surfaces together. A printed garment adds just one draw.
export function figureMesh(T, height) {
  const pos = [], rgb = [], uv = [], indices = [], printed = []
  const colours = new Map()
  const tau = Math.PI * 2
  function vertex(x,y,z,colour,light,u=0,v=0) {
    if (!colours.has(colour)) colours.set(colour,new T.Color(colour))
    const { r,g,b } = colours.get(colour)
    // Keep head and shoe dimensions while adjusting the proportions of the body.
    const delta = (height-180) * Math.max(0,Math.min(1,(y-8)/138))
    pos.push(x,y+delta,z)
    rgb.push(r*light,g*light,b*light)
    uv.push(u,v)
  }
  function connect(start,count,segments,wrap,target) {
    const end = wrap ? segments : segments-1
    for (let k=1;k<count;k++) {
      const row = start + (k-1)*segments
      for (let j=0;j<end;j++) {
        const a=row+j, b=row+(j+1)%segments
        target.push(a,b,a+segments, b,b+segments,a+segments)
      }
    }
  }

  // Ordered elliptical sections [height, half width, depth, centre x, centre z, shade].
  function loft(colour,rows,options={}) {
    const { n=20, gap=0, fabric=0, print=false, round=1 } = options
    const start = pos.length/3, wrap = !gap && !print
    const power = (x) => Math.sign(x)*Math.abs(x)**round
    const from = rows[0][0], span = rows.at(-1)[0]-from
    for (const [y,w,d,cx=0,cz=0,shade=1] of rows) {
      const angle = typeof gap === 'function' ? gap(y) : gap
      for (let k=0;k<n;k++) {
        const a = (print ? Math.PI : 0) + angle + (tau-2*angle)*k/(wrap ? n : n-1)
        const sy = Math.sin(a), co = Math.cos(a)
        const fold = fabric*(0.6*Math.cos(8*a+0.07*y) + 0.4*Math.sin(13*a-0.085*y))
        const x = cx + power(sy)*(w+fold), z = cz + power(co)*(d+fold)
        const u = k/(n-1)
        vertex(x,y,z,print ? 0xffffff : colour,shade*(1+fold*0.1),u,(y-from)/span)
      }
    }
    connect(start,rows.length,n,wrap,print ? printed : indices)
    // Closed ends also keep the mesh opaque at cuffs and hems.
    for (const end of [0,rows.length-1]) {
      const [y,,,x=0,z=0]=rows[end], first=start+end*n
      const center=pos.length/3
      vertex(x,y,z,colour,0.64)
      for (let k=0;k<(wrap ? n : n-1);k++) {
        const a=first+k,b=first+(k+1)%n
        const target = print ? printed : indices
        target.push(center,end?a:b,end?b:a)
      }
    }
  }

  function oval(colour,x,y,z,w,h,d,angle=0,n=12) {
    const start=pos.length/3, levels=Math.max(6,Math.ceil(n*0.65))
    const sin=Math.sin(angle), cos=Math.cos(angle)
    for (let j=0;j<=levels;j++) {
      const phi=Math.PI*(j/levels-0.5), r=Math.cos(phi)
      const dy=Math.sin(phi)*h
      for (let k=0;k<n;k++) {
        const a=tau*k/n, dx=w*r*Math.sin(a)
        vertex(x+dx*cos-dy*sin,y+dy*cos+dx*sin,z+d*r*Math.cos(a),colour,0.94+0.06*Math.sin(phi))
      }
    }
    connect(start,levels+1,n,true,indices)
  }

  // Smooth tapered strands, piping, shoelaces and seams along a 3D centreline.
  function strand(colour,points,width=0.25,segments=7,sides=7) {
    const start = pos.length/3
    const curve = new T.CatmullRomCurve3(points.map(([x,y,z]) => new T.Vector3(x,y,z)))
    const frames = curve.computeFrenetFrames(segments,false)
    for (let i=0;i<=segments;i++) {
      const f=i/segments, p=curve.getPointAt(f), t=f*(points.length-1)
      const k=Math.min(points.length-2,Math.floor(t))
      const r=width*((1-t+k)*(points[k][3]??1)+(t-k)*(points[k+1][3]??1))
      const m=frames.normals[i], b=frames.binormals[i]
      for (let j=0;j<sides;j++) {
        const a=tau*j/sides, u=Math.cos(a)*r, v=Math.sin(a)*r
        vertex(p.x+m.x*u+b.x*v,p.y+m.y*u+b.y*v,p.z+m.z*u+b.z*v,colour,1)
      }
    }
    connect(start,segments+1,sides,true,indices)
  }

  function geometry() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    g.setIndex(indices.concat(printed))
    g.computeVertexNormals()
    if (printed.length) {
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      g.addGroup(0,indices.length,0)
      g.addGroup(indices.length,printed.length,1)
    }
    return g
  }
  return { loft, oval, strand, geometry }
}
