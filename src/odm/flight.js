import { vec, sin, cos, damp, clamp, smoothstep, lerp } from '../core/math.js'

// Preserve free travel along a cable's tangent. Forward also pumps the swing
// when looking directly at its anchor, where a projected aim would vanish.
export function steer(v, wish, axis, dt, power) {
  const tangent = wish.clone().addScaledVector(axis, -axis.dot(wish))
  const across = v.clone().addScaledVector(axis, -v.dot(axis))
  const throttle = Math.max(0, axis.dot(wish))
  if (across.lengthSq() > 1) tangent.addScaledVector(across.normalize(), 0.68 * throttle)
  v.addScaledVector(tangent.clampLength(0, 1), dt * power)
}

// Chase a moving point in the target's local frame. As the Scout clears
// the shoulder the curve folds behind it. Left/right remains steerable.
export function pursuit(a, t, hook, input, dt, viewYaw = -t.root.rotation.y) {
  const { pos, vel } = a,
    yaw = t.root.rotation.y
  const j = vec(sin(yaw), 0, cos(yaw)),
    i = vec(j.z, 0, -j.x)
  // A kneeling giant's neck moves several metres forward of the hips.
  // Finish the orbit around the actual neck, clearing the shoulders above.
  const down = t.legs?.some(Boolean)
  const rel = pos.clone().sub(down ? t.nape : t.pos)
  if (t.boss) {
    const hip = pos.clone().sub(t.pos)
    const x = hip.dot(i),
      z = hip.dot(j),
      height = rel.y
    if (!a.flank) a.flank = Math.abs(x) > 1.5 ? Math.sign(x) : hook.side
    if (input && height < -9) a.flank = Math.sign(input) * (cos(yaw + viewYaw) < 0 ? -1 : 1)
    const wing = a.flank,
      lateral = rel.dot(i),
      rear = rel.dot(j)
    const goal = t.nape.clone()
    if (height < -5.5) {
      // Rise on the outside of the rib cage. A cable to the nape alone
      // points straight through the chest of a kneeling Colossus.
      const clearSide = wing * x > 14 || z > 10
      goal
        .copy(t.pos)
        .addScaledVector(i, wing * 17)
        .addScaledVector(j, clearSide ? 10 : clamp(z, -9, 9))
      goal.y = clearSide ? t.nape.y + 2 : pos.y + clamp(wing * x - 2, 1.5, 9)
    } else if (rear < -0.55 || Math.abs(lateral) > 6) {
      goal.addScaledVector(i, wing * (rear < 0 ? 9 : 3.5)).addScaledVector(j, 5)
      goal.y += 1.35
    } else {
      goal.addScaledVector(j, 1.18)
      goal.y -= 0.67
    }
    const desired = goal.sub(pos).multiplyScalar(6.5).clampLength(0, 28)
    desired.addScaledVector(t.vel, 0.76)
    desired.y += 0.9
    vel.lerp(desired, 1 - Math.exp(-dt * 11))
    return
  }
  const radius = t.radius + 1.07
  const d = Math.hypot(rel.x, rel.z)
  const ease = 1 - smoothstep(d, radius + 3.27, radius + 7.55)
  if (!ease) return
  const side = rel.dot(i),
    depth = rel.dot(j)
  const facing = cos(yaw + viewYaw) < 0 ? -1 : 1
  if (!a.flank) a.flank = Math.abs(side) > radius ? Math.sign(side) : hook.side * facing
  if (input && depth < -0.3 * radius) a.flank = input * facing
  const fold = smoothstep(depth / radius, 0.04, down ? 0.55 : 0.96)
  const rim = radius + 0.82 + Math.min(t.h * 0.041, 1.02)
  const wing = lerp(a.flank * rim, 0, fold)
  const goal = t.nape
    .clone()
    .addScaledVector(i, wing)
    .addScaledVector(j, lerp(radius + 1.32, 1.08, fold))
  goal.y -= down ? 0.35 : 0.94
  // Lead the ascent slightly. The curved path clears the nearer shoulder.
  goal.y += 0.81 * (1 - fold)
  const turn = goal.sub(pos)
  const pace = clamp(vel.length() + 3, 17, 25)
  turn.multiplyScalar(lerp(5.95, 9.85, fold)).clampLength(0, pace)
  // Carry speed through the first crossing, then settle near the anchor
  // if the player keeps holding it.
  const across = side * a.flank
  const flow = smoothstep(across, 0.02, 1.12) * fold
  turn.addScaledVector(i, -a.flank * flow * 8.2)
  turn.addScaledVector(t.vel, 0.77)
  turn.y += 0.92
  vel.lerp(turn, 1 - Math.exp(-dt * ease * (10.4 + 3 * fold)))
}

export function bank(a, dt) {
  const { gear, root, vel } = a
  const y = root.rotation.y
  const slip = cos(y) * vel.x - sin(y) * vel.z
  const cross = cos(y) * gear.axis.x - sin(y) * gear.axis.z
  const force = clamp(gear.load / 55, 0, 1)
  const value = clamp(slip * 0.043 - cross * force * 0.34, -0.74, 0.74)
  a.tilt = damp(a.tilt || 0, gear.wall ? 0.38 : !a.grounded || gear.active ? value : 0, 9.2, dt)
  return a.tilt
}
