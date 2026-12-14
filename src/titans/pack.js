import { vent } from './steam.js'
import { clearHands, fitShell, syncShell } from './shell.js'
import { castPose } from './gate-pose.js'
import { muster, approach } from './incoming.js'
import { GiantRig } from './rig.js'
import { blocked, path } from './path.js'
import { vec, cos, sin, hypot, atan2, clamp, PI, seeded, damp, lerp, smoothstep } from '../core/math.js'
import { fieldHeight, south } from '../world/layout.js'
const heights = [
    [3, 5],
    [7, 10],
    [12, 15],
    [8, 12],
    [58, 60],
  ],
  r = seeded(630)
export const names = ['Small', 'Medium', 'Large', 'Abnormal', 'Colossus']
// Columns form outside the kicking arc and converge through the arch.
// Each row gives exterior x/z, final x/z and delay from impact in seconds.
const charge = [
  [3.6, 165, 0.2, 111, 0.59],
  [-4.4, 166, -3.38, 117, 0.47],
  [4.5, 170, 2.8, 119, 0.76],
  [-4.3, 172, -1.66, 125, 0.86],
  [4.1, 176, 2, 129, 1.12],
  [-4.1, 179, -4.16, 134, 1.28],
  [4.7, 182, 4.32, 138, 1.42],
  [-4.4, 186, -0.25, 142, 1.67],
]
export function types(w) {
  if (w === 1) return [0, 0, 0, 1, 0, 1, 0, 1]
  return Array.from({ length: Math.min(12, w + 2) }, (_, i) =>
    w === 10 && !i
      ? 4
      : w >= 5 && i % 4 === 1
        ? 3
        : w >= 3 && i % 3 === 0
          ? 2
          : w >= 2 && i % 2 === 0
            ? 1
            : 0,
  )
}
function volume(owner, bone) {
  return { owner, bone, on: true, c: 1, s: 0, tag: 'giant' }
}
// A separate oriented box follows each moving arm segment. Its length
// projects the joint span onto the street plane. Vertical motion expands the interval.
const shoulder = vec(),
  elbow = vec(),
  wrist = vec()
