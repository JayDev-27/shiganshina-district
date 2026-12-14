import { fieldHeight, south } from '../world/layout.js'
import { blocked, path } from '../titans/path.js'
import { trails } from '../combat/trails.js'
import { bank } from '../odm/flight.js'
import { vec, damp, cos, sin, atan2, clamp } from '../core/math.js'
import { Gear } from '../odm/gear.js'
import { collapse, contact, openNape } from '../combat/rules.js'
export function fighter(w, model, vel = vec()) {
  const actor = {
    model,
    trails: trails(w.scene),
    root: model.root,
    pos: model.root.position,
    get style() {
      return model.style
    },
    vel,
    grounded: true,
  }
  actor.gear = new Gear(w, actor)
  reset(actor)
  return actor
}
export function reset(a) {
  Object.assign(a, {
    work: false,
    job: null,
    target: null,
    passSide: 0,
    attackPath: null,
    recall: false,
    route: null,
    routeTime: 0,
    hp: 100,
    exposure: 0,
    recovery: 0,
    dead: 0,
    held: null,
    hit: 0,
    immune: 0,
    cut: 0,
    buffered: 0,
    trailSide: 1,
    connected: false,
    flank: 0,
    tilt: 0,
    roll: 0,
    spin: 0,
    fall: null,
    cool: 0,
    grounded: true,
    reel: 0,
  })
  a.vel.setScalar(0)
  a.gear.reset()
  a.trails.reset()
  a.root.visible = true
}
export function pose(a, armed) {
  return {
    armed: armed && !a.work,
    work: a.work,
    wear: a.gear.wear,
    hooks: a.gear.hooks,
    cut: a.cut / 0.36,
    draw: a.gear.reload / 0.76,
    spin: a.spin / 0.86,
    hit: a.hit / 0.36,
    roll: a.roll / 0.55,
    fall: a.fall,
    bank: a.tilt,
    side: a.trailSide,
    velocity: a.vel,
    tension: clamp(a.gear.load / 60, 0, 1),
  }
}
export function timers(a, dt) {
  for (const k of ['hit', 'immune', 'cut', 'roll', 'spin', 'cool', 'reel']) a[k] = Math.max(0, a[k] - dt)
  if (a.dead) {
    a.dead += dt
    if (a.dead <= 3) collapse(a, dt)
    return
  }
  if (a.held) return
  const healing = Math.max(0, dt - a.recovery)
  a.recovery = Math.max(0, a.recovery - dt)
  if (a.hp < 100) a.hp = Math.min(100, a.hp + healing * 3)
}

