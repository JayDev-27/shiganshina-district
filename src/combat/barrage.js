import { Collapse } from './collapse.js'
import * as T from 'three'
import { vec, mesh, clamp, seeded, cos, sin, PI } from '../core/math.js'
import { fieldHeight, south } from '../world/layout.js'
import { Batch } from '../core/batch.js'

const radius = 2.22,
  blast = 7.5
function boulder(scene) {
  const shape = new T.IcosahedronGeometry(1, 4)
  const p = shape.attributes.position,
    colors = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const vein = sin(13 * x + 3 * z + 9 * y + sin(z * 11) * 0.5)
    const r = 1 + 0.13 * sin(3 * x + 4 * y) * cos(6 * z) + 0.042 * vein + 0.025 * sin(29 * x - 18 * z)
    p.setXYZ(i, x * r * 1.17, y * r * 0.96, z * r)
    const tone = 0.64 + 0.21 * vein + 0.08 * sin(y * 42 + z * 17)
    colors.push(0.43 * tone, 0.32 * tone, 0.25 * tone)
  }
  shape.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  shape.computeVertexNormals()
  const m = mesh(
    scene,
    shape,
    new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.91 }),
  )
  m.scale.setScalar(radius)
  m.visible = false
  return m
}

// Fit each contact patch to the sampled slope. The bed stays behind
// when a stone is removed, while its shadow and solid volume leave together.
function rockBed(w, pile) {
  const root = new T.Group()
  w.scene.add(root)
  const stone = new T.InstancedMesh(
    new T.DodecahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ flatShading: true }),
    156,
  )
  const r = seeded(1928),
    o = new T.Object3D()
  root.add(stone)
  const shade = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })
  for (const [i, m] of pile.entries()) {
    const { x, z } = m.position
    const geo = new T.CircleGeometry(3.9, 24)
    geo.rotateX(-PI / 2)
    const p = geo.attributes.position,
      rgba = []
    for (let j = 0; j < p.count; j++) {
      const u = x + p.getX(j),
        v = z + p.getZ(j)
      p.setXYZ(j, u, fieldHeight(u, v) + 0.074, v)
      rgba.push(0.042, 0.025, 0.014, j === 0 ? 0.82 : 0)
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(rgba, 4))
    m.shade = mesh(root, geo, shade)
    m.col = w.physics.add(
      x,
      z,
      3.96,
      3.7,
      m.position.y + 1.91,
      m.rotation.y,
      m.position.y - radius - 0.3,
      'rock',
    )
    for (let n = 0; n < 26; n++) {
      const angle = r(0, 6.283),
        d = r(1.95, 4.1),
        size = r(0.09, 0.51)
      const u = x + d * cos(angle),
        v = z + d * sin(angle)
      o.position.set(u, fieldHeight(u, v) + 0.09, v)
      o.rotation.set(r(-0.31, 0.32), angle, r(-0.53, 0.37))
      o.scale.set(size, size * r(0.51, 0.97), size * r(0.68, 1.39))
      o.updateMatrix()
      stone.setColorAt(i * 26 + n, new T.Color(0x886f5a).multiplyScalar(r(0.45, 1.26)))
      stone.setMatrixAt(i * 26 + n, o.matrix)
    }
  }
  return root
}
// Extra timber stores occupy the shoulders of Gate Street and leave the
// centre lane clear. Each frame, roof and stack of freight breaks together.
export function stores(w) {
  return [
    [5.7, 114],
    [-5.9, 103],
    [5.7, 83],
    [-5.7, 61],
    [5.7, 46],
  ].map(([x, z], i) => {
    const root = new T.Group()
    w.scene.add(root)
    const batch = new Batch(root, w.mat)
    const { box, beam } = batch.frame(x, z)
    for (const s of [-1, 1]) {
      for (const f of [-1, 1]) {
        box(0.96 * s, 1.62, 1.52 * f, 0.21, 3.24, 0.21, 0x66402d, 1)
        beam(0.96 * s, 2.12, 1.52 * f, 0.96 * s, 3.01, 0.6 * f, 0.13, 0x79543a, 1, 0)
        beam(0.96 * s, 2.09, 1.52 * f, 0, 3.02, 1.52 * f, 0.12, 0x66402d, 1, 0)
      }
      box(0.96 * s, 3, 0, 0.23, 0.22, 3.85, 0x513520, 1)
      for (let j = 0; j < 9; j++)
        box(
          0.63 * s,
          3.43,
          (j - 4) * 0.42,
          1.48,
          0.11,
          0.426,
          j % 2 ? 0xead19b : i % 2 ? 0x36605b : 0x8c4036,
          13,
          0,
          0,
          -s * 0.44,
        )
    }
    box(0, 3.76, 0, 0.13, 0.14, 4, 0x583623, 1)
    for (let j = 0; j < 5; j++) {
      const v = j < 3 ? j - 1 : j - 3.5,
        h = j < 3 ? 0.51 : 1.53
      box(0, h, v, 1.53, 0.99, 0.961, j % 2 ? 0x90663c : 0x825338, 1)
      for (const e of [-1, 1]) box(0, h + 0.32 * e, v, 1.58, 0.082, 0.996, 0x3f352d, 10)
    }
    batch.finish()
    const col = w.physics.add(x, z, 2.18, 3.4, 3.6, 0, -1, 'fragile')
    root.visible = col.on = false
    return { root, col, pos: vec(x, 0, z), store: true }
  })
}

