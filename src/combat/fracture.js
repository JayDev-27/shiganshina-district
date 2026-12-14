import * as T from 'three'
import { surfaceY } from '../player/collision.js'
import { vec, clamp, cos, sin, smoothstep, seeded, canvas, texture, PI } from '../core/math.js'
import { south } from '../world/layout.js'

// Gate timbers have a shattered end grain. Cut the mesh once, then reuse it
// for the split planks, the flying chips and the timbers along the street.
function woodGrain() {
  const c = canvas(128, 512),
    r = seeded(7464)
  c.fillStyle = '#e4d8cd'
  c.fillRect(0, 0, 128, 512)
  for (let j = 0; j < 630; j++) {
    const x = r(0, 128),
      y = r(-162, 476),
      length = r(38, 240)
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(x + r(-5, 5), y + length * 0.6, x + r(-2, 2), y + length)
    c.strokeStyle = j % 2 ? '#fef3da64' : '#5d2d171f'
    c.lineWidth = r(0.23, 1.24)
    c.stroke()
  }
  return texture(c)
}
function splinter() {
  const g = new T.BoxGeometry(1, 1, 1, 6, 1, 2).toNonIndexed()
  const p = g.attributes.position,
    c = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const split = 0.038 * sin(34 * x + z * 3) + 0.056 * sin(58 * x - 4 * z + y)
    p.setY(i, y + split + 0.13 * x)
    const grain = 0.88 + 0.1 * sin(x * 35 + z * 8) + 0.085 * cos(x * 64 + z * 51)
    const end = Math.abs(g.attributes.normal.getY(i)) > 0.5
    c.push(end ? 1.95 : grain, end ? 1.73 : grain, end ? 1.36 : grain)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3))
  g.computeVertexNormals()
  return g
}
function stone() {
  const g = new T.DodecahedronGeometry(0.55),
    p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const k = 0.97 + 0.21 * sin(18 * p.getX(i) + 6 * p.getY(i) - p.getZ(i))
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
}
const normal = vec(),
  point = vec(),
  axis = vec(),
  turn = new T.Quaternion()
