import * as T from 'three'
import { PI, TAU, cos, sin, vec, seeded, clamp, abs, floor } from '../core/math.js'
import { Sculpt, geometry } from '../player/sculpt.js'
import { time } from '../materials/surfaces.js'
import { inside, trailX, fieldHeight, noise, crop } from './layout.js'

// Units here are fractions of the plant's height. A ribbon is bent along its
// midrib, then cupped across the width to catch a thin rim of light.
function blade(length, width, bend, leaf = false) {
  const pos = [],
    idx = [],
    rgb = []
  for (let j = 0; j < 6; j++) {
    const t = j * 0.2,
      w = width * (0.018 + Math.pow(sin(t * PI), leaf ? 0.93 : 0.43) * (leaf ? 1 : 0.55 + t))
    for (let i = -1; i <= 1; i++) {
      const k = pos.length / 3
      pos.push(i * w, bend * t * t + (i === 0 ? 0 : 0.32 * w) + 0.18 * t * length, -length * t)
      const ao = 0.32 + t * 0.7 + (i === 0 ? 0.164 : 0)
      rgb.push(ao, ao, ao)
      if (j && i > -1) idx.push(k - 4, k - 3, k, k - 4, k, k - 1)
    }
  }
  const g = geometry(pos, idx)
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  return g
}
function blossom(type) {
  const b = new Sculpt(),
    r = seeded(47 + type)
  const daisy = type === 0,
    rose = type === 1
  const stem = new T.CatmullRomCurve3([
    vec(),
    vec(0.027, 0.36, 0.03),
    vec(-0.016, 0.67, 0.036),
    vec(0, 0.942, 0),
  ])
  b.add(new T.TubeGeometry(stem, 8, 0.008, 4), 0x55722c)
  for (let j = 0; j < 9; j++) {
    const p = stem.getPoint(0.08 + j * 0.091)
    const length = (0.43 - j * 0.026) * r(0.72, 1.03)
    const a = j * 2.4
    const g = blade(length, length * (rose ? 0.33 : 0.21), -length * 0.42, true)
    b.add(g, j % 2 ? 0x50842f : 0x739d37, p.x, p.y, p.z, 1, 1, 1, r(0.43, 1), a, 0)
  }
  b.line(
    0x59792b,
    0.006,
    [
      [0.012, 0.319, 0.027],
      [0.163, 0.621, -0.01],
      [0.19, 0.751, 0.052],
    ],
    4,
  )
  b.oval(0x63832d, 0.19, 0.759, 0.052, 0.035, 0.053, 0.034, 0.34, 0, -0.27)
  b.joint = 1
  b.oval(0xffffff, 0.196, 0.788, 0.055, 0.028, 0.043, 0.026, 0.34, 0, -0.22)
  const count = daisy ? 14 : rose ? 17 : 6
  for (let j = 0; j < count; j++) {
    const f = j / count
    const petal = blade(
      rose ? 0.209 - 0.094 * f : daisy ? 0.195 : 0.18,
      daisy ? 0.029 : rose ? 0.099 : 0.116,
      rose ? -0.049 : 0.011,
    )
    const yaw = j * 2.4
    petal
      .rotateX(rose ? 0.214 + f * 0.952 : r(-0.08, 0.15))
      .rotateY(yaw)
      .rotateX(0.45)
    b.add(petal, 0xffffff, 0, 0.942 + (rose ? 0.054 * f : 0), 0)
  }
  b.joint = 0
  b.oval(daisy ? 0xf9ad23 : 0x522726, 0, 0.955, 0.009, 0.061, 0.037, 0.059, 0.45)
  for (let j = 0; j < 9; j++) {
    const a = j * 2.4
    b.add(stamen, 0xffce46, 0.044 * sin(a), 0.983 - 0.018 * cos(a), 0.015 + 0.042 * cos(a))
  }
  return b.build()
}
const stamen = new T.SphereGeometry(0.012, 4, 2)
function patch() {
  const b = new Sculpt(),
    r = seeded(912)
  for (let j = 0; j < 43; j++) {
    const h = r(0.127, 0.39),
      bend = r(-0.57, 0.23),
      x = r(-0.39, 0.39),
      z = r(-0.35, 0.35)
    const g = blade(h, r(0.007, 0.016), bend * h, true)
    b.add(g, j % 3 ? 0x90ac38 : 0xb6b74e, x, 0, z, 1, 1, 1, r(0.86, 1.54), r(0, TAU), 0)
  }
  return b.build()
}
function flowers(scene, shape, capacity) {
  const mat = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.84, vertexColors: true })
  mat.onBeforeCompile = (s) => {
    s.uniforms.clock = time
    s.vertexShader =
      'attribute float joint; uniform float clock;\n' +
      s.vertexShader
        .replace(
          '#include <color_vertex>',
          `
      #include <color_vertex>
      vColor.rgb=color*mix(vec3(1.),instanceColor,joint);
    `,
        )
        .replace(
          '#include <begin_vertex>',
          `
      #include <begin_vertex>
      vec3 root=instanceMatrix[3].xyz;
      transformed.x+=position.y*position.y*(.088*sin(clock*2.8+root.z*1.21+root.x*.73)+.05*sin(clock*1.3+root.x*1.81));
    `,
        )
  }
  const m = new T.InstancedMesh(shape, mat, capacity)
  m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
  m.frustumCulled = false
  m.receiveShadow = true
  scene.add(m)
  m.count = 0
  return m
}
const m4 = new T.Matrix4(),
  size = vec(),
  color = new T.Color()
