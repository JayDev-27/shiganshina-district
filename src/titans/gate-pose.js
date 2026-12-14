import { gateSupport } from './footing.js'
import * as T from 'three'
import { vec, clamp, sin, smoothstep } from '../core/math.js'
import { south, fieldHeight } from '../world/layout.js'

const down = vec(0, -1, 0)
const local = vec(),
  elbow = vec(),
  perp = vec(),
  q = new T.Quaternion()
// Solve the contact in the torso's non-uniformly scaled coordinate system.
// The distal link runs to the knuckles, beyond the wrist hinge.
function reach(torso, l, goal, pole, curl, L2 = 0.393) {
  const { arm, fore, wrist, fingers } = l
  local.copy(goal).applyMatrix4(torso.matrixWorld.clone().invert()).sub(arm.position)
  const L1 = 0.327
  const d = clamp(local.length(), Math.abs(L1 - L2) + 0.0001, L1 + L2 - 0.0001)
  local.normalize()
  const along = (L1 * L1 - L2 * L2 + d * d) / (2 * d)
  perp.copy(pole).addScaledVector(local, -pole.dot(local)).normalize()
  elbow
    .copy(local)
    .multiplyScalar(along)
    .addScaledVector(perp, Math.sqrt(Math.max(0, L1 * L1 - along * along)))
  arm.scale.setScalar(1)
  arm.quaternion.setFromUnitVectors(down, elbow.clone().normalize())
  q.setFromUnitVectors(down, local.multiplyScalar(d).sub(elbow).normalize())
  fore.quaternion.copy(arm.quaternion).invert().multiply(q)
  wrist.rotation.set(0.055, l.side === 1 ? -0.94 * smoothstep(curl, 0.6, 2) : 0, 0)
  fingers.rotation.set(curl, 0, 0)
}
// The opening owns this rig until control returns to the Scout.
export function stageGiant(rig) {
  rig.root.visible = true
  rig.root.scale.setScalar(60 / 1.8)
  rig.root.rotation.set(0, 0, 0)
  rig.kneel = rig.injured = rig.hold = 0
  const t = {
    boss: true,
    staged: true,
    type: 4,
    h: 60,
    id: 0,
    root: rig.root,
    pos: rig.root.position,
    nape: vec(),
    eyes: vec(),
    hand: vec(),
    sole: vec(),
    support: vec(),
    ankles: [vec(), vec()],
    vel: vec(),
    legs: [0, 0],
    speed: 0,
    dying: 0,
    leap: 0,
    wind: 0,
    turn: 0,
    look: 0,
    flash: 0,
    blind: 0,
    stun: 0,
    age: 0,
  }
  return { rig, t }
}
export function gatePose({ rig, t }, time, dt, camera, hitTime) {
  const { torso, head, limbs } = rig
  const u = time - hitTime
  const rise = smoothstep(time, 0.18, 1.51)
  const coil = smoothstep(u, -3.05, -1.63)
  const lift = smoothstep(u, -2.18, -0.62)
  const thrust = smoothstep(u, -0.637, 0.323)
  const recoil = smoothstep(u, 0.31, 1.43)
  const lower = smoothstep(u, 1.05, 2.29)
  const chamber = lift * (1 - thrust) + recoil - lower
  const drive = thrust - recoil
  const balance = coil - lower
  t.age = time
  t.turn = -0.14 + 0.18 * balance
  t.look = -0.12 - 0.34 * balance
  // Recover to the west shoulder of the road while the column enters.
  const sideStep = smoothstep(u, 2.3, 5.49)
  if (u >= 2.3) {
    const x = (-0.146 * 60) / 1.8 - 8.1 * sideStep
    t.pos.set(x, fieldHeight(x, south + 25.6), south + 25.6)
    t.staged = false
    const f = clamp((u - 2.3) / 3.19, 0, 1)
    t.gateStep = f
    t.gateX = (-0.146 * 60) / 1.8 - 8.1
    t.vel.x = (-8.1 * 6 * f * (1 - f)) / 3.19
    t.speed = Math.abs(t.vel.x)
    rig.pose(t, dt, camera)
    return
  }
  t.pos.set((-0.146 * 60) / 1.8, 0, south + 25.6)
  rig.pose(t, dt, camera)
  const hip = 0.895 - 0.325 * (1 - rise) - 0.077 * balance + 0.018 * chamber
  torso.position.set(0, hip, 0.025 * chamber - 0.104 * drive)
  torso.rotation.set(
    -0.067 + 0.139 * chamber + 0.315 * drive + 0.011 * sin(time * 3),
    -0.08 - 0.32 * chamber + 0.11 * drive,
    0.03 + 0.148 * balance,
    'YXZ',
  )
  head.rotation.set(
    0.045 - 0.17 * smoothstep(time, 1.18, 2.68) - 0.39 * chamber - 0.61 * drive,
    0.06 + 0.17 * chamber - 0.32 * drive + 0.064 * sin(time * 2),
    -0.04 - 0.09 * balance,
    'YXZ',
  )
  gateSupport(
    rig,
    t,
    0.035 - 0.19 * chamber - 0.908 * drive,
    0.27 * chamber + 0.296 * drive,
    -0.29 * chamber + 1.66 * smoothstep(drive, 0, 0.723),
    smoothstep(chamber + drive, 0, 0.8),
  )
  torso.updateWorldMatrix(true, false)
  // Counterbalance with the far arm on the wall, near arm swept back.
  const brace = smoothstep(time, 1.25, 3.92) * (1 - smoothstep(u, 0.7, 1.86))
  reach(
    torso,
    limbs[0],
    vec(-18, 26 + 17 * brace, south + 23 - 17.4 * brace),
    vec(-1, -0.63, 0.56),
    0.56 - 0.38 * brace,
  )
  reach(
    torso,
    limbs[1],
    vec(9 + 6 * balance, 24 + 2 * balance + 1 * drive, south + 21 + 13 * chamber + 19 * drive),
    vec(0.4, -1, 0.58),
    0.47 + 0.72 * balance,
  )
  rig.root.visible = true
  rig.expression(t, dt, 0.78 * chamber + 0.96 * drive, 1, false)
  head.localToWorld(t.eyes.set(0, 0.014, -0.141))
  limbs[1].foot.localToWorld(t.sole.set(0, -0.061, -0.058))
  limbs[0].foot.getWorldPosition(t.support)
}

