import * as T from 'three'
import { vec, sin, cos, clamp, smoothstep, PI } from '../core/math.js'
import { fieldHeight } from '../world/layout.js'

// The sole is roughly eight metres long. Fit the tread to the slope, then
// raise it to the highest contact along the perimeter and central ridge.
const probe = vec(),
  forward = vec(),
  euler = new T.Euler()
function pad(x, z, yaw, scale) {
  const c = cos(yaw),
    s = sin(yaw)
  const ground = (u, v) => fieldHeight(x + scale * (u * c + v * s), z + scale * (v * c - u * s))
  const pitch = Math.atan2(ground(0, -0.18) - ground(0, 0.045), 0.225 * scale)
  const bank = Math.atan2(ground(0.068, -0.06) - ground(-0.068, -0.06), 0.136 * scale)
  const rotation = new T.Quaternion().setFromEuler(euler.set(pitch, yaw, bank, 'YXZ'))
  let height = -Infinity
  for (let j = 0; j <= 16; j++) {
    const a = (PI * j) / 8
    const u = 0.074 * sin(a) * (1 - 0.23 * smoothstep(-0.058 - 0.104 * cos(a), -0.11, 0.03))
    probe
      .set(u, -0.061, (-0.058 - 0.104 * cos(a)) * 1.14)
      .applyQuaternion(rotation)
      .multiplyScalar(scale)
    height = Math.max(height, fieldHeight(x + probe.x, z + probe.z) - probe.y)
  }
  height = Math.max(height, ground(0, 0) + 0.061 * scale)
  return { p: vec(x, height - 0.014, z), q: rotation, yaw }
}
const inv = new T.Quaternion(),
  up = new T.Quaternion(),
  dest = vec(),
  rootInv = new T.Quaternion()
function place(rig, t, feet) {
  const { torso, limbs } = rig,
    scale = t.h / 1.8
  rootInv.copy(t.root.quaternion).invert()
  let height = torso.position.y
  for (const [i, f] of feet.entries()) {
    const { side, leg } = limbs[i]
    leg.position.set(0.146 * side + torso.position.x, height, torso.position.z)
    f.local = dest.copy(f.p).sub(t.pos).applyQuaternion(rootInv).divideScalar(scale).clone()
    const lateral = f.local.x - leg.position.x,
      depth = f.local.z - leg.position.z
    height = Math.min(
      height,
      f.local.y + Math.sqrt(Math.max(0.01, 0.842 ** 2 - lateral * lateral - depth * depth)),
    )
  }
  torso.position.y = height
  for (const [i, f] of feet.entries()) {
    const { leg, calf, foot } = limbs[i]
    leg.position.y = height
    const dx = f.local.x - leg.position.x,
      dy = height - f.local.y,
      dz = leg.position.z - f.local.z
    const d = clamp(Math.hypot(dx, dy, dz), 0.005, 0.844)
    const thigh =
      Math.atan2(dz, Math.hypot(dx, dy)) +
      Math.acos(clamp((0.424 ** 2 + d * d - 0.42 ** 2) / (0.848 * d), -1, 1))
    const knee = -Math.acos(clamp((d * d - 0.424 ** 2 - 0.42 ** 2) / (0.848 * 0.42), -1, 1))
    leg.rotation.set(thigh, 0, Math.atan2(dx, dy), 'ZXY')
    calf.rotation.set(knee, 0, 0)
    inv.copy(t.root.quaternion).multiply(leg.quaternion).multiply(calf.quaternion).invert()
    foot.quaternion.copy(inv).multiply(f.q)
    const shade = limbs[i].contact
    if (shade) {
      const y = fieldHeight(f.p.x, f.p.z)
      shade.material.opacity = clamp(1 - (f.p.y - y - 0.061 * scale) / (0.14 * scale), 0, 1)
      shade.visible = shade.material.opacity > 0.01 && !t.dying
      shade.position.copy(f.local)
      shade.quaternion.copy(rootInv).multiply(f.q)
      shade.translateZ(-0.067)
      shade.translateY(-0.057)
    }
  }
}