function place(m, x, y, z, h, c, yaw) {
  if (m.count >= m.instanceMatrix.count) return
  m.setMatrixAt(
    m.count,
    m4
      .makeRotationY(yaw)
      .scale(size.set(h, h, h))
      .setPosition(x, y, z),
  )
  m.setColorAt(m.count++, color.set(c))
}
export function botany(w, grassMap) {
  const { scene } = w,
    r = seeded(847)
  const species = [0, 1, 2].map((i) => flowers(scene, blossom(i), 1120))
  const blades = flowers(scene, patch(), 460)
  const beds = w.batch.flowers
  const wild = [0xfff6dc, 0xffd750, 0xf94a30, 0xca566f, 0xab92ff]
  function bed(x, y, z, amount, spread) {
    const hue = wild[floor(r(0, wild.length))]
    for (let i = 0; i < amount; i++) {
      const a = i * 2.4,
        k = r() ** 0.5 * spread
      beds.push([x + sin(a) * k, y, z + cos(a) * k, r(0.21, 0.48), i % 5 ? hue : 0xfff9df, i % 3 ? 0 : 2])
    }
  }
  for (const [x, z, h, hue, outside] of w.trees)
    if (!outside) {
      for (let j = 0; j < 4; j++) bed(x + r(-1.66, 1.66), 0.017, z + r(-1.66, 1.66), 14, 0.64)
    }
  for (const sign of [-1, 1])
    for (const z of [-19.8, 19.8]) {
      bed(sign * 7.2, 0.294, z, 38, 0.65)
      bed(sign * 8.84, 0.294, z, 38, 0.65)
    }
  // A moving square of deterministic 8 m meadow cells. Regenerate only the
  // strip entering the view. Coordinates are stable on the return journey.
  const cache = new Map(),
    planting = new T.InstancedMesh(new T.PlaneGeometry(1, 1, 1, 2).translate(0, 0.43, 0), grassMap, 36000)
  planting.frustumCulled = false
  planting.receiveShadow = true
  scene.add(planting)
  const cell = (a, b) => {
    const id = a + '/' + b
    if (cache.has(id)) return cache.get(id)
    const random = seeded(Math.imul(a, 20480311) ^ Math.imul(b, 32387) ^ 0xa3d12),
      plants = []
    if (!inside(a * 8 + 4, b * 8 + 4, 1)) {
      const flowers = random() > 0.49,
        shade = wild[floor(random(0, wild.length))]
      for (let i = 0; i < 146; i++) {
        const x = a * 8 + random(0, 8),
          z = b * 8 + random(0, 8),
          gap = abs(x - trailX(z))
        if (gap < 3.3 || inside(x, z, -5)) continue
        const meadow = noise(x * 0.12, z * 0.12)
        const y = fieldHeight(x, z)
        const farm = crop(x, z),
          h = farm ? random(0.74, 1.05) : random(0.27, 0.78) * (0.83 + 0.43 * meadow)
        const c = new T.Color().lerpColors(
          new T.Color(0x5c8c3b),
          new T.Color(0xcabc49),
          clamp(0.52 + meadow * 0.57 + random(-0.22, 0.22), 0, 1),
        )
        if (farm) c.set(farm.color).multiplyScalar(random(0.97, 1.46))
        plants.push({
          x,
          y,
          z,
          h,
          angle: random(0, PI),
          c,
          flower: flowers && random() < 0.22 && meadow > -0.2 ? shade : 0,
        })
      }
    }
    cache.set(id, plants)
    return plants
  }
  const last = vec(Infinity, Infinity, Infinity),
    lastAim = vec(),
    aim = vec(),
    sphere = new T.Sphere(),
    vp = new T.Matrix4(),
    frustum = new T.Frustum()
  let revision = -1,
    prev = -1
  return (quality) => {
    const camera = w.camera,
      eye = camera.position
    camera.getWorldDirection(aim)
    if (
      last.distanceToSquared(eye) < 1.3 &&
      lastAim.dot(aim) > 0.991 &&
      prev === quality &&
      revision === w.tracks.version
    )
      return
    revision = w.tracks.version
    prev = quality
    last.copy(eye)
    lastAim.copy(aim)
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const all = [...species, blades, planting]
    for (const m of all) m.count = 0
    const limit = [8, 11, 15, 19, 24][quality]
    sphere.radius = 2.8
    for (const [x, y, z, h, c, kind] of beds) {
      sphere.center.set(x, y, z)
      if (eye.distanceToSquared(sphere.center) > (limit + 3) ** 2 || !frustum.intersectsSphere(sphere))
        continue
      place(species[kind], x, y, z, h, c, x * 99 + z * 33)
    }
    const reach = [3, 4, 5, 7, 8][quality]
    const a = floor(eye.x / 8),
      b = floor(eye.z / 8)
    if (cache.size > 880) cache.clear()
    for (let distance = 0; distance <= reach; distance++)
      for (let da = -distance; da <= distance; da++)
        for (let db = -distance; db <= distance; db++) {
          if (Math.max(abs(da), abs(db)) !== distance) continue
          const px = (a + da) * 8 + 4,
            pz = (b + db) * 8 + 4
          const y = fieldHeight(px, pz)
          sphere.center.set(px, y, pz)
          sphere.radius = 10
          if (abs(eye.y - y) > 50 || !frustum.intersectsSphere(sphere)) continue
          const plants = cell(a + da, b + db)
          for (let j = 0; j < plants.length; j++) {
            const { x, y, z, h, angle, c, flower } = plants[j]
            const d = (eye.x - x) ** 2 + (eye.y - y) ** 2 + (eye.z - z) ** 2
            if (d > reach ** 2 * 64 || w.tracks.contains(x, z)) continue
            const falloff = Math.min(1, (1 - Math.sqrt(d) / (reach * 8)) * 1.84)
            const scale = h * (1 + 0.00011 * d)
            const i = planting.count
            if (i < 36000) {
              planting.setMatrixAt(
                i,
                m4
                  .makeRotationY(angle)
                  .scale(size.set(scale * 2.4 * Math.sqrt(falloff), scale * falloff, scale * falloff))
                  .setPosition(x, y - 0.03, z),
              )
              planting.setColorAt(i, c)
              planting.count++
            }
            if (d < limit * limit * 1.8 && flower)
              place(species[j % 2 ? 0 : 2], x, y, z, h * 0.9 + 0.16, flower, angle * 2)
            if (d < limit * limit * 0.32 && j % 2 === 0)
              place(blades, x, y - 0.033, z, h * 2.03, 0xffffff, angle)
          }
        }
    for (const m of all)
      if (m.count) {
        m.instanceMatrix.needsUpdate = true
        m.instanceColor.needsUpdate = true
      }
  }
}