function collide(p, ph, dt) {
  const { v, x, spin, rot, radius } = p
  x.addScaledVector(v, dt)
  v.y -= 9.81 * dt
  // Resolve against the same local oriented wall, arch and house boxes
  // as the Scout. Upper ledges and the cobbles also support debris.
  let floor = 0.045
  for (const b of ph.nearby(x.x, x.z)) {
    if (!b.on || b.owner || b.tag === 'canal' || x.y + radius < b.base || x.y - radius > b.top) continue
    const dx = x.x - b.x,
      dz = x.z - b.z
    const u = dx * b.c - dz * b.s,
      w = dx * b.s + dz * b.c
    const a = b.a + radius - Math.abs(u),
      d = b.b + radius - Math.abs(w)
    if (a <= 0 || d <= 0) continue
    const top = surfaceY(b, u)
    if (x.y > top) {
      floor = Math.max(floor, top)
      continue
    }
    if (x.y < b.base) {
      x.y = b.base - radius
      v.y = -Math.abs(v.y) * 0.42
      continue
    }
    if (a < d) normal.set(b.c, 0, -b.s).multiplyScalar(Math.sign(u))
    else normal.set(b.s, 0, b.c).multiplyScalar(Math.sign(w))
    x.addScaledVector(normal, Math.min(a, d))
    v.addScaledVector(normal, -1.34 * Math.min(0, v.dot(normal)))
    spin.multiplyScalar(0.86)
  }
  const speed = spin.length()
  if (speed > 0.001) rot.premultiply(turn.setFromAxisAngle(axis.copy(spin).divideScalar(speed), speed * dt))
  // Use the support point of the rotated piece, so long boards land on
  // their ends and tumble into a resting orientation along the road.
  point.set(0, 1, 0).applyQuaternion(turn.copy(rot).invert())
  const s = p.size
  const height = (Math.abs(point.x) * s.x + Math.abs(point.y) * s.y + Math.abs(point.z) * s.z) * 0.5
  if (x.y > floor + height) return
  x.y = floor + height
  if (v.y < -0.8) {
    v.y *= -0.24
    v.x *= 0.69
    v.z *= 0.69
    spin.multiplyScalar(0.58)
    p.bounce++
  } else {
    v.y = 0
    const brake = Math.exp(-dt * 7)
    v.x *= brake
    v.z *= brake
    spin.multiplyScalar(brake)
    if (s.y > 2 * s.x) {
      axis.set(0, 1, 0).applyQuaternion(rot)
      turn.setFromAxisAngle(
        normal.set(axis.z, 0, -axis.x).normalize(),
        Math.asin(clamp(axis.y, -1, 1)) * (1 - brake),
      )
      rot.premultiply(turn)
    }
    if (v.lengthSq() < 0.02 && spin.lengthSq() < 0.06 && (s.y <= 2 * s.x || Math.abs(axis.y) < 0.025))
      p.asleep = true
  }
}
export class GateFragments {
  constructor(w) {
    this.w = w
    const r = seeded(1423)
    this.pieces = []
    this.groups = []
    this.obj = new T.Object3D()
    const pool = (mesh, mat, n) => {
      const m = new T.InstancedMesh(mesh, new T.MeshStandardMaterial(mat), n)
      m.frustumCulled = false
      m.receiveShadow = true
      m.visible = false
      m.instanceMatrix.setUsage(T.DynamicDrawUsage)
      w.ruins.add(m)
      this.groups.push(m)
      m.count = 0
      return m
    }
    const oak = pool(splinter(), { map: woodGrain(), vertexColors: true, roughness: 0.86 }, 502)
    const rock = pool(stone(), { roughness: 0.89 }, 190)
    const iron = pool(new T.BoxGeometry(), { roughness: 0.45, metalness: 0.6 }, 96)
    const grit = pool(stone(), { roughness: 0.94 }, 310)
    function piece(mesh, origin, size, tint, force, angle = 0) {
      const { x, y } = origin
      const i = mesh.count++
      mesh.setColorAt(i, new T.Color(tint).multiplyScalar(r(0.74, 1.32)))
      const mass = Math.sqrt(size.x * size.y * size.z)
      const distance = Math.hypot(x, y - 14)
      const kick = force * (1.15 - 0.034 * distance) * r(0.75, 1.28)
      const heavy = mesh === iron || size.z > 0.45
      const lateral = heavy ? Math.sign(x) * r(5.2, 10.8) + r(-0.5, 0.5) : x * 0.65 + r(-4.1, 4.1)
      // The central plug is driven down the road. Masonry above the opening
      // tears loose later, with less forward speed and a shorter bounce.
      const velocity = vec(lateral, r(0.1, 5) + (y - 13) * 0.36, -kick * (heavy ? 0.83 : 1))
      if (mesh === rock) {
        velocity.x = r(-6, 6)
        velocity.y = r(-3, 2.4)
        velocity.z *= 0.79
      }
      if (mesh === grit) velocity.multiplyScalar(1.28)
      const windage = mesh === grit ? 1.6 : mesh === rock ? 0.12 : mesh === iron ? 0.055 : 0.19
      const rotation = vec(r(-1, 1), r(-1, 1), r(-1, 1)).multiplyScalar(7.2 / (0.63 + mass))
      this.pieces.push({
        mesh,
        i,
        origin,
        size,
        velocity,
        angle,
        rotation,
        lag: distance * 0.013 + r(0, 0.024) + (mesh === rock ? r(0, 0.48) : 0),
        windage,
        radius: clamp(size.x * 0.43, 0.09, 0.52),
        x: vec(),
        v: vec(),
        spin: vec(),
        rot: new T.Quaternion(),
      })
    }
    const add = piece.bind(this)
    for (let i = 0; i < 36; i++) {
      const x = i * 0.5 - 8.75,
        h = 16 + Math.sqrt(81 - x * x)
      let last = 0
      for (const y of [r(2, 4), r(5, 7), r(8, 10), r(11, 13), r(14, 16), r(16.6, 18.02), h]) {
        add(
          oak,
          vec(x, (last + y) * 0.5, south),
          vec(0.492, y - last, 0.52),
          [0x75412a, 0x583326, 0x925438][i % 3],
          19,
        )
        last = y
      }
    }
    for (const side of [-1, 1]) {
      for (let j = 0; j < 6; j++) {
        const x = side * (0.15 + j * 1.69),
          h = 16 + Math.sqrt(81 - x * x)
        for (let i = 0; i < 4; i++)
          add(iron, vec(x, (h / 4) * (i + 0.5), south - 0.69), vec(0.21, h / 4, 0.21), 0x443d3a, 21)
      }
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 2; j++) {
          add(
            iron,
            vec(side * (2.25 + j * 4.5), 1 + i * 4, south - 0.86),
            vec(0.37, 4.45, 0.2),
            0x534438,
            22,
            PI * 0.5,
          )
          if (i < 4)
            add(
              iron,
              vec(side * (2.25 + j * 4.5), 2 + i * 4 + j * 2, south - 0.92),
              vec(0.29, 4.58, 0.27),
              0x3f3831,
              18,
              -side * 1.13,
            )
        }
    }
    for (let i = 0; i < 182; i++) {
      const a = r(0.05, PI - 0.05),
        s = r(0.17, 1.28) ** 1.6
      add(
        rock,
        vec(9 * cos(a), i % 3 ? 16 + 9 * sin(a) : r(3, 17), south - 6.8),
        vec(s, s * r(0.7, 1.42), s * r(0.88, 1.6)),
        i % 2 ? 0xb6a190 : 0x867061,
        r(8, 24),
      )
      add(
        oak,
        vec(r(-8, 8), r(4, 20), south - 1.1),
        vec(0.094, r(0.3, 2.18), 0.17),
        0xcf8549,
        r(22, 37),
        r(-1, 1),
      )
    }
    for (let j = 0; j < 310; j++) {
      const s = r(0.044, 0.21)
      add(
        grit,
        vec(r(-8, 8), r(2, 21), south - r(1, 5)),
        vec(s, r(0.7, 2.35) * s, s),
        j % 3 ? 0xccad83 : 0x8b5438,
        r(12, 38),
      )
    }
    const ctx = canvas(64),
      g = ctx.createRadialGradient(32, 32, 1, 32, 32, 32)
    g.addColorStop(0, '#231926aa')
    g.addColorStop(1, '#23192600')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
    this.shadows = new T.InstancedMesh(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({ transparent: true, map: texture(ctx), depthWrite: false }),
      this.pieces.length,
    )
    this.shadows.frustumCulled = false
    w.ruins.add(this.shadows)
    this.clear()
  }
  clear() {
    for (const m of this.groups) m.visible = false
    this.shadows.visible = false
  }
  release() {
    this.time = 0
    for (const p of this.pieces) {
      p.x.copy(p.origin)
      p.v.copy(p.velocity)
      p.spin.copy(p.rotation)
      p.rot.setFromAxisAngle(axis.set(0, 0, 1), p.angle)
      p.asleep = false
      p.bounce = 0
    }
    for (const m of this.groups) m.visible = true
    this.shadows.visible = true
    this.update(0)
  }
  update(dt, vapor, audio) {
    if (!this.shadows.visible || this.time > 6.6) return
    const o = this.obj
    let count = 0
    this.time += dt
    for (const p of this.pieces) {
      const bounced = p.bounce
      let remain = clamp(this.time - p.lag, 0, dt)
      while (!p.asleep && remain > 0) {
        const step = Math.min(1 / 90, remain)
        p.v.multiplyScalar(Math.exp(-p.windage * step))
        collide(p, this.w.physics, step)
        remain -= step
      }
      if (vapor && !bounced && p.bounce && p.size.x > 0.7 && p.i % 2 === 0) {
        const { x, y, z } = p.x
        vapor.add(x, y, z, 2 * p.v.x, 2.1, p.v.z, 2.3, 1.08, true, 0.39)
        if (p.i % 10 === 0) audio.voice(102, 38, 0.049, 0.18)
      }
      const clear = smoothstep(this.time, 2.7 + p.lag, 4.31) * (1 - smoothstep(Math.abs(p.x.x), 5.9, 8.4))
      o.position.copy(p.x)
      o.quaternion.copy(p.rot)
      o.scale.copy(p.size).multiplyScalar(1 - 0.9999 * clear)
      o.updateMatrix()
      p.mesh.setMatrixAt(p.i, o.matrix)
      if (p.x.y > 3 || clear > 0.95) continue
      const reach = Math.max(o.scale.x, o.scale.y, o.scale.z)
      o.position.y = 0.068
      o.rotation.set(-PI / 2, 0, 0)
      o.scale.setScalar((0.68 + reach) * (1 - p.x.y / 3))
      o.updateMatrix()
      this.shadows.setMatrixAt(count++, o.matrix)
    }
    this.shadows.count = count
    this.shadows.instanceMatrix.needsUpdate = true
    for (const m of this.groups) m.instanceMatrix.needsUpdate = true
  }
}
