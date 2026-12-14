import { fitShell, syncShell } from '../titans/shell.js'
import { Plumes } from './plumes.js'
import * as T from 'three'
import { vec, seeded, clamp, sin, cos, smoothstep, lerp } from '../core/math.js'
import { south } from '../world/layout.js'
import { stageGiant, gatePose } from '../titans/gate-pose.js'
import { GateFragments } from './fracture.js'

export const CONTACT = 5.72,
  DURATION = 12.4

export function setGate(w, open) {
  w.breach = open
  w.door.visible = w.gateCollider.on = !open
  w.ruins.visible = open
  w.fx.renderer.shadowMap.needsUpdate = true
}

// A live, interruptible opening. Only this clock advances before the handoff.
// The duel and later waves use the same boss costume in the ordinary AI pool.
export class Breach {
  active = false
  time = 0
  constructor(game) {
    this.game = game
    this.light = new T.PointLight(0xffb360, 0, 39)
    this.light.position.set(0, 13, south - 8)
    game.w.scene.add(this.light)
  }
  start() {
    const { pack, w, audio, effects } = this.game
    this.active = true
    this.previous = w.breach
    this.time = 0
    this.steam = 0
    this.r = seeded(6288)
    this.fragments ??= new GateFragments(w)
    this.vapor ??= new Plumes(w)
    this.vapor.clear()
    this.fragments.clear()
    effects.clear()
    setGate(w, false)
    this.giant = stageGiant(pack.costume(0, true))
    const t = this.giant.t
    t.rig = this.giant.rig
    t.boxes = Array.from({ length: 10 }, () => ({}))
    fitShell(t)
    pack.enter(-CONTACT, DURATION - CONTACT, 0)
    this.pose(0, 0)
    w.fx.rush.value = 0
    audio.bell(0.074)
    audio.voice(61, 37, 0.14, 3.6)
    if (audio.ctx) audio.noise('lowpass', 420, 0.32, 2.84)
  }
  pose(time, dt) {
    gatePose(this.giant, time, dt, this.game.w.camera, CONTACT)
    syncShell(this.giant.t)
    this.game.footfalls.sweep(this.giant.t)
    this.game.footfalls.update(dt)
  }
  impact() {
    const { w, effects, audio } = this.game
    setGate(w, true)
    this.fragments.release()
    this.light.position.z = south + 8
    const r = this.r
    for (let i = 0; i < 38; i++) {
      const x = r(-8, 8),
        y = r(3, 21)
      this.vapor.add(x, y, south - 4, x * 0.84, r(-2, 7), r(-34, -11), r(3, 7), r(1.25, 2.84), true, 0.51)
    }
    for (let i = 0; i < 16; i++) {
      const x = r(-7, 7)
      this.vapor.add(x, r(6, 20), south + 5, x * 1.7, r(0, 10), r(8, 21), r(3, 6), r(0.94, 1.7), true, 0.57)
    }
    audio.boom()
    audio.voice(174, 23, 0.51, 1.07)
    if (audio.ctx) {
      audio.noise('bandpass', 900, 0.66, 0.46)
      audio.noise('highpass', 3200, 0.25, 1.47)
    }
    for (let i = 0; i < 24; i++) {
      const r = this.r
      const p = vec(r(-8, 8), r(2, 23), south - 4)
      effects.emit(p, 'dust', 1, r(1.6, 3.4), vec(p.x * 0.88, r(0, 4), r(-22, -13)))
      effects.emit(p, 'spark', 2, r(0.7, 1.6), vec(0, 2, -19))
      audio.voice(r(92, 212), r(27, 51), 0.056, r(0.19, 0.49), r(0, 0.78), 'triangle')
    }
  }
  plumes(dt, u) {
    const { audio, w } = this.game,
      r = this.r,
      vapor = this.vapor
    this.steam -= dt
    while (this.steam <= 0) {
      this.steam += 0.063
      const side = r() < 0.5 ? -1 : 1
      if (u < 1.81) {
        const shoulder = this.giant.rig.torso.localToWorld(vec(side * r(0.134, 0.242), 0.568, 0.042))
        vapor.add(
          shoulder.x,
          shoulder.y,
          shoulder.z,
          side * 9,
          12,
          6,
          r(5.5, 10.7),
          r(1.21, 2.34),
          false,
          0.48,
        )
        if (this.time > 2.31) {
          vapor.add(-9 + side * 6, r(15, 40), south + 31, side * 8, 14, 9, r(6, 12), 1.95, false, 0.43)
          vapor.add(-8 + side * 6, r(6, 10), south + 26, side * 10, 9, 6, r(3.4, 6.2), 1.64, false, 0.22)
        }
        vapor.add(-10 + r(-4, 4), 0.8, south + r(22, 30), side * 7, 4, 3, r(3.6, 6), 1.86, false, 0.245)
        if (this.time < 2.64) vapor.add(-5 + side * r(6, 12), 49, south + 6, side * 4, 11, -2, r(4, 7), 1.53)
      }
      if (u > -0.8 && u < 0.56) {
        const p = this.giant.t.sole
        vapor.add(p.x, p.y, p.z + 2, side * 5, 3, 7, r(2, 4), 1.2, false, 0.34)
      }
      if (u > 0 && u < 5.45) {
        const x = r(-10, 10)
        vapor.add(x, r(1, 20), south + 13, x * 0.36, 10, -4, r(7, 13), r(1.48, 2.72), false, 0.53)
        if (u < 3.08)
          vapor.add(
            side * r(5, 9),
            r(0, 3),
            south - 6 - u * 8,
            side * 5,
            r(2, 5),
            -6,
            r(3.2, 6.35),
            1.76,
            true,
            0.41,
          )
        if (u < 2.4 && r() < 0.31 && audio.ctx) audio.noise('bandpass', r(320, 1980), 0.15, 0.27)
      }
    }
    vapor.update(dt, w.camera)
  }
  camera(target) {
    const { w, ui } = this.game,
      c = w.camera
    const t = this.time,
      u = t - CONTACT
    let fov
    if (t < 2.74) {
      const rise = 1 - (1 - clamp(t / 2.92, 0, 1)) ** 3.45
      c.position.set(-21 + 16 * rise + 1.54 * t, 29 + 23.44 * rise, 92 + 47 * rise + 1.86 * t)
      c.lookAt(-6.3, 48 + 6.31 * rise, south + 18)
      fov = 48 - 22.9 * rise
    } else if (u < -0.405) {
      const k = clamp((t - 2.74) / (CONTACT - 0.405 - 2.74), 0, 1)
      // See the complete silhouette and the plane of the wall in one shot.
      c.position.set(63 - 7 * k, 13 + 5 * k, south + 24 + 9 * k)
      c.lookAt(-4, 29.4, south + 15.5)
      fov = 59 + 7 * k
    } else if (u < 0.19) {
      const k = smoothstep(u, -0.405, 0.19)
      const shock = u < 0 ? 0 : Math.exp(-u * 5)
      c.position.set(21 - 2 * k, 6.3 + 1.6 * k, south + 21 - 3 * k)
      c.lookAt(0, 14.6 + shock * 0.48 * sin(u * 57), south + 9 - 4.7 * k)
      c.rotateZ(-0.065 + 0.036 * k + shock * 0.036 * sin(u * 41))
      fov = 62 + 7 * k
    } else if (u < 2.26) {
      const k = clamp((u - 0.19) / 2.07, 0, 1)
      const kick = Math.exp(-(u - 0.19) * 3.3)
      c.position.set(2.4 - 5 * k, 5.7 - 3.1 * k, south - 30 - 14 * k - 1.3 * (1 - kick))
      c.lookAt(0.38, 12 - 6.8 * k, south)
      c.rotateZ(0.026 * kick * sin(u * 38))
      c.rotateX(0.044 * kick * sin(u * 67))
      c.rotateY(0.023 * kick * cos(u * 53))
      fov = 54 + 6 * smoothstep(k, 0, 0.41)
    } else {
      const lead = this.game.live[0]
      const k = clamp((u - 2.26) / 3.08, 0, 1)
      c.position.set(-3.2 + 6.3 * k, 1.73 + 6.34 * (1 - k) ** 2, lead.pos.z - 14.5 + 5.8 * k)
      c.lookAt(-0.11, lead.h * 0.78, lead.pos.z + 4 - 2 * k)
      fov = 57 - 7 * k
      const handoff = smoothstep(t, DURATION - 1.47, DURATION)
      c.position.lerp(target.position, handoff)
      c.position.x -= 2.93 * sin(Math.PI * handoff)
      c.position.y += 0.75 * sin(Math.PI * handoff)
      c.quaternion.slerp(target.quaternion, handoff)
      fov = lerp(fov, ui.config.fov, handoff)
    }
    c.fov = fov
    c.updateProjectionMatrix()
  }
  update(dt, target) {
    const { audio, w, effects, pack, music } = this.game
    const last = this.time
    this.time = Math.min(this.time + dt, DURATION)
    const u = this.time - CONTACT
    const crossed = (t) => last < t && this.time >= t
    this.pose(this.time, dt)
    if (crossed(1.08) && audio.ctx) audio.noise('bandpass', 1570, 0.29, 2.37)
    if (crossed(2.74)) audio.voice(114, 40, 0.14, 1.23, 0, 'triangle')
    if (crossed(CONTACT - 0.58) && audio.ctx) audio.noise('lowpass', 773, 0.65, 1.49)
    if (crossed(CONTACT - 0.25)) audio.voice(61, 28, 0.14, 1.4)
    if (crossed(CONTACT)) this.impact()
    if (u < 0) pack.enter(u, DURATION - CONTACT, dt)
    if (u >= 0) {
      const h = Math.min(dt, u)
      // Let the blast establish before the fires take hold.
      this.game.w.fires.visible = u > 0.31
      this.game.w.fires.scale.y = smoothstep(u, 0.31, 1.67)
      this.fragments.update(h, this.vapor, audio)
      this.light.position.z = u < 0.19 ? south + 8 : south - 8
      this.light.intensity = (u < 0.19 ? 248 : 842) * Math.exp(-u * 5.4)
      pack.enter(u, DURATION - CONTACT, h)
      if (u > 1.14) music(true)
    }
    this.game.shake = 0
    this.camera(target)
    this.plumes(dt, u)
    effects.update(dt)
    if (this.time >= DURATION) this.finish()
  }
  finish(skipped = false) {
    if (!this.active) return
    const { w, pack, ui, effects } = this.game
    if (skipped) {
      // Finish the same weight transfer and settle fragments, even on skip.
      while (this.time < DURATION) {
        const step = Math.min(DURATION - this.time, this.time < CONTACT + 2 ? 1 / 10 : 1 / 30)
        this.time += step
        this.pose(this.time, step)
      }
      if (!w.breach) setGate(w, true)
      this.fragments.clear()
      effects.clear()
      pack.enter(DURATION - CONTACT, DURATION - CONTACT, 0)
    }
    w.fires.visible = true
    w.fires.scale.y = 1
    this.vapor.clear()
    this.active = false
    pack.deploy(this.giant.t)
    this.light.intensity = 0
    w.fx.renderer.shadowMap.needsUpdate = true
    w.camera.fov = ui.config.fov
    w.camera.updateProjectionMatrix()
    ui.notify('South gate breached  ·  Tab to lock on')
  }
  reset() {
    if (this.active) {
      setGate(this.game.w, this.previous)
      this.game.w.fires.visible = true
      this.game.w.fires.scale.y = 1
      this.giant.rig.root.visible = false
      this.game.effects.clear()
      this.active = false
    }
    this.vapor?.clear()
    this.fragments?.clear()
    this.light.intensity = 0
  }
}
