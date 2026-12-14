import * as T from 'three'
import { vec, mesh, texture, canvas, PI, seeded } from '../core/math.js'
import { noise, fieldHeight } from '../world/layout.js'
import { Batch } from '../core/batch.js'
const r = seeded(19771)
export function effects(w) {
  const o = new T.Object3D(),
    color = new T.Color()
  // Multiscale density and a directional difference give backlit wisps,
  // dark convolutions and ragged edges even in a single billboard.
  const c = canvas(192)
  const pixels = c.createImageData(192, 192)
  const density = (x, y) => {
    const warp = noise(x * 2.2 + 15, y * 2.2) * 0.16
    return (
      0.48 * noise((x + warp) * 3.1, y * 3.1) +
      0.26 * noise(x * 7.1, y * 7.1 + warp) +
      0.156 * noise(x * 15, y * 15) +
      0.071 * noise(x * 29, y * 29) +
      0.039 * noise(x * 61, y * 61)
    )
  }
  for (let y = 0; y < 192; y++)
    for (let x = 0; x < 192; x++) {
      const u = x / 96 - 1,
        v = y / 96 - 1,
        rad = Math.hypot(u, v)
      const n = density(u, v)
      const value = T.MathUtils.clamp(226 + 23 * n + 84 * (n - density(u - 0.042, v + 0.08)), 153, 255)
      const a =
        T.MathUtils.smoothstep(0.81 - rad + n * 0.49, 0, 0.59) * (1 - T.MathUtils.smoothstep(rad, 0.8, 1))
      pixels.data.set([value, value, Math.min(255, value + 3), a * 244], (y * 192 + x) * 4)
    }
  c.putImageData(pixels, 0, 0)
  function pool(shape, mat, count) {
    const m = new T.InstancedMesh(shape, mat, count)
    m.frustumCulled = false
    m.count = 0
    w.scene.add(m)
    return { m, p: Array.from({ length: count }, () => ({ t: 0, x: vec(), v: vec() })), index: 0 }
  }
  const smoke = pool(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({ map: texture(c), transparent: true, opacity: 0.54, depthWrite: false }),
    720,
  )
  const rock = pool(new T.BoxGeometry(), new T.MeshStandardMaterial({ roughness: 0.92 }), 208)
  const glint = pool(new T.OctahedronGeometry(), new T.MeshBasicMaterial(), 128)
  const rings = pool(
    new T.RingGeometry(0.93, 1, 64),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.62, depthWrite: false, side: T.DoubleSide }),
    18,
  )
  const mark = pool(
    new T.CircleGeometry(1, 11),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.54, depthWrite: false }),
    32,
  )
  function emit(pos, kind, count = 1, size = 1, velocity) {
    const set =
      kind === 'stone'
        ? rock
        : kind === 'spark'
          ? glint
          : kind === 'ring'
            ? rings
            : kind === 'mark'
              ? mark
              : smoke
    for (let j = 0; j < count; j++) {
      const p = set.p[set.index++ % set.p.length]
      p.x.copy(pos)
      p.a = r(0, 6.28)
      p.size = size * r(0.5, 1.45)
      p.v.set(r(-1, 1), r(0.63, 2.5), r(-1, 1))
      p.life = p.t = r(0.55, 1.66)
      p.tint = kind === 'dust' ? 0xd5b893 : kind === 'flare' ? 0xff4330 : 0xf4ffff
      if (set === rock) {
        p.v.multiplyScalar(9)
        p.tint = j % 2 ? 0x86583c : 0x9e8367
        p.size *= 0.39
        p.t = p.life = 3.2
      }
      if (set === glint) {
        p.v.multiplyScalar(4)
        p.tint = j % 2 ? 0xffae36 : 0xfff2ae
        p.t = p.life = 0.32
        p.size *= 0.052
      }
      if (set === rings || set === mark) {
        p.size = size
        p.v.setScalar(0)
        p.tint = set === rings ? 0xffd689 : 0x37261a
        p.life = p.t = set === rings ? 0.77 : 14
        p.x.y += 0.085
      }
      if (velocity) p.v.add(velocity)
    }
  }
  function update(dt) {
    for (const set of [smoke, rock, glint, rings, mark]) {
      const { m } = set
      let i = 0
      for (const p of set.p) {
        if ((p.t -= dt) <= 0) continue
        const f = p.t / p.life,
          s = p.size
        p.x.addScaledVector(p.v, dt)
        o.position.copy(p.x)
        o.scale.setScalar(s)
        if (set === rock || set === glint) {
          p.v.y -= 24 * dt
          const y = fieldHeight(p.x.x, p.x.z) + s * 0.21
          if (p.x.y < y) {
            p.x.y = y
            p.v.y *= -0.32
            p.v.x *= 0.62
            p.v.z *= 0.62
          }
          o.rotation.set(p.a + p.t * 5, p.a + p.t * 3, p.a)
          o.scale.set(s, s * 0.68, s * 1.3).multiplyScalar(Math.min(1, f * 4))
          if (set === glint) {
            o.scale.y *= 5.5
            o.quaternion.setFromUnitVectors(vec(0, 1), p.v.clone().normalize())
          }
        } else if (set === smoke) {
          o.quaternion.copy(w.camera.quaternion)
          o.rotateZ(p.a + f * 0.65)
          o.scale.setScalar(
            s *
              Math.min(1, p.x.distanceTo(w.camera.position) / Math.max(1, s * 0.69)) *
              Math.min(1, f * 3.5) *
              (0.38 + 1.18 * (1 - f)),
          )
        } else {
          o.rotation.set(-PI / 2, 0, p.a)
          o.scale.setScalar(s * (set === rings ? 1 - f : Math.min(1, f * 4)))
        }
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
        m.setColorAt(i++, color.setHex(p.tint))
      }
      m.count = i
      m.visible = i > 0
      if (i) {
        m.instanceMatrix.needsUpdate = true
        m.instanceColor.needsUpdate = true
      }
    }
  }
  function clear() {
    for (const set of [smoke, rock, glint, rings, mark]) {
      for (const p of set.p) p.t = 0
      set.m.visible = false
      set.m.count = 0
    }
  }
  return { emit, update, clear }
}