// Only one foot can transfer at a time. World-space pins resist sliding
// during heading changes, stops, throws and the recovery after a stomp.
export function support(rig, t, dt, stamp, k) {
  const scale = t.h / 1.8,
    yaw = t.root.rotation.y
  const neutral = (i, lead) => {
    const width = (i ? 1 : -1) * 0.146 * scale
    return pad(
      t.pos.x + cos(yaw) * width + t.vel.x * lead,
      t.pos.z - sin(yaw) * width + t.vel.z * lead,
      yaw + (i ? -0.08 : 0.08),
      scale,
    )
  }
  // During the gate recovery, plant the outside foot before bringing
  // the other across. End on the same pins at any frame rate or skip time.
  if (t.gateStep != null) {
    const from = (t.gateFrom ??= t.pins)
    const to = (t.gateTo ??= [0, 1].map((i) =>
      pad(t.gateX + (i ? 1 : -1) * 0.146 * scale, t.pos.z, i ? -0.08 : 0.08, scale),
    ))
    t.pins = to.map((f, i) => {
      const phase = clamp(t.gateStep * 2 - i, 0, 1)
      const progress = smoothstep(phase, 0, 1)
      const p = from[i].p.clone().lerp(f.p, progress)
      p.y += scale * 0.087 * sin(PI * phase) ** 2
      return { p, q: from[i].q.clone().slerp(f.q, progress), yaw: f.yaw }
    })
    place(rig, t, t.pins)
    return
  }
  const feet = (t.pins ??= [neutral(0, 0), neutral(1, 0)])
  t.footfall = -1
  const stride = t.transfer
  if (stride) {
    const u = clamp((stride.u += dt / stride.duration), 0, 1)
    const f = feet[stride.i],
      blend = smoothstep(u, 0, 1)
    f.p.lerpVectors(stride.p, stride.to.p, blend)
    f.p.y += scale * 0.061 * sin(PI * u) ** 2
    f.q.slerpQuaternions(stride.q, stride.to.q, blend)
    f.q.multiply(up.setFromAxisAngle(forward.set(1, 0, 0), -0.22 * sin(2 * PI * u) * sin(PI * u)))
    if (u >= 1) {
      f.yaw = stride.to.yaw
      t.transfer = null
      t.footfall = stride.i
      t.lastStep = stride.i
    }
  } else if (!k && !t.wind && !t.stun && !t.blind) {
    let chosen = -1,
      score = 0.072 * scale
    for (let i = 0; i < 2; i++) {
      const width = (i ? 1 : -1) * 0.146 * scale
      const gap = Math.hypot(
        t.pos.x + cos(yaw) * width - feet[i].p.x,
        t.pos.z - sin(yaw) * width - feet[i].p.z,
      )
      const priority = gap * (t.lastStep === i ? 0.8 : 1)
      if (priority > score) {
        score = priority
        chosen = i
      }
    }
    if (chosen !== -1) {
      const f = feet[chosen]
      t.transfer = {
        i: chosen,
        p: f.p.clone(),
        q: f.q.clone(),
        to: neutral(chosen, 1.48),
        duration: 0.94,
        u: 0,
      }
    }
  }
  const airborne = t.transfer
  const balance = airborne ? (airborne.i ? -1 : 1) * sin(PI * airborne.u) : 0
  rig.torso.position.x += 0.025 * balance
  rig.torso.position.y -= 0.012 * Math.abs(balance)
  let pose = feet
  if (stamp > 0) {
    const p = feet[1].p.clone()
    p.y += 0.225 * scale * stamp
    pose = [feet[0], { p, q: feet[1].q }]
  }
  place(rig, t, pose)
}

// The cinematic keeps the striking foot's authored trajectory at impact,
// while both resting feet sit on the same terrain as the combat poses.
export function gateSupport(rig, t, z, lift, pitch, air) {
  const scale = t.h / 1.8
  const feet = (t.pins ??= [
    pad(t.pos.x - 0.146 * scale, t.pos.z + 0.052 * scale, 0.11, scale),
    pad(0, t.pos.z + 0.035 * scale, 0, scale),
  ])
  const p = feet[1].p.clone()
  p.z = t.pos.z + z * scale
  p.y += scale * lift + air * (0.063 * scale - feet[1].p.y)
  const q = feet[1].q
    .clone()
    .slerp(up.identity(), air)
    .multiply(new T.Quaternion().setFromAxisAngle(forward.set(1, 0, 0), pitch))
  place(rig, t, [feet[0], { p, q }])
}
