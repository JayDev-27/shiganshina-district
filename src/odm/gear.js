import * as T from 'three'
import { surfaceY } from '../player/collision.js'
import { vec, cos, sin, damp, clamp, mesh } from '../core/math.js'
const tip = new T.OctahedronGeometry(0.105),
  brass = new T.MeshBasicMaterial({ color: 0xffc55f })
const wire = new T.LineBasicMaterial({ color: 0x202326 })
export class Gear {
  constructor(w, actor) {
    this.w = w
    this.actor = actor
    this.axis = vec()
    this.load = 0
    this.hooks = [-1, 1].map((side) => {
      const line = new T.Line(
        new T.BufferGeometry().setFromPoints(Array.from({ length: 21 }, () => vec())),
        wire,
      )
      line.frustumCulled = false
      w.scene.add(line)
      return { side, line, tip: mesh(w.scene, tip, brass), at: vec(), local: vec(), base: vec() }
    })
    this.release()
  }
  get active() {
    return this.hooks.some((h) => h.on)
  }
  reset() {
    this.release()
    this.gas = this.actor.style.gas
    this.wear = [100, 100]
    this.rechargeDelay = 0
    this.reload = 0
    this.hand = 0
    this.axis.setScalar(0)
    this.load = 0
  }
  release(i) {
    for (const h of i == null ? this.hooks : [this.hooks[i]]) h.on = h.tip.visible = h.line.visible = false
  }
  replace() {
    if (!this.reload && Math.min(...this.wear) < 100) {
      this.reload = 0.76
      return true
    }
    return false
  }
  fire(i) {
    const { camera, physics } = this.w,
      direction = camera.getWorldDirection(vec()),
      result = {}
    const hip = this.actor.pos.clone().add(vec(0, 1, 0))
    const game = this.w.hunt
    const t = game?.lock
    if (t?.live && this.actor === game.hero) {
      const at = game.aim
      const target = at === t.nape ? t.boxes[1] : t.boxes[2 + t.footLock]
      // A locked camera can be offset behind the Scout. Aim from the
      // hip and retain all intervening collisions, including other giants.
      if (physics.ray(hip, at, 0.01, null, t) >= hip.distanceTo(at) - 0.01) return this.attach(i, at, target)
    }
    const reach = 60 + Math.max(0, hip.clone().sub(camera.position).dot(direction))
    const d = physics.ray(
      camera.position,
      camera.position.clone().addScaledVector(direction, reach),
      0.01,
      result,
    )
    return (
      result.object && this.attach(i, camera.position.clone().addScaledVector(direction, d), result.object)
    )
  }
  attach(i, p, b) {
    const h = this.hooks[i],
      dist = p.distanceTo(this.actor.pos.clone().add(vec(0, 1, 0)))
    if (this.gas < 3 || dist < 1 || dist > 60.01 || !b?.on) return false
    this.gas -= 3
    this.rechargeDelay = 0.35
    h.at.copy(p)
    h.b = b
    h.rest = Math.max(0.84, dist - 2.05)
    h.age = 0
    h.speed = 6
    h.sag = 0.057
    h.tension = 0
    h.bone = b.bone || b.owner?.root
    if (h.bone) h.bone.worldToLocal(h.local.copy(p))
    h.on = h.line.visible = h.tip.visible = true
    h.tip.position.copy(p)
    this.w.hunt.effects.emit(p, 'spark', 9, 0.52)
    return true
  }
  // Reeling shortens a unilateral spring. Only radial velocity sees damping.
  pull(dt, boost = false, requestingBoost = boost) {
    const a = this.actor,
      { pos, vel, style } = a
    this.wall = false
    this.axis.setScalar(0)
    this.load = 0
    if (this.reload > 0 && (this.reload = Math.max(0, this.reload - dt)) === 0) {
      this.wear.fill(100)
      this.hand = 0
    }
    const dual = this.hooks.every((h) => h.on)
    for (const h of this.hooks) {
      if (!h.on) continue
      if (h.bone) h.bone.localToWorld(h.at.copy(h.local))
      const base = h.base.copy(pos)
      base.y += 1.02
      const pull = h.at.clone().sub(base),
        d = pull.length()
      if (
        !h.b.on ||
        d > 66 ||
        !this.gas ||
        this.w.physics.ray(base, h.at, 0.005, null, h.b.owner || h.b) < d - 0.18
      ) {
        this.release(this.hooks.indexOf(h))
        continue
      }
      pull.normalize()
      this.axis.add(pull)
      const n = Math.max(1, Math.ceil(dt * 120)),
        step = dt / n
      const cap = h.b.owner && d < h.b.owner.radius + 5 ? 19 : 73
      const speed = style.speed * (boost ? 37 : 24)
      let length = d
      for (let j = 0; j < n; j++) {
        h.age += step
        h.speed = damp(h.speed, speed, 15, step)
        h.rest = Math.max(0.81, h.rest - step * h.speed)
        const along = vel.dot(pull)
        const target = clamp((length - h.rest) * 17 - along * 2.7, 0, cap)
        h.tension = damp(h.tension, target, 42, step)
        vel.addScaledVector(pull, (step * h.tension * (dual ? 0.665 : 1)) / style.mass)
        length -= along * step
      }
      this.load += h.tension * (dual ? 0.665 : 1)
      const b = h.b
      if (d < 1.55 && !b.owner && h.at.y < surfaceY(b, (h.at.x - b.x) * b.c - (h.at.z - b.z) * b.s) - 0.12) {
        this.wall = true
        vel.y = Math.max(vel.y, -0.45)
      }
      h.sag = damp(h.sag, Math.min(1.45, d * (0.004 + 0.048 / (1 + h.tension * 0.17))), 14, dt)
    }
    this.axis.normalize()
    if (this.active || requestingBoost) {
      this.rechargeDelay = 0.35
      this.gas = Math.max(0, this.gas - dt * ((this.active ? (dual ? 9 : 6) : 0) + (boost ? 21 : 0)))
    } else {
      // Count only the part of this frame after the jet has cooled.
      const charging = Math.max(0, dt - this.rechargeDelay)
      this.rechargeDelay = Math.max(0, this.rechargeDelay - dt)
      const rate = (18 + style.regen * 1.5) * (a.grounded ? 1 : 0.42)
      this.gas = Math.min(style.gas, this.gas + charging * rate)
    }
  }
  draw(t) {
    const { root } = this.actor
    for (const h of this.hooks)
      if (h.on) {
        const { at, line, tip, side } = h,
          b = h.base.copy(root.position),
          yaw = root.rotation.y
        b.x += side * 0.29 * cos(yaw)
        b.y += 0.97
        b.z -= side * 0.29 * sin(yaw)
        const socket = this.actor.model?.suit.limbs[side === -1 ? 0 : 1].gear
        if (socket) socket.localToWorld(b.set(side * 0.068, 0.241, -0.061))
        tip.position.copy(at)
        const p = line.geometry.attributes.position
        for (let j = 0; j <= 20; j++) {
          const u = j / 20,
            f = 4 * u * (1 - u)
          p.setXYZ(
            j,
            b.x +
              (at.x - b.x) * u +
              f *
                (0.009 * sin(9 * t + u * 6) + side * 0.081 * Math.exp(-h.age * 8) * sin(28 * u - 60 * h.age)),
            b.y + (at.y - b.y) * u - f * (h.sag || 0),
            b.z + (at.z - b.z) * u,
          )
        }
        p.needsUpdate = true
      }
  }
}