function limbBox(b, a, z, r, on) {
  const x = z.x - a.x,
    d = z.z - a.z,
    L = hypot(x, d)
  Object.assign(b, {
    x: (a.x + z.x) * 0.5,
    z: (a.z + z.z) * 0.5,
    c: L ? x / L : 1,
    s: L ? -d / L : 0,
    a: L * 0.5 + r,
    b: r,
    base: Math.min(a.y, z.y) - r,
    top: Math.max(a.y, z.y) + r,
    on,
  })
}
function bounds(t) {
  if (t.boss) return syncShell(t)
  const { pos: p, root, boxes, h, nape } = t
  const c = cos(root.rotation.y),
    s = sin(root.rotation.y)
  const put = (i, x, z, base, top, a, b) =>
    Object.assign(boxes[i], { x, z, base, top, a, b, c, s, on: t.live })
  const y = p.y
  const back = h * 0.083
  put(
    0,
    p.x,
    p.z,
    y + h * (t.legs.some(Boolean) ? 0.1 : 0.37),
    Math.max(y + 0.1, nape.y - h * 0.12),
    t.radius,
    h * 0.096,
  )
  put(1, nape.x - s * back, nape.z - c * back, nape.y - h * 0.16, nape.y + h * 0.145, h * 0.099, back)
  for (let i = 0; i < 2; i++) {
    const { arm, fore } = t.rig.limbs[i]
    arm.getWorldPosition(shoulder)
    fore.getWorldPosition(elbow)
    fore.localToWorld(wrist.set(0, -0.38, 0))
    limbBox(boxes[i + 6], shoulder, elbow, h * 0.038, t.live)
    limbBox(boxes[i + 8], elbow, wrist, h * 0.03, t.live)
    const q = t.ankles[i]
    put(i + 2, q.x, q.z, q.y - h * 0.043, q.y + h * 0.206, h * 0.053, h * 0.066)
    const sgn = (i * 2 - 1) * h * 0.062
    put(
      i + 4,
      (q.x + p.x + c * sgn) / 2,
      (q.z + p.z - s * sgn) / 2,
      y + h * 0.12,
      y + h * 0.53,
      h * 0.062,
      h * 0.075,
    )
  }
}
export class Pack {
  pool = []
  constructor(hunt) {
    this.game = hunt
  }
  costume(index, boss) {
    const slot = (this.slots ??= [])
    return (slot[boss ? 12 : index] ??= new GiantRig(this.game.w.scene, index, boss))
  }
  waiting = []
  // A wave may overlap its predecessor. Only vacant slots are recycled,
  // and a fading body holds its slot until the dissolve has finished.
  deploy(stage) {
    this.deployed = true
    this.game.barrage.stock()
    this.game.repair.begin()
    this.create(4, charge.length, 1, false, charge.length, false, stage)
  }
  enqueue(wave) {
    if (this.game.repair.sealed) return
    this.waiting = types(wave)
      .filter((type) => type !== 4 || !this.deployed)
      .map((type, rank) => ({ type, rank, wave }))
    this.admit()
  }
  admit() {
    while (this.waiting.length) {
      let i = this.pool.findIndex((t) => !t.live && !t.dying)
      if (i === -1) i = this.pool.length
      if (i >= 12) return
      const { wave, type, rank } = this.waiting.shift()
      this.create(type, i, wave, false, rank, true)
    }
  }
  spawn(wave, duel = false) {
    const list = duel ? [4] : types(wave)
    this.clear()
    list.forEach((type, i) => this.create(type, i, wave, duel, i, wave > 1 && !duel))
  }
  create(type, i, wave, duel, rank, marching, stage = null) {
    const { w } = this.game
    const boss = type === 4
    let t = this.pool[i]
    if (t) {
      for (const b of t.boxes) {
        const j = w.physics.dynamic.indexOf(b)
        if (j >= 0) w.physics.dynamic.splice(j, 1)
      }
      // Old targets must never point to a replacement in the same slot.
      if (this.game.order === t) this.game.order = null
      if (this.game.lock === t) this.game.lock = null
      for (const shot of this.game.shots) if (shot.target === t) shot.mesh.visible = false
    }
    if (!t || t.boss !== boss) {
      // The boss replaces a regular slot on the final wave. Keep both costumes cached for replays.
      const rig = this.costume(i, boss)
      t = this.pool[i] = {
        rig,
        root: rig.root,
        pos: rig.root.position,
        ankles: [vec(), vec()],
        hand: vec(),
        nape: vec(),
        eyes: vec(),
        vel: vec(),
      }
      const bones = [
        rig.torso,
        rig.head,
        ...['foot', 'leg', 'arm', 'fore'].flatMap((k) => rig.limbs.map((l) => l[k])),
      ]
      t.boxes = bones.map((b) => volume(t, b))
      if (boss) fitShell(t)
    }
    const h = stage?.h ?? r(...heights[type]),
      radius = h * 0.132
    const [x, z] = stage
      ? [stage.pos.x, stage.pos.z]
      : marching
        ? muster(this.game, wave, rank, radius, h)
        : boss
          ? [0, 178]
          : [charge[i][2], charge[i][3]]
    Object.assign(t, {
      h,
      radius,
      type,
      boss,
      id: i,
      wave,
      marching,
      lane: [-1, 1, 0][(rank + wave) % 3],
      live: true,
      dying: 0,
      age: stage?.age ?? 0,
      alert: 60,
      stun: 0,
      blind: 0,
      legs: [0, 0],
      siege: !!stage,
      pins: stage?.pins ?? null,
      transfer: stage?.transfer ?? null,
      lastStep: null,
      footLock: null,
      slam: false,
      flash: 0,
      speed: 0,
      wind: 0,
      rushing: false,
      attack: '',
      turn: 0,
      look: 0,
      route: [],
      repath: 0,
      cool: stage ? 2.6 : duel ? 0.92 : 1 + i * 0.13,
      cycle: i,
      leap: 0,
      steam: 0,
      ventClock: 0,
      jetTimer: 0,
      warning: false,
      state: 'detect',
      window: 0,
      previousPoint: null,
      passSpeed: 0,
      guard: boss ? 280 : 23 + type * 10,
      captive: null,
    })
    t.maxGuard = t.guard
    t.vel.setScalar(0)
    t.rig.hold = t.rig.kneel = t.rig.injured = t.spin = 0
    t.rig.dx = 0
    t.rig.dz = 1
    t.rig.head.rotation.set(0, 0, 0)
    if (boss) for (const l of t.rig.limbs) l.arm.scale.set(0.94, 1.13, 1)
    t.root.visible = true
    t.root.scale.setScalar(h / 1.8)
    t.pos.set(x, fieldHeight(x, z), z)
    t.root.rotation.y = z > this.game.hero.pos.z ? 0 : PI
    t.rig.pose(t, 0, w.camera)
    bounds(t)
    if (boss) this.game.footfalls.sweep(t)
    w.physics.dynamic.push(...t.boxes)
  }
  // The front line starts outside the arch. Integrate a trapezoidal speed
  // profile analytically so every frame rate and a skip yield the same spawn.
  enter(time, duration, dt) {
    const { w, effects, audio } = this.game
    for (const t of this.pool) {
      if (!t.live) continue
      const [outside, origin, lane, dest, delay] = charge[t.id]
      const end = duration - delay
      const seconds = clamp(time - delay, 0, end)
      const accel = 0.39,
        ease = 0.68,
        endSpeed = 3.2
      const speed = (origin - dest - endSpeed * ease * 0.5) / (end - (accel + ease) * 0.5)
      const late = Math.max(0, seconds - end + ease)
      const distance =
        speed * (seconds < accel ? seconds ** 2 / (2 * accel) : seconds - accel * 0.5) -
        ((speed - endSpeed) * late ** 2) / (2 * ease)
      t.speed = speed * Math.min(1, seconds / accel) - ((speed - endSpeed) * late) / ease
      t.rushing = time < duration
      t.age += dt
      t.state = t.speed ? 'chase' : 'detect'
      t.look = -0.093
      t.vel.set(0, 0, -t.speed)
      const z = origin - distance
      const x = lerp(outside, lane, smoothstep(distance, 0, origin - 149))
      if (dt > 0) t.vel.x = (x - t.pos.x) / dt
      t.root.rotation.y = Math.atan2(-t.vel.x, Math.max(0.1, t.speed))
      t.pos.set(x, fieldHeight(x, z), z)
      // The charge carries through the light street barricades. Use the
      // same colliders in the skipped opening and the real-time one.
      for (const prop of this.game.props) {
        if (!prop.col.on || prop.house || prop.store || Math.abs(x - prop.pos.x) > prop.col.a + t.radius)
          continue
        if (t.pos.z > prop.pos.z + prop.col.b + t.radius + 0.51) continue
        if (dt > 0) this.game.smash(prop)
        else prop.root.visible = prop.col.on = false
      }
      // Hold the rear ranks clear of the sweeping foot and let them
      // turn toward the opening as the leading rank moves.
      if (seconds === 0) t.root.rotation.y = 0.082 * outside + 0.061 * sin(t.age + t.id)
      else t.root.rotation.y += 0.082 * outside * (1 - smoothstep(seconds, 0, 0.5))
      t.rig.pose(t, dt, w.camera)
      bounds(t)
      if (t.footfall >= 0 && t.speed > 2) {
        effects.emit(t.ankles[t.footfall], 'dust', 5, 0.8, vec(0, 0.6, 2))
        audio.voice(103 - 4 * t.h, 29, 0.054, 0.24)
      }
    }
  }
  clear() {
    this.game.repair.reset()
    this.deployed = false
    this.game.barrage.reset()
    this.game.footfalls.clear()
    this.waiting.length = 0
    for (const t of this.pool) {
      t.root.visible = t.live = false
      t.dying = 0
      this.free(t)
    }
    this.game.w.physics.dynamic.length = 0
  }
  free(t) {
    if (t.captive) {
      const a = t.captive
      t.captive = null
      a.held = null
      a.immune = 1.1
      a.vel.y = 5
    }
  }
  step(dt) {
    const game = this.game,
      { w, effects } = game
    for (const t of this.pool) {
      if (!t.live && !t.dying) continue
      t.age += dt
      if (t.dying) {
        t.dying = Math.max(0, t.dying - dt)
        if (!t.dying) {
          t.root.visible = false
          continue
        }
      } else this.brain(t, dt)
      if (t.boss) t.rig.limbs[0].arm.scale.set(0.94, 1.13, 1)
      t.rig.pose(t, dt, w.camera)
      if (t.boss) {
        if (t.attack === 'cast' && t.wind) {
          castPose(t)
        }
        clearHands(t)
        if (t.attack === 'cast' && t.wind >= 0.765 && !t.struck) {
          t.struck = true
          game.barrage.release(t)
        }
        game.barrage.hold(t)
      }
      bounds(t)
      if (t.boss && t.live) {
        game.footfalls.sweep(t)
        vent(game, t, dt)
        if (t.slam) {
          const foot = t.rig.limbs[1].foot.localToWorld(vec(0, -0.06, -0.08))
          foot.y = fieldHeight(foot.x, foot.z) + 0.04
          game.shock(foot)
          game.impact(foot, 11)
          t.slam = false
        }
      }
      if (t.footfall >= 0 && !t.dying && t.pos.distanceToSquared(w.camera.position) < 3025) {
        effects.emit(t.ankles[t.footfall], 'dust', t.boss ? 8 : 3, Math.min(2.4, t.h * 0.072))
      }
      if (t.captive) {
        const a = t.captive
        a.pos.copy(t.hand)
        a.pos.y -= 0.6
        w.physics.move(a.pos, 0, 0, 0)
        a.vel.setScalar(0)
        if ((t.hold -= dt) < 0) {
          this.free(t)
          game.hurt(a, 47, t.pos, true)
        }
      }
      if ((t.steam -= dt) <= 0) {
        t.steam = t.dying ? 0.04 : t.boss ? 0.058 : 0.34
        const q = t.pos.clone().add(vec(r(-0.1, 0.1), r(0.28, 0.89), r(-0.09, 0.09)).multiplyScalar(t.h))
        effects.emit(q, 'steam', t.dying ? 6 : 1, t.h * (t.dying ? 0.34 : t.boss ? 0.095 : 0.13))
        for (let i = 0; i < 2; i++) if (t.legs[i]) effects.emit(t.ankles[i], 'steam', 2, t.h * 0.1)
        if (t.boss && !t.dying) {
          const side = sin(19 * t.age) > 0 ? 1 : -1
          const at = t.rig.torso.localToWorld(vec(side * r(0.147, 0.215), 0.592, r(-0.061, 0.052)))
          const wind = vec(side * r(9, 16), r(14, 19), 1.4).applyQuaternion(t.root.quaternion)
          effects.emit(at, 'steam', 4, r(5.5, 10.2), wind)
          if (t.wind) effects.emit(t.ankles[1], 'dust', 2, 6, vec(0, 3, 0))
        }
        if (t.blind) effects.emit(t.eyes, 'steam', 2, 0.48)
      }
    }
  }
  brain(t, dt) {
    const g = this.game,
      { hero, w } = g,
      ph = w.physics
    for (const k of ['cool', 'alert', 'stun', 'blind', 'repath', 'flash']) t[k] = Math.max(0, t[k] - dt)
    t.legs = t.legs.map((v) => Math.max(0, v - dt))
    const a =
      t.captive ||
      g.nearest(
        t.pos,
        [hero, ...g.team].filter((a) => !a.dead && !a.held),
        hero,
        1.55,
      ) ||
      hero
    const p = t.pos,
      dx = a.pos.x - p.x,
      dz = a.pos.z - p.z,
      d = hypot(dx, dz),
      dy = a.pos.y - p.y
    const yaw = atan2(-dx, -dz),
      delta = yaw - t.root.rotation.y
    t.turn = atan2(sin(delta), cos(delta))
    t.look = atan2(dy + 1 - t.h * 0.85, d)
    if (!t.blind && ((d < 60 && Math.abs(t.turn) < 1.16) || d < 12 || g.order === t)) t.alert = 14
    const inbound = p.z > (t.boss ? south + 31 : south - 13)
    const down = t.legs.some(Boolean)
    const old = p.clone()
    if (t.stun || down || t.blind || t.captive) {
      t.state = t.stun ? 'stunned' : down ? 'crippled' : t.blind ? 'blinded' : 'grab'
      if (t.state !== 'grab') this.free(t)
      t.wind = 0
      t.speed = 0
    } else if ((t.siege && !t.wind) || (t.boss && t.wind && t.attack === 'cast')) {
      // A close Scout can bait a stomp. From the district the boss
      // alternates aimed throws with strikes on houses along the road.
      t.state = 'watch'
      t.alert = 60
      t.look = atan2(hero.pos.y + 1 - p.y - t.h * 0.85, Math.hypot(hero.pos.x - p.x, hero.pos.z - p.z))
      t.turn = clamp(atan2(p.x - hero.pos.x, p.z - hero.pos.z), -0.55, 0.55)
      if (t.wind) {
        t.wind += dt / (t.siege ? 4.53 : 3.12)
        if (t.wind >= 1) {
          t.wind = 0
          t.cool = t.siege ? Math.max(5.2, 7.05 - 0.2 * g.wave) : 1.22
        }
      } else if (!t.cool && !g.barrage.flight) {
        t.attack = d < 22 ? 'stomp' : 'cast'
        if (t.attack === 'cast') t.pickup = g.barrage.pick()
        t.wind = 0.001
        t.struck = false
        t.victim = a
      }
      if (t.wind) t.state = 'attack'
    } else if (t.marching && !t.wind && d > Math.max(t.h * 0.6, 15) && inbound) {
      approach(this, t, dt)
      return
    } else if (t.wind) {
      t.wind += dt / (t.boss ? 1.41 : t.type === 3 ? 0.81 : 1.25)
      if (t.attack === 'bite' && t.wind < 0.55)
        this.move(t, -sin(t.root.rotation.y) * dt * 9, -cos(t.root.rotation.y) * dt * 9)
      if (t.wind > 0.54 && !t.struck) {
        t.struck = true
        const victim = t.victim,
          dist = p.distanceTo(victim.pos)
        if (t.attack === 'throw') g.throwStone(t, victim)
        else if (t.boss && t.attack === 'stomp') t.slam = true
        else if (
          !victim.dead &&
          !victim.held &&
          dist < t.h * 0.68 + 2 &&
          (t.attack === 'stomp' ||
            (victim.pos.x - p.x) * sin(t.root.rotation.y) + (victim.pos.z - p.z) * cos(t.root.rotation.y) <
              0.12) &&
          ph.ray(t.eyes, victim.pos.clone().add(vec(0, 1, 0)), 0, null, true) >
            t.eyes.distanceTo(victim.pos) - 1.4
        ) {
          if (t.attack === 'grab' && victim.immune <= 0) {
            t.captive = victim
            t.hold = 3.4
            g.note('grab', victim, t)
            victim.held = t
            victim.escape = 0
            victim.gear.release()
            g.hurt(victim, 10, p)
          } else g.hurt(victim, t.attack === 'stomp' ? 35 : t.attack === 'bite' ? 38 : 24, p)
        }
        if (t.attack === 'stomp' && !t.boss) g.impact(p, t.h * 0.58)
      }
      if (t.wind >= 1) {
        t.wind = 0
        t.cool = t.boss ? r(0.94, 1.82) : r(1, 2.25)
      }
    } else {
      if (t.marching && !inbound) {
        t.marching = false
        t.route = []
        t.repath = 0
      }
      const range = t.h * 0.38 + 1.22
      const chase = t.alert > 0
      const goal = chase
        ? a.pos
        : p.clone().add(vec(sin(0.27 * t.age + t.id) * 6, 0, cos(0.27 * t.age + t.id) * 6))
      const abnormal = t.type === 3
      t.state = chase ? 'chase' : sin(t.age * 0.37 + t.id) > 0.28 ? 'idle' : 'wander'
      if (
        chase &&
        t.cool <= 0 &&
        ((d < range && Math.abs(dy) < t.h) || (abnormal && d < 10) || (t.boss && d < 130)) &&
        Math.abs(t.turn) < 1
      ) {
        t.attack = t.boss
          ? !g.barrage.flight && !g.barrage.drop && (d > 22 || t.cycle++ % 2)
            ? 'cast'
            : 'stomp'
          : abnormal
            ? 'bite'
            : ['swipe', 'grab', 'stomp'][t.cycle++ % 3]
        t.wind = 0.001
        t.state = 'attack'
        if (t.attack === 'cast') t.pickup = g.barrage.excavate(t)
        t.victim = a
        t.struck = false
        if (abnormal) t.leap = 0.83
      } else if (t.state !== 'idle' && (!chase || d > range * 0.68)) {
        if (!t.repath) {
          t.route = path(ph, t, goal)
          t.repath = 0.52 + r(0, 0.32)
        }
        if (t.route.length && hypot(t.route[0].x - p.x, t.route[0].z - p.z) < 0.85) t.route.shift()
        const next = t.route[0] || goal,
          u = vec(next.x - p.x, 0, next.z - p.z).normalize()
        for (const other of this.pool)
          if (other !== t && other.live) {
            const away = p.clone().sub(other.pos)
            away.y = 0
            const margin = t.radius + other.radius + 0.6
            if (away.length() < margin) u.addScaledVector(away.normalize(), 1.23)
          }
        u.normalize().multiplyScalar(
          dt * (chase ? [2.28, 3.43, 3.93, 6.7 + 2.1 * sin(t.age * 4), 3.1][t.type] : 0.72),
        )
        this.move(t, u.x, u.z)
      }
      const turnRate = dt * (abnormal ? 3.1 : t.boss ? 0.51 : 1.21)
      t.spin = damp(
        t.spin,
        clamp(t.turn * 4, -turnRate / Math.max(0.0001, dt), turnRate / Math.max(0.0001, dt)),
        abnormal ? 11 : 7,
        dt,
      )
      t.root.rotation.y += t.spin * dt
    }
    t.leap = Math.max(0, t.leap - dt)
    p.y = fieldHeight(p.x, p.z) + sin((t.leap * PI) / 0.83) * 2.64
    t.vel.subVectors(p, old).divideScalar(Math.max(0.001, dt))
    t.speed = damp(t.speed, hypot(t.vel.x, t.vel.z), 10, dt)
  }
  move(t, x, z) {
    const g = this.game,
      p = t.pos,
      big = t.type === 2 || t.boss
    if (big && !t.boss)
      for (const prop of g.props)
        if (prop.col.on && p.distanceTo(prop.pos) < t.radius + (prop.house ? 3.5 : 1.8)) g.smash(prop)
    if (!blocked(g.w.physics, p.x + x, p.z, t.radius, t.h, big)) p.x += x
    if (!blocked(g.w.physics, p.x, p.z + z, t.radius, t.h, big)) p.z += z
  }
}