export const returnDelay = 12
// Rejoin on clear ground near the formation, even if the leader is airborne.
// Prefer an unoccupied position outside the immediate reach of enemies.
function rejoin(g, a, i) {
  const { hero, w } = g
  let best,
    score = -Infinity
  for (let n = 0; n < 36; n++) {
    const angle = hero.root.rotation.y + (i - 1) * 1.3 + n * 2.4
    const radius = 4 + n * 0.42
    const x = hero.pos.x + sin(angle) * radius,
      z = hero.pos.z + cos(angle) * radius
    if (g.repair.sealed && z > south - 1.5) continue
    if (blocked(w.physics, x, z, 0.58, 1.94, false)) continue
    const p = vec(x, fieldHeight(x, z) + 0.04, z)
    if (g.team.some((b) => b !== a && !b.dead && p.distanceTo(b.pos) < 1.45)) continue
    let safety = 1
    for (const t of g.live)
      safety = Math.min(safety, (t.pos.distanceTo(p) - t.radius) / Math.max(7, 0.42 * t.h))
    if (safety <= 0) continue
    const rank = 20 * safety - radius
    if (rank > score) {
      score = rank
      best = p
    }
    if (safety === 1) break
  }
  if (!best) {
    best = g
      .nearest(
        hero.pos,
        g.supplies.filter((s) => !g.repair.sealed || s.pos.z < south),
      )
      .pos.clone()
    best.x += 1.74
  }
  reset(a)
  a.pos.copy(best)
  g.note('return', a)
  a.immune = 2.5
  a.cool = 1.2
  a.root.rotation.y = hero.root.rotation.y
  w.physics.move(a.pos, 0, 0, 0)
  g.effects.emit(a.pos, 'dust', 5, 0.64)
}
// Allocate one rescuer per captive, then split cover and work details.
// Focus overrides normal flank assignments. Regroup pulls everyone back.
export function coordinate(g) {
  const live = g.live,
    used = new Map(),
    crew = g.team.filter((a) => !a.dead && !a.held)
  const site = g.repair.called
  for (const a of g.team) {
    a.job = null
    a.target = null
    a.work = false
  }
  // Send the nearest available Scout first, then back up the leader
  // if a second rescuer is free. Never cancel another captive's rescue.
  for (const t of live) {
    if (!t.captive || !crew.length) continue
    const a = g.nearest(t.hand, crew)
    a.target = t
    crew.splice(crew.indexOf(a), 1)
  }
  if (g.hero.held && crew.length) {
    const cover = g.nearest(g.hero.held.hand, crew)
    cover.target = g.hero.held
    crew.splice(crew.indexOf(cover), 1)
  }
  const inRange = live.filter(
    (t) =>
      t.pos.distanceTo(g.hero.pos) < (site ? 23 : 48) ||
      (t.boss && !site && (g.duel || t.nape.distanceTo(g.hero.pos) < 37)),
  )
  const guards = site && inRange.length && !g.regroup ? Math.min(2, crew.length) : 0
  for (const [index, a] of crew.entries()) {
    if (site && index >= guards) {
      a.job = g.repair.slots[g.team.indexOf(a)]
      continue
    }
    if (g.regroup) continue
    if (!site && g.order?.live) {
      a.target = g.order
      continue
    }
    if (!site && g.elapsed < (g.duel ? 0.48 + index * 0.23 : 2.7 + index * 0.48)) continue
    let best = Infinity
    for (const t of inRange) {
      if (t === g.lock && !t.boss && !site && inRange.length > 1 && !t.captive) continue
      const cost =
        (site ? t.pos.distanceTo(g.hero.pos) * 2 + 0.1 * a.pos.distanceTo(t.pos) : a.pos.distanceTo(t.pos)) +
        18 * (used.get(t) || 0) +
        (a.previous === t ? -6 : 0)
      if (cost < best) {
        a.target = t
        best = cost
      }
    }
    if (a.target) used.set(a.target, (used.get(a.target) || 0) + 1)
    a.previous = a.target
  }
}
export function squad(g, a, i, dt) {
  const { w, hero } = g,
    { pos, root, gear, vel } = a
  timers(a, dt)
  if (a.dead >= returnDelay || a.recall) rejoin(g, a, i)
  if (a.dead > 3) {
    root.visible = false
    return
  }
  const leader = g.order?.live ? g.order : null
  const t = a.target?.live ? a.target : null
  const captive = t?.captive
  if (a.pursuit !== t) {
    gear.release()
    a.reel = 0
    a.pursuit = t
    a.attackPath = null
  }
  if (a.held || a.dead) gear.release()
  else {
    const alpha = hero.root.rotation.y,
      back = i < 2 ? 2.37 : 4.38,
      side = (i % 2 ? 1 : -1) * (i < 2 ? 2.1 : 4.55)
    const goal = hero.pos
      .clone()
      .add(vec(cos(alpha) * side + sin(alpha) * back, 0, cos(alpha) * back - sin(alpha) * side))
    if (a.job) goal.copy(a.job)
    const urgent = !!(leader || captive || g.repair.called)
    const runIn = a.job && Math.hypot(a.job.x - pos.x, a.job.z - pos.z) > 4 && gear.gas > 4
    if (runIn) {
      // Fly over the street fight and brake over the assigned winch.
      const remaining = Math.hypot(a.job.x - pos.x, a.job.z - pos.z)
      goal.y = Math.min(10, (remaining - 4) * 0.48)
      if (remaining > 16 && !gear.active && !a.reel && pos.z < south - 10) {
        const anchor = vec(Math.sign(goal.x) * 12, 14, south)
        const hip = pos.clone().add(vec(0, 1, 0)),
          hit = {}
        const d = w.physics.ray(hip, anchor, 0.05, hit, true)
        if (hit.object && d > 9 && d < 60) {
          anchor.sub(hip).setLength(d).add(hip)
          gear.attach(i % 2, anchor, hit.object)
        }
        a.reel = 1.25
      }
      if (remaining < 16) gear.release()
    }
    let flight = false
    if (t) {
      const d = pos.distanceTo(t.pos),
        y = t.root.rotation.y
      const rear = vec(sin(y), 0, cos(y)),
        side = vec(cos(y), 0, -sin(y))
      const down = t.legs.some(Boolean)
      const dir = pos.clone().sub(down ? t.nape : t.pos)
      const behind = dir.dot(rear) > 0.05
      const flank = (i % 2 ? -1 : 1) * (behind ? 0.43 : t.radius + 2.5)
      goal.copy(t.nape).addScaledVector(rear, 1.21).addScaledVector(side, flank)
      goal.y -= down ? 0.28 : 0.72
      const foot = t.legs[0] ? 1 : t.legs[1] ? 0 : i % 2
      if (!openNape(t)) {
        goal.copy(t.ankles[foot])
        goal.z += t.radius * 0.51
      }
      if (captive) {
        goal.copy(t.hand)
        goal.y -= 0.8
      }
      if (t.boss && !captive) {
        const wing = i % 2 ? 1 : -1
        // Two independent high lines start before the ankles give way.
        // Wing scouts intercept the eyes, then cut behind the lowered head.
        const exposed = openNape(t)
        const climb =
          exposed || (i >= 2 && g.team.slice(0, 2).some((b) => !b.dead && !b.held && b.target === t))
        const aim = climb ? (exposed || i === 3 || t.blind ? t.nape : t.eyes) : t.ankles[foot]
        if (a.attackPath !== aim) {
          gear.release()
          a.reel = 0
          a.attackPath = aim
          a.passSide = 0
        }
        flight = climb
        const anchor = aim.clone()
        if (climb) {
          const back = aim === t.nape ? 1 : -1
          const gap = pos.clone().sub(aim)
          const depth = gap.dot(rear) * back
          if (!a.passSide) a.passSide = Math.abs(gap.dot(side)) > 5 ? Math.sign(gap.dot(side)) : wing
          // Ascend clear of the elbows before folding onto a head-height pass.
          if (a.cool > 0.95 && exposed) {
            // Carry the strike past the neck and clear the steam before turning back.
            goal
              .copy(aim)
              .addScaledVector(side, -a.passSide * 10)
              .addScaledVector(rear, 7)
            goal.y += 3
            gear.release()
          } else if (gap.y < -7 || depth < -0.95) {
            goal
              .copy(aim)
              .addScaledVector(side, a.passSide * (gap.y < -8 ? 16 : 9))
              .addScaledVector(rear, back * 6)
            goal.y += 2.5
            anchor.addScaledVector(side, a.passSide * 2.5)
          } else {
            goal
              .copy(aim)
              .addScaledVector(side, wing * (1.24 + 0.55 * Math.sin(g.elapsed * 3 + i)))
              .addScaledVector(rear, back * (exposed ? 1.13 : 2.35))
            goal.y -= 0.74
          }
        } else {
          goal
            .copy(aim)
            .addScaledVector(side, (foot ? 1 : -1) * 3.95)
            .addScaledVector(rear, 0.75)
          goal.y -= 0.78
        }
        if (
          a.cool <= 0.95 &&
          !gear.active &&
          !a.reel &&
          gear.gas > 5 &&
          pos.distanceTo(anchor) > 4 &&
          g.clear(pos, anchor)
        ) {
          if (gear.attach(i % 2, anchor, t.boxes[climb ? 1 : 2 + foot])) a.reel = 0.5
        }
        if (pos.distanceTo(aim) < 3.15) gear.release()
      } else if (!gear.active && !a.reel && d < 53 && gear.gas > 6 && d > 3 && g.clear(pos, t.nape)) {
        if (openNape(t)) gear.attach(i % 2, t.nape, t.boxes[1])
        else {
          gear.attach(i % 2, t.ankles[foot], t.boxes[foot + 2])
        }
        a.reel = 1.48
      }
      if (!t.boss && d < t.radius + 2.5 && pos.y >= goal.y - 0.64) gear.release()
      // A rescue is an emergency release at the actual hand, not a
      // normal damage swing. A strike on the captor can free a Scout too.
      const saves = captive && pos.distanceTo(t.hand) < 2.9 && g.clear(pos, t.hand)
      if (saves || (!a.cool && !gear.reload && g.elapsed > 3.4)) {
        const hit = contact(a, t)
        const ankle = hit === 'left' || hit === 'right'
        const target = ankle ? t.ankles[+(hit === 'right')] : hit === 'eyes' ? t.eyes : t.nape
        const useful =
          (hit === 'nape' && openNape(t)) ||
          (ankle && !flight && !t.legs[+(hit === 'right')] && (t.boss || !down)) ||
          (hit === 'eyes' && !t.blind)
        if (saves || (useful && g.clear(pos, target))) {
          a.trailSide *= -1
          a.cut = 0.36
          a.cool = flight ? (urgent ? 2 : 3.15 + i * 0.17) : urgent ? 1.25 : 2.05 + i * 0.16
          if (saves) g.rescue(a, t)
          else g.strike(a, t, hit)
        }
      }
    } else if (!runIn) gear.release()
    // Pass through the arch in two lanes, then fan out at the winches.
    if (!t && g.w.breach && (pos.z - south) * (goal.z - south) < 0 && Math.abs(pos.z - south) > 4)
      goal.set(i % 2 ? 2 : -2, 0, south)
    a.routeTime -= dt
    if (
      !t &&
      pos.y < 2 &&
      goal.y < 2 &&
      pos.distanceTo(goal) > 2 &&
      !g.clear(pos, goal.clone().add(vec(0, 1, 0)))
    ) {
      if (a.routeTime <= 0) {
        a.route = path(w.physics, { pos, radius: 0.47, h: 1.86, type: 0 }, goal)
        a.routeTime = 0.65
      }
      while (a.route?.length && a.route[0].distanceTo(pos) < 1.1) a.route.shift()
      if (a.route?.length) goal.copy(a.route[0])
    }
    const dir = goal.sub(pos),
      len = dir.length()
    if (len > 0.01) dir.divideScalar(len)
    a.work = !!(
      g.repair.building &&
      a.job &&
      a.grounded &&
      !a.hit &&
      !a.gear.reload &&
      a.job.distanceTo(pos) < 0.95
    )
    const diff = (a.work ? Math.PI : len < 0.8 && !t ? alpha : atan2(-dir.x, -dir.z)) - root.rotation.y
    root.rotation.y += atan2(sin(diff), cos(diff)) * (1 - Math.exp(-7 * dt))
    const speed =
      Math.min(len * (flight ? 5 : 3), flight ? 22 : runIn ? 23 : captive ? 18 : gear.active ? 13 : 7.5) *
      a.style.speed
    vel.x = damp(vel.x, dir.x * speed, 5, dt)
    vel.z = damp(vel.z, dir.z * speed, 5, dt)
    const approach = t && openNape(t) && len < 7 && gear.gas > 1
    const jet = gear.gas > 1 && (approach ? dir.y * len > 0.08 : dir.y > 0.08 && len > 1)
    gear.pull(dt, (!flight && jet) || !!runIn, jet || !!runIn)
    if (flight && gear.gas > 1) {
      vel.y = damp(vel.y, clamp(dir.y * len * 5 + 1.65, -21, 22), 12, dt)
    } else if (runIn) vel.y = damp(vel.y, clamp((goal.y - pos.y) * 3, -13, 14), 9, dt)
    else if (approach) vel.y = damp(vel.y, clamp(dir.y * len * 6 + 1.65, -13, 15), 12, dt)
    else if (jet) vel.y = damp(vel.y, clamp(dir.y * 13, 2, 14), 8, dt)
    if (Math.min(...gear.wear) < 20) gear.replace()
    if (gear.gas < 2) gear.release()
  }
  if (!a.held) {
    vel.y -= dt * 18
    const hit = w.physics.move(pos, vel.x * dt, vel.y * dt, vel.z * dt)
    if (hit.hit || hit.ceiling) vel.y = 0
    a.grounded = hit.hit
  }
  bank(a, dt)
  root.visible = pos.distanceToSquared(w.camera.position) > 2.02
  a.model.update(dt, Math.hypot(vel.x, vel.z), !a.grounded, w.physics, {
    ...pose(a, true),
    distant: pos.distanceToSquared(w.camera.position) > (g.ui.config.quality > 2 ? 225 : 52),
  })
  gear.draw(g.elapsed)
  a.trails.update(a, dt)
}
