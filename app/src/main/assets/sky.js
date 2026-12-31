import { binary } from './resources.js'
let lib
export function loadThree() {
  return lib ??= threeLib()
}
async function threeLib() {
  const data = await binary('three.js')
  const url = URL.createObjectURL(new Blob([data], { type: 'text/javascript' }))
  try {
    return await import(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}
// Rounded isosurface made from overlapping lobes. Vertex colours provide soft occlusion below the cloud.
const clouds = new Map()
function makeCloud(T, storm) {
  if (clouds.has(storm)) return clouds.get(storm).clone()
  const geo = new T.SphereGeometry(1, 88, 52)
  const p = geo.attributes.position,
    colors = []
  const lobes = [
    [-0.86, 0, 0, 0.62],
    [-0.28, 0.17, 0.1, 0.76],
    [0.28, 0.39, -0.06, 0.87],
    [0.93, -0.03, 0.02, 0.56],
    [0.28, -0.04, 0.39, 0.58],
    [-0.32, -0.06, -0.37, 0.57],
  ]
  function field(x, y, z) {
    let d = 10
    for (const [a, b, c, r] of lobes) {
      const f = Math.hypot(x - a, y - b, z - c) - r
      const h = Math.max(0, 0.15 - Math.abs(d - f))
      d = Math.min(f, d) - (h * h) / 0.6
    }
    return d
  }
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k) * 1.6,
      y = p.getY(k),
      z = p.getZ(k)
    let a = 0,
      b = 2
    for (let n = 0; n < 12; n++) {
      const m = (a + b) / 2
      if (field(m * x, m * y, m * z) > 0) b = m
      else a = m
    }
    p.setXYZ(k, x * a, y * a, z * a)
    const c = new T.Color(storm ? 0x7384a5 : 0xb6cbf2).lerp(
      new T.Color(storm ? 0xd4e1f3 : 0xffffff),
      Math.min(1, Math.max(0, y * a + 0.57)),
    )
    colors.push(c.r, c.g, c.b)
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  clouds.set(storm, geo)
  return geo.clone()
}
function compose(T, kind) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-2.2, 2.2, 1.7, -1.7, 0.1, 30)
  camera.position.set(0, 0.16, 9)
  camera.lookAt(0, 0, 0)
  scene.add(new T.HemisphereLight(0xfffcfb, 0xb7c9f5, 1.75))
  const light = new T.DirectionalLight(0xfff7e6, 2.08)
  light.position.set(-4, 7, 5)
  scene.add(light)
  const rim = new T.DirectionalLight(0xb7d4ff, 1.36)
  rim.position.set(3, 3, -4)
  scene.add(rim)
  const wet = ['snow', 'rain', 'storm'].includes(kind),
    night = kind.startsWith('night'),
    clear = ['sun', 'night'].includes(kind)
  const sun = new T.Group(),
    cloud = new T.Group(),
    particles = []
  const group = new T.Group()
  group.add(sun, cloud)
  scene.add(group)
  const mat = (color, roughness = 0.45) => new T.MeshStandardMaterial({ color, roughness })
  function mesh(g, m, parent, x = 0, y = 0, z = 0) {
    const obj = new T.Mesh(g, m)
    obj.position.set(x, y, z)
    parent.add(obj)
    return obj
  }
  if (clear || kind === 'part' || night) {
    sun.position.set(clear ? 0 : -0.6, clear ? 0 : 0.46, -0.8)
    const ball = mat(night ? 0xf9edc9 : 0xffae24, 0.36)
    ball.emissive = new T.Color(night ? 0x211c13 : 0x682500)
    mesh(new T.SphereGeometry(0.83, 48, 32), ball, sun)
    if (!night) {
      const ray = new T.CapsuleGeometry(0.085, 0.18, 6, 10),
        gold = mat(0xffbd36)
      for (let k = 0; k < 11; k++) {
        const a = (k * Math.PI * 2) / 11
        mesh(ray, gold, sun, 1.13 * Math.sin(a), 1.13 * Math.cos(a)).rotation.z = -a
      }
    } else {
      for (const [x, y, r] of [
        [-0.27, 0.32, 0.16],
        [0.27, -0.23, 0.12],
        [-0.26, -0.32, 0.08],
      ]) {
        const crater = mesh(new T.SphereGeometry(r, 20, 12), mat(0xdac79e), sun, x, y, 0.72)
        crater.scale.z = 0.45
      }
      for (let n = 0; n < 8; n++)
        mesh(
          new T.OctahedronGeometry(n % 2 ? 0.052 : 0.09),
          mat(0xfffadd),
          group,
          Math.cos(n * 4) * 1.55,
          Math.sin(n * 4) * 1.25,
          0,
        ).scale.y = 1.6
    }
    sun.scale.setScalar(clear ? 1.08 : 0.83)
  }
  if (!clear) {
    const main = mesh(
      makeCloud(T, wet),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }),
      cloud,
    )
    cloud.position.x = kind === 'part' || night ? 0.32 : 0
    main.scale.setScalar(kind === 'part' || night ? 0.92 : 1.04)
  }
  const drop = kind === 'snow' ? new T.SphereGeometry(0.082, 10, 8) : new T.CapsuleGeometry(0.047, 0.23, 5, 7)
  const water = mat(kind === 'snow' ? 0xffffff : 0x387de4)
  if (wet)
    for (let n = 0; n < 13; n++) {
      const obj = mesh(drop, water, group, ((n % 5) - 2) * 0.49, 0, Math.sin(n * 2) * 0.46)
      obj.rotation.z = -0.27
      particles.push(obj)
    }
  if (kind === 'storm') {
    const shape = new T.Shape()
    shape.moveTo(0.11, 0.18)
    for (const [x, y] of [
      [-0.33, -0.6],
      [-0.02, -0.6],
      [-0.16, -1.26],
      [0.44, -0.29],
      [0.1, -0.29],
      [0.32, 0.18],
    ])
      shape.lineTo(x, y)
    mesh(
      new T.ExtrudeGeometry(shape, { depth: 0.07, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 3 }),
      mat(0xffbe28),
      group,
      0,
      0,
      0.84,
    )
  }
  return {
    scene,
    camera,
    move(t, speed) {
      sun.rotation.z = t * 0.12
      cloud.position.y = (wet ? 0.17 : kind === 'part' || night ? -0.53 : -0.21) + Math.sin(t * 1.5) * 0.064
      cloud.rotation.y = Math.sin(t * 0.8) * 0.16
      group.rotation.y = Math.cos(t * 0.55) * 0.13
      for (let k = 0; k < particles.length; k++) {
        const o = particles[k],
          v = (k * 0.392 + t * (kind === 'snow' ? 0.52 : 1.14) * speed) % 1
        o.position.y = -0.19 - v * 1.35
        o.position.x = ((k % 5) - 2) * 0.46 + (kind === 'snow' ? Math.sin(t * 2 + k) * 0.15 : -v * 0.42)
        o.scale.setScalar(Math.sin(Math.PI * v) * 0.89)
      }
    },
  }
}
// One reusable WebGL context per visible slot, even across many tab changes.
export function makeStage(create, width, height) {
  let renderer,
    current,
    generation = 0
  return async function show(element, kind, wind = 0) {
    const token = ++generation
    current?.()
    current = null
    if (!element) return
    try {
      const T = await loadThree()
      if (token !== generation || !element.isConnected) return
      if (!renderer) {
        const c = document.createElement('canvas')
        if (!c.getContext('webgl2', { alpha: true, antialias: true })) return
        renderer = new T.WebGLRenderer({ canvas: c, alpha: true, antialias: true })
        renderer.setSize(width, height, false)
      }
      const { scene, camera, move } = create(T, kind)
      const canvas = renderer.domElement
      element.replaceChildren(canvas)
      const reduce = matchMedia('(prefers-reduced-motion: reduce)')
      let frame = 0,
        visible = true,
        last = 0,
        elapsed = 0
      function draw() {
        move(elapsed / 1000, 1 + Math.min(1, wind / 16))
        renderer.render(scene, camera)
      }
      function tick(ms) {
        if (!element.isConnected || token !== generation) return
        if (ms - last >= 15) {
          elapsed += Math.min(48, ms - last)
          draw()
          last = ms
        }
        frame = requestAnimationFrame(tick)
      }
      function resume() {
        cancelAnimationFrame(frame)
        if (!element.isConnected || token !== generation || !visible || document.hidden) return
        if (document.getElementById('fitting')?.open) return
        if (!element.closest('dialog') && document.querySelector('dialog[open]')) return
        last = performance.now()
        draw()
        if (!reduce.matches) frame = requestAnimationFrame(tick)
      }
      const observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting
        resume()
      })
      const dialogs = new MutationObserver(resume)
      dialogs.observe(document.querySelector('#sheet'), { attributes: true, attributeFilter: ['open'] })
      observer.observe(element)
      reduce.addEventListener('change', resume)
      document.addEventListener('visibilitychange', resume)
      document.addEventListener('fitting-state', resume)
      resume()
      current = () => {
        cancelAnimationFrame(frame)
        observer.disconnect()
        dialogs.disconnect()
        document.removeEventListener('visibilitychange', resume)
        document.removeEventListener('fitting-state', resume)
        reduce.removeEventListener('change', resume)
        scene.traverse((o) => {
          o.geometry?.dispose()
          o.material?.dispose()
        })
      }
    } catch (e) {
      console.warn('Используется статический значок', e.message)
    }
  }
}
export const showSky = makeStage(compose, 400, 310)
