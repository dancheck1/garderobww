import { makeStage } from './sky.js'

// Small still-life scenes rendered independently from the forecast.
function sculpture(T, kind) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-3, 3, 2, -2, 0.1, 30)
  camera.position.set(0, 0.15, 9)
  camera.lookAt(0, 0, 0)
  const body = new T.Group()
  scene.add(body, new T.HemisphereLight(0xfffcfa, 0xb4adf2, 1.9))
  for (const [x, y, z, c, intensity] of [
    [-4, 6, 3, 0xfffafa, 2.1],
    [3, 4, -3, 0xe2edff, 3],
    [-1, -3, 1, 0xc0adff, 0.4],
  ]) {
    const light = new T.DirectionalLight(c, intensity)
    light.position.set(x, y, z)
    scene.add(light)
  }
  const violet = 0x8c74ee,
    ice = 0x99deea,
    apricot = 0xffac78
  function solid(geometry, color, x, y, z, parent = body) {
    const m = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.09 }))
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }
  function ball(r, ...args) {
    return solid(new T.SphereGeometry(r, 28, 20), ...args)
  }
  function raised(shape, color, x, y, z, r = 0.08) {
    return solid(
      new T.ExtrudeGeometry(shape, {
        depth: 0.1,
        bevelSegments: 7,
        bevelThickness: r,
        bevelSize: r,
        curveSegments: 18,
      }),
      color,
      x,
      y,
      z,
    )
  }
  function star(x, y, z, s, color) {
    const shape = new T.Shape()
    shape.moveTo(0, 0.86)
    shape.quadraticCurveTo(0.12, 0.12, 0.8, 0)
    shape.quadraticCurveTo(0.12, -0.12, 0, -0.86)
    shape.quadraticCurveTo(-0.12, -0.12, -0.8, 0)
    shape.quadraticCurveTo(-0.12, 0.12, 0, 0.86)
    const m = raised(shape, color, x, y, z, 0.055)
    m.scale.setScalar(s)
    return m
  }
  const ideas = kind === 'ideas'
  if (ideas) {
    function tile(color, x, y, z, a) {
      const f = new T.Shape()
      f.moveTo(-0.83, -0.93)
      f.lineTo(-0.83, 0.93)
      f.quadraticCurveTo(-0.83, 1.17, -0.59, 1.17)
      f.lineTo(0.59, 1.17)
      f.quadraticCurveTo(0.83, 1.17, 0.83, 0.93)
      f.lineTo(0.83, -0.93)
      f.quadraticCurveTo(0.83, -1.17, 0.59, -1.17)
      f.lineTo(-0.59, -1.17)
      f.quadraticCurveTo(-0.83, -1.17, -0.83, -0.93)
      raised(f, color, x, y, z, 0.115).rotation.z = a
    }
    tile(ice, -0.65, 0.14, -0.65, 0.4)
    tile(0xfff9f2, -0.12, 0.09, -0.26, 0.08)
    tile(violet, 0.43, -0.04, 0.18, -0.21)
    star(0.44, 0, 0.49, 0.75, 0xfff8ec).rotation.z = -0.2
    star(1.75, 1.02, 0.16, 0.41, apricot)
  } else {
    const path = new T.CurvePath()
    let prev = new T.Vector3(-0.44, 1.03, 0)
    const curve = (a, b, c, d, e, f) => {
      const end = new T.Vector3(e, f, 0)
      path.add(new T.CubicBezierCurve3(prev, new T.Vector3(a, b, 0), new T.Vector3(c, d, 0), end))
      prev = end
    }
    ball(0.117, 0xb3aaf7, -0.44, 1.03, 0)
    curve(-0.44, 1.65, 0.46, 1.66, 0.46, 1.04)
    curve(0.46, 0.61, 0, 0.71, 0, 0.25)
    solid(new T.TubeGeometry(path, 64, 0.117, 18), 0xb3aaf7, 0, 0, 0)
    const rim = new T.Shape()
    rim.moveTo(0, 0.27)
    rim.bezierCurveTo(0.35, 0.27, 1.74, -0.51, 1.92, -0.72)
    rim.bezierCurveTo(2.12, -1, 1.92, -1.16, 1.62, -1.16)
    rim.lineTo(-1.62, -1.16)
    rim.bezierCurveTo(-1.92, -1.16, -2.12, -1, -1.92, -0.72)
    rim.bezierCurveTo(-1.74, -0.51, -0.35, 0.27, 0, 0.27)
    const hole = new T.Path()
    hole.moveTo(0, -0.03)
    hole.quadraticCurveTo(0.17, -0.04, 1.49, -0.8)
    hole.lineTo(-1.49, -0.8)
    hole.quadraticCurveTo(-0.17, -0.04, 0, -0.03)
    rim.holes.push(hole)
    raised(rim, violet, 0, 0, -0.05, 0.082)
    star(1.55, 0.99, 0.3, 0.43, apricot)
  }
  const gem = ball(0.16, ice, 2.37, -0.42, 0.23, scene)
  const loop = solid(
    new T.TorusGeometry(0.36, 0.105, 18, 40),
    ideas ? apricot : ice,
    -1.92,
    0.55,
    -0.4,
    scene,
  )
  ball(0.09, apricot, -2.35, -1.03, 0.4, scene)
  return {
    scene,
    camera,
    move(t) {
      body.rotation.set(0.16 * Math.cos(t * 0.7), -0.29 + 0.19 * Math.sin(t * 0.9), ideas ? -0.07 : 0.09)
      body.position.y = Math.sin(t * 1.65) * 0.075
      gem.position.y = -0.44 + 0.18 * Math.sin(t * 1.7)
      loop.rotation.set(0.4, 0.8 + 0.38 * Math.cos(t * 1.3), t * 0.22)
      loop.position.y = 0.53 + 0.13 * Math.cos(t * 1.35)
    },
  }
}
export const showStudio = makeStage(sculpture, 648, 432)
