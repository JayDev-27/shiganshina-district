import { vec, clamp, cos, sin, smoothstep } from '../core/math.js'
export const openNape = (t) => !t.boss || t.legs.every((v) => v > 0)
// Express the Scout's chest relative to the moving neck, in target axes.
// The additional airborne extension comes from leaning past the hip.
export function attackPoint(a, t, out = vec()) {
  const x = a.pos.x - t.nape.x,
    z = a.pos.z - t.nape.z
  const y = t.root.rotation.y
  return out.set(x * cos(y) - z * sin(y), a.pos.y + 1.13 - t.nape.y, x * sin(y) + z * cos(y))
}
function reach(a, t) {
  const extension = a.grounded ? 0 : 0.33 * smoothstep(a.vel?.length() || 0, 8, 18)
  return 1.48 + extension + 0.055 * t.h
}
// Clip the relative path against the same three intervals used by the HUD.
// A fast pass can cross both depth planes between render frames.
export function crossing(from, to, width, height) {
  let enter = 0,
    exit = 1
  for (const k of ['x', 'y', 'z']) {
    const lo = k === 'x' ? -width : k === 'y' ? -height : -0.29
    const hi = k === 'x' ? width : k === 'y' ? height : 1.81
    const d = to[k] - from[k]
    if (Math.abs(d) < 1e-7) {
      if (from[k] < lo || from[k] > hi) return false
      continue
    }
    const u = (lo - from[k]) / d,
      v = (hi - from[k]) / d
    enter = Math.max(enter, Math.min(u, v))
    exit = Math.min(exit, Math.max(u, v))
    if (enter > exit) return false
  }
  return true
}
export function samplePass(a, t, dt) {
  const to = attackPoint(a, t, (t.currentPoint ??= vec()))
  const from = (t.previousPoint ??= to.clone())
  const speed = a.vel.distanceTo(t.vel)
  t.window = Math.max(0, (t.window || 0) - dt)
  const travel = from.distanceToSquared(to)
  if (
    !a.dead &&
    !a.held &&
    !a.gear.reload &&
    speed > 8 &&
    travel < 16 &&
    crossing(from, to, reach(a, t), 1.28 + t.h * 0.012)
  ) {
    t.window = 0.09
    t.passSpeed = speed
  }
  if (travel >= 16 || to.lengthSq() > Math.pow(3.5 + t.h * 0.066, 2) || a.held || a.dead) t.window = 0
  from.copy(to)
}
export function contact(a, t, assist = false) {
  const center = a.pos.clone().add(vec(0, 1.13, 0))
  const p = attackPoint(a, t)
  if (
    assist ||
    (p.z > -0.29 && p.z < 1.81 && Math.abs(p.x) < reach(a, t) && Math.abs(p.y) < 1.28 + t.h * 0.012)
  )
    return 'nape'
  if (center.distanceTo(t.eyes) < 1.8 + t.h * 0.048) return 'eyes'
  const d = t.ankles.map((p) => p.distanceTo(center))
  if (Math.min(...d) < 2.12 + t.h * 0.055) return d[0] < d[1] ? 'left' : 'right'
  if (Math.hypot(center.x - t.pos.x, center.z - t.pos.z) < t.radius + 2.23 && center.y < t.pos.y + t.h + 1)
    return 'body'
  return ''
}
export function damage(speed, alignment, wear, power) {
  return (
    (29 + speed * 2.68) *
    (0.62 + 0.38 * clamp(Math.abs(alignment), 0, 1)) *
    (0.31 + (0.69 * wear) / 100) *
    power
  )
}
// Angular impulses and damped joint stops for the short collapse after a hit.
export function collapse(a, dt) {
  if (!a.fall) {
    a.fall = [0, 0.25, 0.2, 0.2, 0.5, 0.05]
    a.angular = [5, -3, 6, -3, 4, 2.8 + a.vel.length() * 0.1]
  }
  for (let j = 0; j < 6; j++) {
    const v = a.angular,
      f = a.fall
    v[j] += (j === 5 ? 11 * Math.sin(f[j]) : -9 * Math.sin(f[j])) * dt
    v[j] *= Math.exp(-dt * (j === 5 ? 1.2 : 2.5))
    f[j] += dt * v[j]
    const limit = j === 5 ? Math.PI / 2 : 1.06
    if (Math.abs(f[j]) > limit) {
      f[j] = Math.sign(f[j]) * limit
      v[j] *= -0.29
    }
  }
}
