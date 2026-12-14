import * as T from 'three'
import { Batch } from '../core/batch.js'
import { vec, clamp } from '../core/math.js'
import { south } from '../world/layout.js'
import { setGate } from './breach.js'

// Side towers, winches and lintel go up first. The central passage stays
// wide enough for the largest street giant until the portcullis is released.
function frame(w) {
  return Array.from({ length: 6 }, (_, stage) => {
    const root = new T.Group()
    w.scene.add(root)
    const batch = new Batch(root, w.mat)
    const { box, beam, part } = batch.frame(0, south - 6.35)
    const oak = 0x76412c,
      iron = 0x393235
    for (const s of [-1, 1]) {
      const x = s * 8.24,
        y = stage * 3.2
      for (const k of [-1, 1]) {
        box(x + k * 0.54, y + 1.6, 0, 0.31, 3.25, 0.35, oak, 1)
        box(x + k * 0.54, y + 0.34, 0, 0.37, 0.29, 0.4, iron, 10)
        part('rock', x + k * 0.54, y + 0.34, -0.22, 0.12, 0.12, 0.1, 0xd39346, 10)
        beam(x + k * 0.52, y + 0.34, -0.26, x - k * 0.52, y + 3.11, -0.26, 0.12, 0x986142, 1)
      }
      box(x, y + 3.14, 0, 1.97, 0.24, 1.22, oak, 1)
      if (stage === 5) {
        box(x * 0.5, 19.6, 0, 8.6, 0.57, 0.47, oak, 1)
        beam(x, 16.2, 0, x * 0.62, 19.4, 0, 0.37, oak, 1)
        for (let j = 0; j < 5; j++) box((x * (j + 0.5)) / 5, 19.61, 0, 0.18, 0.68, 0.56, iron, 10)
      }
    }
    batch.finish()
    root.visible = false
    return root
  })
}