// A fixed ballistic curve is swept once on release and again during flight.
// Warning and collision share the same trajectory, including intercepted shots.
export function arc(start, goal, time, duration, out = vec()) {
  const u = time / duration
  out.lerpVectors(start, goal, u)
  out.y += 10 * time * (duration - time)
  return out
}
function sweep(ph, start, goal, duration) {
  const a = start.clone(),
    b = vec()
  const n = Math.ceil(duration * 60)
  for (let j = 1; j <= n; j++) {
    arc(start, goal, (j * duration) / n, duration, b)
    const length = a.distanceTo(b),
      hit = {},
      d = ph.ray(a, b, radius, hit, true)
    if (d < length - 0.00001 || b.y <= fieldHeight(b.x, b.z) + radius) {
      const u = length ? d / length : 1
      return { object: hit.object, point: a.lerp(b, u), when: ((j - 1 + u) * duration) / n }
    }
    a.copy(b)
  }
  return { point: b, when: duration }
}
export class Barrage {
  constructor(game) {
    this.game = game
    const scene = game.w.scene
    this.rock = boulder(scene)
    this.loose = this.rock.clone()
    scene.add(this.loose)
    this.pile = Array.from({ length: 6 }, (_, i) => {
      const m = this.rock.clone()
      scene.add(m)
      m.rotation.y = i * 1.78
      const [x, z] = [
        [-30, 172],
        [-35.2, 170.8],
        [-40.3, 172],
        [-28.7, 177.5],
        [-33.6, 176.3],
        [-39, 177.25],
      ][i]
      m.position.set(x, fieldHeight(x, z) + radius * 0.92, z)
      return m
    })
    this.bed = rockBed(game.w, this.pile)
    this.falls = []
    this.warning = new T.Group()
    scene.add(this.warning)
    const ring = (a, b, color, opacity) => {
      const m = mesh(
        this.warning,
        new T.RingGeometry(a, b, 80),
        new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: T.DoubleSide }),
      )
      m.rotation.x = -PI / 2
      return m
    }
    this.outer = ring(blast - 0.25, blast, 0xff6a32, 0.95)
    this.inner = ring(blast - 0.11, blast, 0xffe596, 1)
    ring(0, blast, 0xff4920, 0.18)
    this.scar = new T.InstancedMesh(
      new T.DodecahedronGeometry(1, 0),
      new T.MeshStandardMaterial({ color: 0x594536, flatShading: true }),
      16 * 12,
    )
    this.scar.frustumCulled = false
    scene.add(this.scar)
    this.reset()
  }
  reset() {
    this.loose.visible = this.warning.visible = this.rock.visible = false
    this.flight = null
    this.drop = null
    this.gripped = false
    this.selected = null
    this.bed.visible = false
    for (const m of this.pile) m.visible = m.col.on = m.shade.visible = false
    for (const fall of this.falls) fall.dispose()
    this.falls.length = 0
    this.shots = this.impacts = this.scar.count = 0
    this.last = null
  }
  stock() {
    this.bed.visible = true
    for (const m of this.pile) m.visible = m.col.on = m.shade.visible = true
  }
  excavate(t) {
    const p = this.loose.position
    p.set(-20, 0, -6).applyQuaternion(t.root.quaternion).add(t.pos)
    p.y = fieldHeight(p.x, p.z) + radius * 0.68
    this.selected = this.loose
    this.loose.visible = true
    this.game.effects.emit(p, 'dust', 7, 2)
    return p.clone()
  }
  pick() {
    if (!this.pile.some((m) => m.visible)) this.stock()
    this.selected = this.pile.find((m) => m.visible)
    return this.selected.position.clone()
  }
  hold(t) {
    if (this.flight || this.drop) return
    if (!t.live || !t.wind || t.attack !== 'cast' || t.struck) {
      if (this.gripped) {
        this.gripped = false
        this.drop = vec(0, -0.4, 0)
      }
      return
    }
    if (!this.gripped && t.wind >= 0.31) {
      this.selected.visible = false
      if (this.selected !== this.loose) this.selected.col.on = this.selected.shade.visible = false
      this.rock.rotation.copy(this.selected.rotation)
      this.rock.visible = this.gripped = true
      this.game.effects.emit(t.pickup, 'dust', 10, 2.45)
    }
    if (this.gripped) this.rock.position.copy(t.hand)
  }
  release(t) {
    this.gripped = false
    const g = this.game,
      a = g.hero
    const house = g.w.houses
      .filter((h) => !h.destroyed && h.z < 135 && h.z > 5 && Math.abs(h.x) < 42)
      .sort((a, b) => Math.hypot(a.x, 130 - a.z) - Math.hypot(b.x, 130 - b.z))[0]
    const target = g.props.find((p) => p.store && p.col.on)
    const district = this.shots % 2 === 0 || a.dead || a.pos.z > south - 7
    const goal =
      district && house
        ? vec(house.x, 0, house.z)
        : district && target
          ? target.pos.clone()
          : a.pos.clone().addScaledVector(a.vel, 0.38)
    if (!t.siege) goal.copy(a.pos).addScaledVector(a.vel, 0.33)
    else if (goal.z > south - 7 || goal.z < -116 || goal.length() > 170) goal.set(0, 0, 92)
    goal.y = fieldHeight(goal.x, goal.z) + radius
    const start = t.hand.clone()
    const duration = t.siege
      ? clamp(5.2 + start.distanceTo(goal) * 0.004, 5.3, 6.6)
      : clamp(start.distanceTo(goal) * 0.038, 2.05, 3.7)
    const { point, when, object } = sweep(g.w.physics, start, goal, duration)
    this.flight = { start, goal, duration, point, when, time: 0, object }
    this.shots++
    this.rock.visible = this.warning.visible = true
    this.rock.scale.setScalar(radius)
    this.rock.position.copy(start)
    this.warning.position.copy(point)
    this.warning.position.y = fieldHeight(point.x, point.z) + 0.16
    g.audio.voice(106, 29, 0.19, 0.6)
    if (g.audio.ctx) g.audio.noise('lowpass', 520, 0.42, 1)
    g.ui.notify('Incoming stone  ·  Clear the marked area')
  }
  update(dt) {
    for (const fall of this.falls) fall.update(dt)
    if (this.drop) {
      const p = this.rock.position
      this.drop.y -= 20 * dt
      p.addScaledVector(this.drop, dt)
      this.rock.rotation.z += dt * 0.59
      if (p.y <= fieldHeight(p.x, p.z) + radius) {
        this.game.effects.emit(p, 'stone', 17, 1.4)
        this.game.effects.emit(p, 'dust', 12, 2)
        this.rock.visible = false
        this.drop = null
      }
    }
    const f = this.flight
    if (!f) return
    const g = this.game
    f.time = Math.min(f.time + dt, f.when)
    const p = this.rock.position
    const prev = p.clone()
    arc(f.start, f.goal, f.time, f.duration, p)
    this.rock.rotation.x += dt * 1.94
    this.rock.rotation.z += dt * 0.88
    if ((f.dust = (f.dust || 0) - dt) <= 0) {
      f.dust = 0.057
      g.effects.emit(p, 'dust', 1, 1.96, vec(0, 0.57, 0))
      if (f.time < 0.39) g.effects.emit(p, 'stone', 2, 0.34)
    }
    const u = f.time / f.when
    this.outer.material.opacity = 0.76 + 0.24 * sin(13 * f.time)
    this.inner.scale.setScalar(1 - u)
    if (f.time > f.when - 1.45 && !f.sounded) {
      f.sounded = true
      if (g.audio.ctx) g.audio.noise('bandpass', 950, 0.36, 1.4)
    }
    if (f.time < f.when) {
      const hit = {},
        dist = g.w.physics.ray(prev, p, radius, hit, true)
      if (dist >= prev.distanceTo(p) - 0.00001) return
      f.object = hit.object
      p.sub(prev).setLength(dist).add(prev)
    }
    this.impact(p, f.object)
  }
  impact(p, object) {
    const g = this.game
    this.last = p.clone()
    this.impacts++
    this.flight = null
    this.warning.visible = this.rock.visible = false
    const floor = fieldHeight(p.x, p.z)
    const ground = vec(p.x, Math.max(floor, p.y - radius), p.z)
    const h = object?.on && object.building
    if (h && !h.destroyed) {
      this.falls.push(new Collapse(g, h, p))
      g.audio.voice(83, 24, 0.25, 1.48)
      for (const a of [g.hero, ...g.team]) {
        const x = a.pos.x - h.x,
          z = a.pos.z - h.z
        if (
          Math.abs(x * cos(h.yaw) - z * sin(h.yaw)) < h.W * 0.5 + 0.6 &&
          Math.abs(x * sin(h.yaw) + z * cos(h.yaw)) < h.D * 0.5 + 0.6 &&
          a.pos.y < h.H + h.rise + 2
        )
          g.hurt(a, 36, p)
      }
    }
    if (h) {
      g.effects.emit(vec(h.x, floor + 0.04, h.z), 'mark', 1, Math.min(h.W, h.D) * 0.55)
      g.shake = Math.max(g.shake, clamp(blast / (p.distanceTo(g.hero.pos) + 1), 0, 0.47))
    } else g.impact(ground, blast)
    g.effects.emit(p, 'stone', 48, 1.32)
    g.effects.emit(ground, 'dust', 36, 6.2)
    g.effects.emit(ground, 'spark', 21, 2.3)
    g.audio.boom()
    for (const prop of g.props) {
      if (prop.col.on && p.distanceTo(prop.pos) < blast + 1) g.smash(prop)
    }
    for (const a of [g.hero, ...g.team]) {
      const chest = a.pos.clone().add(vec(0, 1, 0))
      const d = p.distanceTo(chest)
      if (d < blast && g.w.physics.ray(p, chest, 0.03, null, true) >= d - 0.05)
        g.hurt(a, Math.round(40 - 26 * (d / blast) ** 2), p)
    }
    if (ground.y - floor > 4.1) return
    const r = seeded(121 + this.impacts),
      obj = new T.Object3D()
    for (let i = 0; i < 16; i++) {
      const a = (i * PI) / 8,
        d = r(1.4, 3.5)
      const x = p.x + d * cos(a),
        z = p.z + d * sin(a)
      obj.position.set(x, fieldHeight(x, z) + 0.026, z)
      obj.scale.set(r(0.26, 0.88), r(0.09, 0.36), r(0.34, 0.86))
      obj.rotation.set(0.1, a, 0.12)
      obj.updateMatrix()
      this.scar.setMatrixAt(((this.impacts - 1) % 12) * 16 + i, obj.matrix)
    }
    this.scar.count = Math.min(192, this.impacts * 16)
    this.scar.instanceMatrix.needsUpdate = true
  }
}