// The hand closes around a fixed point on the ground. Hips rise before
// the elbow leads the overarm pass. The knuckles release at peak velocity.
export function castPose(t) {
  const { rig, wind: p } = t,
    l = rig.limbs[0]
  const arm = l.arm.quaternion.clone(),
    fore = l.fore.quaternion.clone(),
    scale = l.arm.scale.clone()
  const lift = smoothstep(p, 0.34, 0.635),
    swing = smoothstep(p, 0.635, 0.765)
  const strength = smoothstep(p, 0, 0.255) * (1 - smoothstep(p, 0.859, 1))
  const goal = vec(-18, 54, 13)
  // Blend the windup and follow-through with the same outgoing tangent.
  const follow = smoothstep(p, 0.765, 0.897)
  const tangent = clamp((p - 0.635) / 0.13, 0, 1)
  const post = clamp((p - 0.765) / 0.132, 0, 1)
  const factor = 0.676 * (tangent - 1) * tangent ** 2 + 0.6864 * post * (1 - post) ** 2
  // After release, sweep outside the rib cage before returning to rest.
  goal.x += 7 * swing - 10 * follow + 6 * factor
  goal.z -= 18 * swing + 16 * follow + 10 * factor
  goal.y += 3 * swing - 19 * follow + 18 * factor
  goal
    .applyQuaternion(t.root.quaternion)
    .add(t.pos)
    .lerp(t.pickup, 1 - lift)
  // Carry the stone around the flank as the trunk straightens.
  goal.addScaledVector(vec(-1, 0, 0).applyQuaternion(t.root.quaternion), 9 * sin(Math.PI * lift) ** 2)
  const grip = smoothstep(p, 0.255, 0.327) - smoothstep(p, 0.728, 0.79)
  rig.torso.updateWorldMatrix(true, false)
  reach(rig.torso, l, goal, vec(-1, -0.28 - 0.48 * lift, 0.4 + 0.6 * swing), 0.08 + 1.21 * grip, 0.452)
  l.arm.quaternion.slerp(arm, 1 - strength)
  l.fore.quaternion.slerp(fore, 1 - strength)
  l.arm.scale.lerp(scale, 1 - strength)
  l.fore.localToWorld(t.hand.set(0, -0.452, 0))
}