export class Rebuild {
  constructor(game) {
    this.g = game
    this.site = vec(0, 0, south - 8)
    this.slots = [-2.2, 2.2, -5, 5].map((x) => vec(x, 0, south - 6.8))
    this.lines = new T.InstancedMesh(
      new T.CylinderGeometry(0.036, 0.036, 1, 7),
      new T.MeshStandardMaterial({ color: 0xb99057 }),
      10,
    )
    this.lines.frustumCulled = false
    game.w.scene.add(this.lines)
    this.reset()
  }
  reset() {
    if (this.active) {
      const { w } = this.g
      w.fires.scale.y = 1
      w.door.position.y = 0
      w.gateCollider.base = 0
      setGate(w, !this.sealed)
    }
    for (const stage of this.frames || []) stage.visible = false
    this.called = false
    this.active = this.ready = this.sealed = this.building = this.blocked = false
    this.lines.count = 0
    this.helpers = this.progress = this.beat = 0
  }
  begin() {
    this.active = true
    this.frames ??= frame(this.g.w)
  }
  get outside() {
    const a = this.g.hero
    return !a.dead && a.pos.z > south + 5
  }
  get near() {
    const p = this.g.hero.pos
    return Math.abs(p.x) < 6.4 && p.z >= south - 13 && p.z <= south - 3 && Math.abs(p.y) < 1.1
  }
  plan(keys) {
    const { hero: a } = this.g
    // An impact can break the player's grip without cancelling the crew's
    // approach. Stop the hoist until the player has regained footing.
    this.called = !!(
      this.ready &&
      !this.sealed &&
      keys.has('KeyF') &&
      !a.dead &&
      Math.abs(a.pos.x) < 8.8 &&
      Math.abs(a.pos.z - this.site.z) < 8 &&
      a.pos.y < 5
    )
    this.building = !!(
      this.ready &&
      !this.sealed &&
      this.near &&
      keys.has('KeyF') &&
      !a.dead &&
      !a.held &&
      !a.hit &&
      !a.cut &&
      !a.spin &&
      a.grounded &&
      !a.gear.active &&
      a.vel.lengthSq() < 2.25
    )
    a.work = this.building
  }
  ropes() {
    const lines = this.lines
    lines.count = 0
    if (!this.building) return
    const o = new T.Object3D(),
      up = vec(0, 1, 0)
    for (const a of [this.g.hero, ...this.g.team]) {
      if (!a.work) continue
      for (const { blade, s } of a.model.suit.limbs) {
        const p = blade.getWorldPosition(vec())
        const pulley = vec((p.x < 0 ? -1 : 1) * 7.2, 3.4 + 0.6 * s, south - 6.25)
        o.position.lerpVectors(p, pulley, 0.5)
        o.scale.y = p.distanceTo(pulley)
        o.quaternion.setFromUnitVectors(up, pulley.sub(p).normalize())
        o.updateMatrix()
        lines.setMatrixAt(lines.count++, o.matrix)
      }
    }
    lines.instanceMatrix.needsUpdate = true
  }
  update(dt) {
    const g = this.g,
      { w } = g
    this.ropes()
    this.helpers = g.team.filter((a) => a.work && !a.dead && !a.held && !a.hit).length
    if (!this.building) {
      this.blocked = false
      return
    }
    const next = this.progress + (dt * (1 + this.helpers * 0.25)) / 40
    const passage = [...g.live, ...g.team].some(
      (t) =>
        !t.dead &&
        Math.abs(t.pos.x) < 9 + (t.radius || 0.45) &&
        Math.abs(t.pos.z - south) < 1.4 + (t.radius || 0.45),
    )
    this.blocked = next >= 0.94 && passage
    const before = this.progress
    this.progress = clamp(next, 0, this.blocked ? Math.max(0.94, this.progress) : 1)
    if (this.progress > before) {
      for (const a of [g.hero, ...g.team]) {
        if (!a.work || a.dead || a.held || a.hit) continue
        if (!a.record.work) g.note('repair', a)
        a.record.work += ((this.progress - before) * (a === g.hero ? 4 : 1)) / (4 + this.helpers)
      }
    }
    w.fires.scale.y = Math.max(0.001, 1 - this.progress * 1.6)
    for (const [i, stage] of this.frames.entries()) {
      if (!stage.visible && this.progress > (i + 0.5) / 9) {
        stage.visible = true
        w.fx.renderer.shadowMap.needsUpdate = true
        for (const x of [-8, 8]) g.effects.emit(vec(x, 3.2 * i + 1, south - 6), 'dust', 7, 1.68)
      }
    }
    if (this.progress > 0.62) {
      w.door.visible = true
      const final = Math.max(0, (this.progress - 0.94) / 0.06)
      w.door.position.y = 25 - 9 * Math.min(1, (this.progress - 0.62) / 0.32) - 16 * final * final
      w.gateCollider.on = true
      w.gateCollider.base = w.door.position.y
    }
    if ((this.beat -= dt) <= 0) {
      this.beat = 0.56
      g.audio.voice(290, 97, 0.055, 0.12)
      for (const a of [g.hero, ...g.team]) {
        if (!a.work) continue
        const p = a.pos.clone().add(vec(0, 1.3, 0.65))
        g.effects.emit(p, 'spark', 4, 0.25)
        g.effects.emit(p, 'dust', 2, 0.36)
      }
    }
    if (this.progress === 1) this.seal()
  }
  seal() {
    const g = this.g,
      { w } = g
    this.lines.count = 0
    this.called = false
    this.sealed = true
    this.building = false
    for (const a of [g.hero, ...g.team]) a.work = false
    w.door.position.y = w.gateCollider.base = 0
    setGate(w, false)
    g.intro.fragments?.clear()
    g.pack.waiting.length = 0
    g.intermission = 0
    // Cut off the reserve column without granting free kills or points.
    for (const t of g.live) {
      if (t.pos.z < south) continue
      g.pack.free(t)
      t.live = false
      t.wind = 0
      t.dying = 1.25
      for (const b of t.boxes) b.on = false
      if (g.order === t) g.order = null
      if (g.lock === t) g.lock = null
    }
    for (const a of g.team) if (!a.dead && a.pos.z > south && !a.held) a.recall = true
    for (let i = -8; i <= 8; i += 2) g.effects.emit(vec(i, 0.45, south - 1), 'dust', 6, 2.56)
    g.note('sealed', g.hero)
    g.points += 1500
    g.audio.bell(0.072)
    g.audio.boom()
    g.ui.notify('Gate sealed  ·  Reinforcements cut off')
  }
}