export function outposts(w) {
  const supplies = [],
    props = []
  for (const [x, z] of [
    [-4, 93],
    [4, 24],
    [4, -70],
    [6, 165],
  ]) {
    const obj = new T.Group()
    w.scene.add(obj)
    const batch = new Batch(obj, w.mat),
      { box } = batch.frame(x, z)
    for (let i = -3; i <= 3; i++) box(i * 0.2, 0.49, 0, 0.196, 0.97, 1, 0x93663b, 1)
    for (const s of [-1, 1]) {
      box(s * 0.54, 0.5, 0, 0.089, 1.02, 1.06, 0x3e4140, 10)
      box(0, 0.5, s * 0.511, 0.48, 0.48, 0.025, 0x244838)
      box(0, 0.5, s * 0.53, 0.32, 0.084, 0.02, 0xffdb85)
      box(0, 0.5, s * 0.53, 0.084, 0.32, 0.02, 0xffdb85)
    }
    batch.finish()
    const gem = mesh(
      obj,
      new T.OctahedronGeometry(0.18),
      new T.MeshBasicMaterial({ color: 0x8affd8 }),
      x,
      1.52,
      z,
    )
    supplies.push({ pos: vec(x, 0, z), gem, col: w.physics.add(x, z, 1.46, 1.09, 1.02, 0, -1, 'supply') })
  }
  for (const [x, z, house] of [
    [-17, 171, true],
    [17, 167, true],
    [-3.7, 139, false],
    [3.7, 133, false],
    [-4, 162, false],
    [4, 156, false],
  ]) {
    const root = new T.Group()
    w.scene.add(root)
    const ground = fieldHeight(x, z)
    const batch = new Batch(root, w.mat),
      { box, beam } = batch.frame(x, z, 0, ground)
    const oak = 0x65442d
    if (house) {
      box(0, 1.55, 0, 4.4, 3.1, 4, 0xdcc695, 0)
      box(0, 0.13, 0, 4.6, 1.06, 4.2, 0xa39481, 3)
      for (const s of [-1, 1]) {
        box(s * 1.24, 3.88, 0, 3.13, 0.17, 4.91, 0x994e36, 2, 0, 0, -s * 0.53)
        for (let j = 0; j < 11; j++) box(s * 0.236 * j, 4.65 - j * 0.139, 0, 0.076, 0.11, 4.89, 0x854634, 1)
        for (let j = -2; j <= 2; j++) box(j * 1.08, 1.7, 2 * s, 0.137, 3.3, 0.15, oak, 1)
        for (let i = 0; i < 10; i++) box(0, 3.1 + i * 0.156, 0, 4.39 - i * 0.452, 0.171, 4, oak, 1)
        for (const y of [1, 2.5, 3.12]) box(0, y, 0, 4.6, 0.136, 4.22, oak, 1)
        box(s * 2.23, 1.72, 0, 0.11, 1.22, 1.63, 0x354044, 4)
        for (const a of [-1, 0, 1]) box(s * 2.31, 1.7, a * 0.72, 0.12, 1.47, 0.12, oak, 1)
        box(s * 2.32, 1.65, 0, 0.1, 0.11, 1.63, oak, 1)
        box(0, 1.21, s * 2.11, 1.13, 2.39, 0.15, 0x56402d, 1)
      }
      box(1, 4.3, 0.9, 0.53, 2.1, 0.53, 0x896150, 3)
    } else {
      for (const s of [-1, 1])
        for (const a of [-1, 1]) beam(s * 0.92, 0, a * 0.55, s * 0.92, 1.51, -a * 0.55, 0.17, oak)
      for (let i = 0; i < 3; i++) box(0, 0.35 + i * 0.41, 0, 2.63, 0.26, 0.22, 0x9a7142, 1)
    }
    batch.finish()
    const col = w.physics.add(
      x,
      z,
      house ? 4.7 : 2.6,
      house ? 4.5 : 1.24,
      ground + (house ? 4.7 : 1.42),
      0,
      ground - 1,
      'fragile',
    )
    props.push({ root, col, pos: vec(x, ground, z), house })
    root.visible = col.on = false
  }
  return { supplies, props }
}
