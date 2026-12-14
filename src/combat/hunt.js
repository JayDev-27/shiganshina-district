import { Footfalls } from './footfalls.js'
import { Rebuild } from './rebuild.js'
import { Barrage, stores } from './barrage.js'
import { Breach } from './breach.js'
import * as T from 'three'
import { vec, mesh, clamp, sin, cos, hypot } from '../core/math.js'
import { fieldHeight } from '../world/layout.js'
import { Pack } from '../titans/pack.js'
import { effects, outposts } from './effects.js'
import { contact, damage, openNape, samplePass } from './rules.js'
import { fighter, reset, squad, timers, coordinate } from '../scouts/squad.js'
import { score } from '../audio/score.js'
const decrement = (x, d) => Math.max(0, x - d)
export class Hunt {
  active = false
  team = []
  elapsed = 0
  shots = []
  shake = 0
  slow = 0
  stop = 0
  special = 0
  cinema = 0
  boost = 0
  fill = 0
  constructor(w, ui, audio, vel) {
    Object.assign(this, {
      w,
      ui,
      audio,
      music: score(audio),
      effects: effects(w),
      hero: fighter(w, w.avatar, vel),
      ...outposts(w),
    })
    this.props.push(...stores(w))
    this.repair = new Rebuild(this)
    this.barrage = new Barrage(this)
    this.footfalls = new Footfalls(this)
    this.pack = new Pack(this)
    this.intro = new Breach(this)
  }
  // Store outcomes at the instant they resolve. The slot is stable across
  // a uniform swap, while the name identifies the Scout at that moment.
  note(action, actor, target, extra = {}) {
    if (!this.active) return
    this.events.push({
      time: +this.elapsed.toFixed(3),
      wave: this.wave,
      action,
      slot: this.team.indexOf(actor) + 1,
      scout: actor.style.name,
      ...(target ? { enemy: target.id, origin: target.wave, type: target.type } : {}),
      ...extra,
    })
  }
  rescue(a, t) {
    const victim = t.captive
    if (!victim || victim === a || a.dead || a.held) return
    this.note('rescue', a, t, { saved: this.team.indexOf(victim) + 1, remaining: +t.hold.toFixed(2) })
    this.pack.free(t)
    victim.immune = Math.max(victim.immune, 2.6)
    t.stun = Math.max(t.stun, 1.85)
    this.ui.notify(a.style.name + ' rescued ' + (victim === this.hero ? 'you' : victim.style.name))
  }
  get aim() {
    const t = this.lock
    if (!t?.boss || openNape(t)) return t?.nape
    // Hold the selected ankle through a stride, then switch to the other one.
    if (t.footLock == null || t.legs[t.footLock]) {
      const [left, right] = t.ankles
      t.footLock = t.legs[0]
        ? 1
        : t.legs[1]
          ? 0
          : +(this.hero.pos.distanceToSquared(right) < this.hero.pos.distanceToSquared(left))
    }
    return t.ankles[t.footLock]
  }
  get live() {
    return this.pack.pool.filter((t) => t.live)
  }
  nearest(p, list = this.live, first, factor = 1) {
    let best = null,
      d = Infinity
    for (const a of list) {
      const n = a.pos.distanceTo(p) / (a === first ? factor : 1)
      if (n < d) {
        best = a
        d = n
      }
    }
    return best
  }
  clear(a, b) {
    const p = a.clone()
    p.y += 0.85
    return this.w.physics.ray(p, b, 0.01, null, true) >= p.distanceTo(b) - 0.28
  }
  select(i) {
    const a = this.hero,
      other = this.team.find((b) => b.style.id === i)
    const old = a.style.id
    if (i === old) return
    if (other) {
      const fraction = other.gear.gas / other.style.gas
      other.model.select(old)
      other.gear.gas = fraction * other.style.gas
    }
    const gas = a.gear.gas / a.style.gas
    a.model.select(i)
    a.gear.gas = gas * a.style.gas
    if (this.ui.started) this.ui.notify(a.style.name + '  ·  ' + a.style.special)
  }
  toggle(duel = false, opening = false) {
    this.intro.reset()
    this.active = !this.active
    const a = this.hero
    this.pack.clear()
    for (const b of this.team) {
      b.root.visible = false
      b.gear.release()
      b.trails.reset()
    }
    for (const p of this.props) p.root.visible = p.col.on = this.active
    for (const s of this.shots) s.mesh.visible = false
    Object.assign(this, {
      shockwaves: [],
      events: [],
      order: null,
      lock: null,
      regroup: 0,
      flare: 0,
      elapsed: 0,
      duel,
      wave: duel ? 10 : 1,
      points: 0,
      combo: 0,
      chain: 0,
      kills: 0,
      intermission: 0,
      waveStart: 0,
      win: false,
      cinema: 0,
      slow: 0,
      boost: 0,
      special: 0,
      stop: 0,
      shake: 0,
    })
    reset(a)
    for (const actor of [a, ...this.team]) actor.record = { kills: 0, work: 0 }
    this.w.fx.renderer.shadowMap.needsUpdate = true
    if (!this.active) {
      this.ui.notify('Returned to free roam')
      return
    }
    if (duel) a.pos.set(25, fieldHeight(25, 222) + 0.04, 222)
    else a.pos.set(1.3, 0.02, 93)
    if (!this.team.length)
      for (let j = 1; j < 5; j++) this.team.push(fighter(this.w, this.w.actor((a.style.id + j) % 6)))
    this.team.forEach((b, i) => {
      reset(b)
      b.record = { kills: 0, work: 0 }
      const side = (i % 2 ? 1 : -1) * (i < 2 ? 2.1 : 4.55)
      b.pos.set(1.3 + side, 0, i < 2 ? 90.63 : 88.62)
      if (duel) {
        b.pos.set(25 + side, 0, i < 2 ? 226 : 228)
        b.pos.y = fieldHeight(b.pos.x, b.pos.z) + 0.03
      }
      b.root.rotation.y = duel ? 0 : Math.PI
    })
    this.pack.spawn(this.wave, duel)
    if (opening && !duel) this.intro.start()
    else if (!duel) this.ui.notify('Gate breached  ·  Tab to lock on')
  }
  noise(range) {
    for (const t of this.live) if (t.pos.distanceTo(this.hero.pos) < range) t.alert = 19
  }
  impact(p, size) {
    this.effects.emit(p, 'mark', 1, size * 0.57)
    this.effects.emit(p, 'ring', 1, size)
    this.effects.emit(p, 'dust', 12, size * 0.31)
    this.shake = Math.max(this.shake, clamp(size / (p.distanceTo(this.hero.pos) + 1), 0, 0.47))
    this.audio.voice(118, 33, 0.19, 0.48)
  }
  smash(prop, point = prop.pos) {
    if (!prop.col.on) return
    if (prop.house) this.footfalls.collapse(prop, point)
    else prop.root.visible = prop.col.on = false
    for (const a of [this.hero, ...this.team]) {
      a.gear.hooks.forEach((hook, i) => {
        if (hook.on && hook.b === prop.col) a.gear.release(i)
      })
    }
    this.effects.emit(
      prop.pos,
      'stone',
      prop.house || prop.store ? 66 : 16,
      prop.house || prop.store ? 1.6 : 0.72,
    )
    this.impact(prop.pos, prop.house ? 6 : 2.7)
    this.w.fx.renderer.shadowMap.needsUpdate = true
  }
  shock(p) {
    this.effects.emit(p, 'ring', 1, 32)
    this.effects.emit(p, 'stone', 26, 1.32)
    this.shockwaves.push({ p: p.clone(), radius: 0 })
  }
  advanceShocks(dt) {
    for (const wave of this.shockwaves) {
      const r = wave.radius
      wave.radius += (dt * 32) / 0.77
      for (const a of [this.hero, ...this.team]) {
        const d = Math.hypot(a.pos.x - wave.p.x, a.pos.z - wave.p.z)
        if (
          d >= r &&
          d < Math.min(32, wave.radius) &&
          a.pos.y - fieldHeight(a.pos.x, a.pos.z) < 2.5 &&
          this.clear(a.pos, wave.p)
        )
          this.hurt(a, Math.round(42 - (18 * d) / 32), wave.p)
      }
    }
    this.shockwaves = this.shockwaves.filter((w) => w.radius < 32)
  }
  projectile(start, to, seconds, target = null) {
    let s = this.shots.find((v) => !v.mesh.visible)
    if (!s) {
      const m = mesh(this.w.scene, new T.DodecahedronGeometry(), new T.MeshStandardMaterial())
      s = { mesh: m, v: vec() }
      this.shots.push(s)
    }
    const m = s.mesh
    m.visible = true
    m.position.copy(start)
    m.material.color.setHex(target ? 0xffcd67 : 0x806957)
    m.material.emissive.setHex(target ? 0xff8623 : 0)
    m.scale.setScalar(target ? 0.17 : 1.05)
    Object.assign(s, { target, life: seconds })
    s.v.subVectors(to, start).divideScalar(seconds)
    s.v.y += 10 * seconds
  }
  throwStone(t, a) {
    this.projectile(t.hand, a.pos.clone().addScaledVector(a.vel, 0.6), 1.84)
  }
  hurt(a, hp, from, force = false, heat = false) {
    if (a.dead || (a.immune && !force)) return
    a.hp = Math.max(0, a.hp - hp)
    a.recovery = 6
    a.immune = a === this.hero ? 1.55 : 1.4
    a.hit = heat ? 0.12 : 0.36
    // A burn interrupts recovery, but the Scout keeps the line to escape.
    if (!heat || !a.hp) {
      a.gear.release()
      a.vel.subVectors(a.pos, from).normalize().multiplyScalar(9)
      a.vel.y = 5
    }
    if (a === this.hero) {
      this.shake = heat ? 0.12 : 0.46
      this.audio.voice(171, 51, 0.22, 0.36)
    }
    if (!a.hp) {
      this.note('fell', a)
      a.dead = 0.001
      if (a.held) this.pack.free(a.held)
      if (a === this.hero) {
        this.lock = null
        this.combo = 0
        this.points = Math.max(0, this.points - 150)
      }
    }
  }
  escape() {
    const a = this.hero
    if (a.held && ++a.escape >= 6) {
      a.held.stun = 1.25
      this.pack.free(a.held)
      this.ui.notify('Escaped')
    }
  }
  strike(a, t, hit, bonus = 1, passSpeed = 0) {
    if (!t.live || !hit) return
    const { gear } = a,
      player = a === this.hero
    let i = gear.hand++ % 2
    if (!gear.wear[i]) i = 1 - i
    const wear = gear.wear[i]
    if (!wear && bonus === 1) return
    const speed = passSpeed || a.vel.distanceTo(t.vel)
    if (player) t.window = 0
    const alignment = cos(a.root.rotation.y - t.root.rotation.y + (a.cut - 0.18) * 2)
    let power = damage(speed, alignment, wear, a.style.damage) * bonus
    if (!player)
      power *=
        t.boss && !this.order && !this.flare
          ? 0.47
          : this.flare
            ? 1.03
            : this.repair.called || this.order === t
              ? 0.94
              : this.hero.style.id === 3
                ? 0.85
                : 0.67
    this.note('hit', a, t, { part: hit })
    const bad = hit === 'body' || (hit === 'nape' && !openNape(t))
    if (bonus === 1) gear.wear[i] = Math.max(0, wear - (bad ? 32 + speed : hit === 'nape' ? 9 : 14))
    if (!gear.wear[0] && !gear.wear[1]) gear.replace()
    const p =
      hit === 'nape'
        ? t.nape
        : hit === 'eyes'
          ? t.eyes
          : hit === 'body'
            ? a.pos
            : t.ankles[+(hit === 'right')]
    t.flash = 0.15
    this.effects.emit(p, 'spark', 18, 0.88)
    this.audio.voice(1580, 249, 0.085, 0.21, 0, 'triangle')
    if (player) {
      this.stop = 0.043
      this.shake = 0.15
    }
    if (t.captive) this.rescue(a, t)
    if (bad) {
      if (player)
        this.ui.notify(
          !gear.wear[i]
            ? gear.reload
              ? 'Replacing blades'
              : 'Blade snapped  ·  R to replace'
            : t.boss
              ? 'Cripple both ankles'
              : 'Body hit  ·  Circle behind',
        )
      return
    }
    if (hit !== 'nape') {
      const wait = 8 + Math.random() * 7
      if (hit === 'eyes') t.blind = wait
      else t.legs[+(hit === 'right')] = wait
      if (t.boss && hit !== 'eyes' && this.lock === t) {
        // A wingman can expose the neck while the player is still reeling.
        // Retire the old anchor before the steering switches targets.
        const playerGear = this.hero.gear
        for (const [i, h] of playerGear.hooks.entries()) {
          if (!h.on || h.b.owner !== t) continue
          if (h.b !== t.boxes[2 + (hit === 'right')] && !openNape(t)) continue
          playerGear.release(i)
          if (!player && openNape(t) && this.clear(this.hero.pos, t.nape))
            playerGear.attach(i, t.nape, t.boxes[1])
        }
      }
      if (player)
        this.ui.notify(
          hit === 'eyes' ? 'Blinded' : t.boss && openNape(t) ? 'Nape exposed  ·  Reel again' : 'Leg crippled',
        )
      return
    }
    if (t.siege && !this.repair.outside && power >= t.guard) {
      t.guard = 1
      this.ui.notify('Cross the south gate to finish the Colossus')
      return
    }
    t.guard = Math.max(0, t.guard - power)
    if (t.guard > 0) {
      if (player) this.ui.notify('Nape  ·  ' + Math.ceil(t.guard) + ' remaining')
      return
    }
    t.live = false
    t.dying = 1.72
    t.state = 'dead'
    t.wind = 0
    for (const b of t.boxes) b.on = false
    if (this.order === t) this.order = null
    if (this.lock === t) this.lock = null
    this.chain = 6
    this.combo++
    this.kills++
    a.record.kills++
    this.note('kill', a, t)
    const swift = speed > 13
    this.points += Math.round(t.h * 25 * (swift ? 2 : 1) * (1 + 0.25 * (this.combo - 1)))
    if (player && swift && this.ui.config.killCam) {
      this.cinema = 0.4
      a.cut = Math.min(a.cut, 0.294)
    }
    this.effects.emit(t.nape, 'steam', 36, t.h * 0.36)
    this.effects.emit(t.nape, 'spark', 24, 0.56)
    this.audio.noise('bandpass', 710, 0.48, 1)
    if (t.siege) {
      this.repair.ready = true
      // The fall staggers the vanguard near the breach. This buys time
      // to get back to the winches, but leaves the rest of the wave live.
      for (const enemy of this.live) {
        if (enemy.pos.distanceTo(t.pos) < 48) enemy.stun = Math.max(enemy.stun, 4.5)
      }
      this.ui.notify('Colossus down  ·  Return to the inner gate and hold F')
      return
    }
    this.ui.notify((swift ? 'Velocity ×2  ·  ' : '') + a.style.name + '  ·  Nape strike')
  }
  slash(spin = false) {
    const a = this.hero
    if (a.held || a.dead || a.gear.reload) return
    if (a.cool && !spin) {
      if (a.cool <= 0.14) a.buffered = 0.16
      return
    }
    if (!Math.max(...a.gear.wear)) {
      this.ui.notify('R  ·  Replace blades')
      return
    }
    a.buffered = 0
    a.connected = false
    a.trailSide *= -1
    a.cut = 0.36
    a.cool = 0.375
    this.audio.noise('bandpass', 2200, 0.27, 0.34)
    this.sweep(spin)
  }
  sweep(spin = false) {
    const a = this.hero
    for (const t of this.live) {
      const hit = t.window > 0 ? 'nape' : contact(a, t)
      // A grazing approach can still turn into a clean pass over the next
      // few frames. Commit a body impact only after the leading edge.
      if (hit === 'body' && a.cut > 0.25 && !spin) continue
      const point =
        hit === 'nape'
          ? t.nape
          : hit === 'eyes'
            ? t.eyes
            : hit === 'left'
              ? t.ankles[0]
              : hit === 'right'
                ? t.ankles[1]
                : t.pos
      if (!hit || !this.clear(a.pos, point)) continue
      this.strike(a, t, hit, 1, t.window > 0 ? t.passSpeed : 0)
      a.connected = true
      if (!spin) break
    }
  }
  command(key) {
    const a = this.hero
    const ray = this.w.camera.getWorldDirection(vec()),
      origin = this.w.camera.position,
      result = {}
    if (key === 'KeyX' || key === 'KeyT')
      this.w.physics.ray(origin, origin.clone().addScaledVector(ray, 65), 0, result)
    const t = this.lock || result.object?.owner || this.nearest(a.pos)
    if (key === 'KeyR') {
      if (a.gear.replace()) this.audio.voice(1870, 405, 0.13, 0.46)
      else if (!a.gear.reload) this.ui.notify('Blades ready')
      return
    }
    if (key === 'Tab') {
      this.lock = this.lock ? null : t
      return
    }
    if (!this.active) return
    if (key === 'KeyY') {
      this.regroup = 8
      this.order = null
      this.ui.notify('Squad  ·  Regroup')
      return
    }
    if (key === 'KeyT' && t) {
      this.order = t
      this.orderUntil = this.elapsed + 12
      this.regroup = 0
      this.ui.notify('Squad  ·  Focus target')
      return
    }
    if (key !== 'KeyX' || this.special || a.dead || a.held) return
    const id = a.style.id
    if (id > 1 && (!t || t.nape.distanceTo(a.pos) > (id === 2 ? 32 : 60) || !this.clear(a.pos, t.nape))) {
      this.ui.notify('Move into clear range')
      return
    }
    if (id === 2 && (!openNape(t) || !Math.max(...a.gear.wear))) {
      this.ui.notify('Expose the nape and equip blades')
      return
    }
    this.special = [12, 10, 22, 15, 13, 18][id]
    this.audio.voice(218, 741, 0.16, 0.4)
    this.ui.notify(a.style.special)
    if (id === 0) {
      this.boost = 4
      a.vel.addScaledVector(ray, 14)
      a.vel.y = Math.max(a.vel.y, 3)
      this.effects.emit(a.pos, 'steam', 12, 0.72, ray.clone().multiplyScalar(-3))
    }
    if (id === 1) {
      a.spin = 0.86
      this.slash(true)
    }
    if (id === 2) {
      this.slow = 1.05
      a.cut = 0.36
      this.lock = t
      this.effects.emit(t.nape, 'spark', 30, 2)
      this.strike(a, t, 'nape', 50)
    }
    if (id === 3) {
      this.regroup = 0
      this.flare = 10
      this.order = t
      this.orderUntil = this.elapsed + 10
      this.effects.emit(t.nape, 'flare', 22, 2.7, vec(0, 7, 0))
      this.noise(190)
    }
    if (id === 4) {
      t.stun = 5
      if (t.captive) this.rescue(a, t)
    }
    if (id === 5) {
      const origin =
        a.gear.hooks.find((h) => h.on && h.b.owner === t)?.at || a.root.localToWorld(vec(0.25, 1, -0.14))
      this.projectile(origin, t.nape, 0.39, t)
      this.noise(120)
    }
  }
  clock(dt) {
    const speed = this.stop ? 0 : this.cinema ? 0.22 : this.slow ? 0.38 : 1
    for (const k of ['stop', 'cinema', 'slow']) this[k] = decrement(this[k], dt)
    return dt * speed
  }
  update(dt, keys, jet) {
    const a = this.hero
    this.elapsed += dt
    if (this.order && this.elapsed >= this.orderUntil) this.order = null
    timers(a, dt)
    for (const k of ['special', 'shake', 'boost', 'chain', 'flare', 'regroup'])
      this[k] = decrement(this[k] || 0, dt)
    if (!this.chain) this.combo = 0
    if (a.buffered) {
      a.buffered = decrement(a.buffered, dt)
      if (!a.cool) this.slash()
    }
    if (a.spin && a.cut < 0.09) this.slash(true)
    if ((jet || a.gear.active) && this.elapsed >= (this.jetTime || 0)) {
      this.jetTime = this.elapsed + 0.074
      this.audio.noise('highpass', 3400, 0.094, 0.19)
      this.noise(43)
      for (const side of [-1, 1]) {
        const p = a.root.localToWorld(vec(side * 0.28, 0.89, 0.19))
        this.effects.emit(p, 'steam', 2, 0.47, a.vel.clone().multiplyScalar(-0.24))
      }
    } else if (this.elapsed < 0.075) this.jetTime = 0
    this.supply = this.supplies.find((p) => p.pos.distanceTo(a.pos) < 2.65)
    for (const { gem } of this.supplies) {
      gem.rotation.y = this.elapsed
      gem.position.y = 1.56 + 0.12 * sin(this.elapsed * 3)
    }
    if (this.supply && keys.has('KeyF') && !a.dead && !a.held) {
      if (this.fill < 1 && (this.fill += dt / 0.94) >= 1) {
        a.hp = 100
        a.recovery = 0
        a.gear.reset()
        this.ui.notify('Resupplied')
        this.audio.bell(0.024)
      }
    } else this.fill = 0
    this.intro.fragments?.update(dt)
    this.effects.update(dt)
    if (!this.active) return
    this.music(this.live.some((t) => t.pos.distanceTo(a.pos) < 16))
    if (a.dead > 3) {
      const safe = this.repair.sealed
        ? this.supplies.filter((s) => s.pos.z < this.repair.site.z)
        : this.supplies
      const p = this.nearest(a.pos, safe).pos
      reset(a)
      a.pos.copy(p)
      a.pos.x += 1.74
      this.note('return', a)
      a.immune = 4
      this.ui.notify('Respawned  ·  −150 points')
    }
    this.pack.step(dt)
    this.footfalls.update(dt)
    this.advanceShocks(dt)
    this.barrage.update(dt)
    if (!a.held && !a.dead) this.w.physics.move(a.pos, 0, 0, 0)
    for (const t of this.pack.pool) if (t.live) samplePass(a, t, dt)
    if (!a.connected && !a.dead && !a.held && !a.gear.reload && a.cut > 0.107 && a.cut < 0.36) this.sweep()
    this.repair.plan(keys)
    coordinate(this)
    this.team.forEach((b, i) => squad(this, b, i, dt))
    for (const s of this.shots) {
      if (!s.mesh.visible) continue
      const p = s.mesh.position,
        prev = p.clone()
      p.addScaledVector(s.v, dt)
      s.v.y -= 20 * dt
      s.mesh.rotation.x += dt * 6
      const occluded = this.w.physics.ray(prev, p, 0, null, true) < p.distanceTo(prev) - 0.001
      if ((s.life -= dt) > 0 && p.y > fieldHeight(p.x, p.z) && !occluded) continue
      s.mesh.visible = false
      this.effects.emit(p, 'stone', 16, 0.68)
      this.effects.emit(p, 'spark', 26, 2)
      this.impact(vec(p.x, fieldHeight(p.x, p.z), p.z), 5)
      if (s.target) {
        if (!occluded && s.target.nape.distanceTo(p) < 5) this.strike(a, s.target, 'nape', 6)
      } else
        for (const victim of [a, ...this.team]) if (p.distanceTo(victim.pos) < 5) this.hurt(victim, 38, p)
    }
    if (a.hit || a.dead || a.held) this.repair.plan(keys)
    this.repair.update(dt)
    this.reinforce(dt)
  }
  reinforce(dt) {
    if (this.win || (this.duel && this.live.length)) return
    if (this.repair.sealed) {
      if (!this.live.length) {
        this.win = true
        this.ui.notify('District secured')
      }
      return
    }
    if (this.repair.active && this.wave === 10 && !this.live.length && !this.pack.waiting.length) return
    this.pack.admit()
    if (this.pack.waiting.length) return
    const remaining = this.live.length
    if (!remaining || (this.wave < 10 && remaining === 1 && this.live[0].siege)) {
      if (!this.intermission) this.intermission = 4
      if ((this.intermission -= dt) > 0) return
      this.intermission = 0
      if (this.wave === 10) {
        this.win = true
        this.ui.notify('District secured')
        return
      }
    } else {
      if (this.wave === 10 || remaining >= 12) return
      // Send the next company while the defenders are still fighting.
      // A full roster waits for a free slot instead of replacing a survivor.
      if (this.elapsed - this.waveStart < Math.max(16, 25 - this.wave)) return
      if (!this.pack.pool.some((t) => !t.live && !t.dying) && this.pack.pool.length >= 12) return
    }
    this.waveStart = this.elapsed
    this.pack.enqueue(++this.wave)
    this.audio.bell(0.058)
    this.ui.notify('Wave ' + this.wave + '  ·  South road')
  }
}
