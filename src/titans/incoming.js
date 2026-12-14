import { vec, sin, cos, atan2, clamp, damp, hypot, smoothstep, lerp } from '../core/math.js'
import { fieldHeight, south, trailX } from '../world/layout.js'
import { blocked, path } from './path.js'

// Start out on the south road in staggered ranks. Test a fan of alternate
// positions against the actual scenery and the preceding wave.
export function muster(game, wave, rank, radius, height) {
  const lane = [-1, 1, 0][(rank + wave) % 3]
  const row = Math.floor(rank / 3)
  for (let k = 0; k < 120; k++) {
    const z = south + 54 + row * 16 + (rank % 3) * 5 + (wave % 4) * 3 + Math.floor(k / 5) * 5
    const x = trailX(z) + [lane * 7, 0, -9, 9, 15][k % 5] + 1.4 * sin(wave * 8 + rank)
    if (blocked(game.w.physics, x, z, radius, height, false)) continue
    const gap = (p) => hypot(x - p.x, z - p.z)
    if (gap(game.hero.pos) < 22 + radius || game.team.some((a) => gap(a.pos) < radius + 4)) continue
    if (game.live.some((t) => gap(t.pos) < t.radius + radius + 2.4)) continue
    return [x, z]
  }
  throw Error('The valley approach has no free spawn positions')
}

// Move to a rolling waypoint on the road until the gate is cleared.
// A nearby Scout can interrupt the march outside the walls.
export function approach(pack, t, dt) {
  const { w } = pack.game
  const p = t.pos
  const lane = t.boss ? -13 : t.lane * 3.38
  const z = Math.max(t.boss ? south + 23 : south - 19, p.z - 16)
  const x = t.boss ? lane : trailX(z) + lane * (1 + smoothstep(z, 175, 224) * 0.63)
  const goal = vec(x, 0, z)
  const radius = t.radius
  const big = t.boss || t.type === 2
  if (!t.repath) {
    t.repath = 0.49 + 0.018 * t.id
    t.route = []
    // Only use A* for an obstructed stretch. The near targets keep
    // the search local even for the rear rank in the valley.
    for (let j = 1; j <= 10; j++) {
      if (!blocked(w.physics, lerp(p.x, x, j / 10), lerp(p.z, z, j / 10), radius, t.h, big)) continue
      t.route = path(w.physics, t, goal)
      break
    }
  }
  while (t.route.length && hypot(t.route[0].x - p.x, t.route[0].z - p.z) < 0.93) t.route.shift()
  const next = t.route[0] || goal
  const dir = vec(next.x - p.x, 0, next.z - p.z).normalize()
  let pace = 1
  for (const other of pack.pool) {
    if (other === t || !other.live) continue
    const dx = p.x - other.pos.x,
      dz = p.z - other.pos.z
    const gap = hypot(dx, dz),
      clearance = radius + other.radius + 0.79
    if (gap > clearance + 2) continue
    if (dz > 0 && Math.abs(dx) < clearance * 0.81) {
      pace = Math.min(pace, clamp((gap - clearance + 0.55) / 1.6, 0.08, 1))
    }
    if (gap < clearance) dir.x += (Math.sign(dx) || 1) * (clearance - gap) * 0.83
  }
  const speed = [3.35, 4.76, 5.36, 7.15, 3.83][t.type]
  const step = dt * speed * (0.97 + 0.054 * sin(1.78 * t.age + t.id)) * pace * smoothstep(t.age, 0, 0.9)
  dir.normalize()
  const delta = atan2(-dir.x, -dir.z) - t.root.rotation.y
  t.turn = atan2(sin(delta), cos(delta))
  t.root.rotation.y += clamp(t.turn, -1, 1) * dt * 2.6
  t.look = -0.053
  t.state = 'approach'
  t.alert = 60
  const old = p.clone()
  pack.move(t, dir.x * step, dir.z * step)
  p.y = fieldHeight(p.x, p.z)
  t.vel.subVectors(p, old).divideScalar(Math.max(0.0001, dt))
  t.speed = damp(t.speed, hypot(t.vel.x, t.vel.z), 9, dt)
}
