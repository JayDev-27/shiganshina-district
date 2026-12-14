import { support } from './footing.js'
import { sin, cos, clamp, lerp, smoothstep, damp, PI, TAU } from '../core/math.js'
import { fieldHeight } from '../world/layout.js'

// One cycle covers one full stride. The stance foot travels backwards at
// exactly ground speed. Match its derivative on both sides of toe-off.
export function stepCurve(phase, length, stance) {
  const u = phase - Math.floor(phase),
    swing = clamp((u - stance) / (1 - stance), 0, 1)
  const z = (u - stance * 0.5 - swing * swing * (3 - 2 * swing)) * length
  const arch = sin(PI * swing) ** 2
  return { z, lift: arch * (1.3 - 0.6 * swing), roll: arch * (swing * 1.08 - 0.85), u }
}
export function effort(p) {
  const load = smoothstep(p, 0.005, 0.31) * (1 - smoothstep(p, 0.315, 0.5))
  const hit = smoothstep(p, 0.305, 0.54) * (1 - smoothstep(p, 0.57, 0.975))
  const drag = smoothstep(p, 0.493, 0.683) * (1 - smoothstep(p, 0.69, 1))
  const stamp = smoothstep(p, 0.02, 0.315) * (1 - smoothstep(p, 0.37, 0.54))
  return { load, hit, drag, stamp }
}

function twoBone(upper, lower, z, down, l1, l2, knee) {
  const d = clamp(Math.hypot(z, down), Math.abs(l1 - l2) + 0.001, l1 + l2 - 0.0001)
  const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1))
  const bend = Math.acos(clamp((d * d - l1 * l1 - l2 * l2) / (2 * l1 * l2), -1, 1))
  upper.rotation.x = Math.atan2(-z, down) + knee * a
  lower.rotation.x = -knee * bend
}
export function articulate(r, t, dt, far) {
  const { torso, head, limbs } = r
  const runner = t.type === 3,
    heavy = t.boss
  const down = !!t.dying || t.legs.some(Boolean)
  const k = (r.kneel = damp(r.kneel, +down, 7, dt))
  const injured = (r.injured = damp(r.injured || 0, +(!!t.blind || !!t.stun), 9, dt))
  const stride = clamp(t.speed * 2.05, 0, 1) * (1 - k)
  const rush = t.rushing ? smoothstep(t.speed, 3.2, 8) : 0
  const running = runner ? stride : rush
  const strideLength = heavy ? 0.73 : runner ? 1.63 : 1.06 + 0.064 * sin(4.1 * t.id) + rush * 0.83
  const stance = runner ? 0.386 : heavy ? 0.66 : 0.57 - 0.247 * rush
  const previous = r.phase
  r.phase += (dt * t.speed * 1.8) / (t.h * strideLength)
  const p = r.phase * TAU
  const breath = t.age * (heavy ? 1.19 : 1.73 + t.id * 0.05) + t.id * 1.03
  const { load, hit, drag, stamp } = effort(t.attack === 'cast' ? 0 : t.wind)
  const bite = t.attack === 'bite',
    throwing = t.attack === 'throw' || t.attack === 'cast',
    swipe = t.attack === 'swipe',
    stomp = t.attack === 'stomp'
  const hold = (r.hold = damp(r.hold || 0, +!!t.captive, 8, dt))
  const airborne = sin((t.leap * PI) / 0.83)
  const aim = clamp(-t.look - 0.09, 0, 1)
  const lean = hit * (bite ? 0.56 : stomp ? 0.15 : 0.11 + 0.37 * aim)
  const coil = swipe || throwing ? -0.51 * load + 0.45 * hit + 0.24 * drag : 0
  const sway = 0.032 * sin(breath * 0.57) + 0.013 * sin(2.23 * breath)
  const shift = -sin(p - 0.15) * stride
  const beat = cos(p * 2 - 0.5) * stride
  const height =
    0.888 -
    0.411 * k +
    0.004 * sin(breath) -
    0.03 * stride -
    0.027 * beat -
    0.057 * running -
    0.072 * load -
    0.069 * drag -
    0.061 * injured
  torso.position.set(
    0.031 * shift + 0.008 * sin(breath) - 0.05 * (stomp ? stamp : 0),
    height,
    -0.079 * hit + 0.039 * load,
  )
  const yaw =
    (heavy ? 0.065 : 0.145) * cos(p - 0.24) * stride + coil - 0.18 * hold + 0.055 * sin(0.78 * breath)
  torso.rotation.set(
    -r.stoop -
      0.46 * k -
      0.39 * running -
      lean +
      0.144 * load -
      0.14 * drag +
      0.019 * cos(breath) -
      0.23 * injured -
      (t.dying ? 0.95 * k : 0),
    yaw,
    sway -
      0.06 * shift +
      0.089 * load -
      0.125 * hit +
      0.068 * injured * sin(breath * 5) +
      0.12 * k * (t.legs[1] ? 1 : -1),
    'YXZ',
  )
  const targetY = clamp(t.turn - yaw, -0.71, 0.71)
  const targetX =
    clamp(t.look - 0.64 * torso.rotation.x, heavy ? -0.32 : -0.57, 0.57) + 0.04 - 0.22 * hit + 0.097 * load
  head.rotation.set(
    damp(head.rotation.x, targetX + 0.029 * sin(p * 2 - 0.96) * stride + 0.21 * injured, 11, dt),
    damp(head.rotation.y, targetY + 0.124 * sin(6 * breath) * injured, 9, dt),
    0.055 * cos(breath) - 0.56 * torso.rotation.z + 0.055 * sin(0.39 * breath),
    'YXZ',
  )
  t.footfall = -1
  if (far) return 0
  const angle = t.root.rotation.y,
    c = cos(angle),
    s = sin(angle)
  const speed = Math.hypot(t.vel.x, t.vel.z)
  const lateral = speed > 0.04 ? (c * t.vel.x - s * t.vel.z) / speed : 0
  const forward = speed > 0.04 ? -(s * t.vel.x + c * t.vel.z) / speed : 1
  r.dx = damp(r.dx ?? 0, lateral, 11, dt)
  r.dz = damp(r.dz ?? 1, forward, 11, dt)
  for (const [i, l] of limbs.entries()) {
    const { side, arm, fore, wrist, fingers, leg, calf, foot } = l
    const phase = r.phase + 0.5 * i
    const f = stepCurve(phase, strideLength, stance)
    if (Math.floor(phase) !== Math.floor(previous + 0.5 * i) && stride > 0.68 && !airborne) t.footfall = i
    const raise = stomp && i ? stamp : 0
    const lift = f.lift * stride * (runner ? 0.239 : 0.115 + 0.127 * rush) + 0.392 * raise + 0.13 * airborne
    const hipY = height - 0.009 * side * shift
    const dz = f.z * stride
    const x = (heavy ? 0.146 : 0.118) * side - dz * r.dx
    const z = dz * r.dz + k * (t.legs[i] || t.dying ? 0.345 : -0.176) - 0.25 * raise + 0.16 * airborne * side
    const scale = t.h / 1.8
    const floor = fieldHeight(t.pos.x + (x * c + z * s) * scale, t.pos.z + (z * c - x * s) * scale)
    const slope = clamp((floor - t.pos.y) / scale, -0.08, 0.1) * (1 - airborne)
    leg.position.set(side * (heavy ? 0.146 : 0.118) + torso.position.x, hipY, torso.position.z)
    const down = Math.max(0.076, hipY - 0.063 - lift - slope)
    const across = x - leg.position.x
    twoBone(leg, calf, z - leg.position.z, Math.hypot(down, across), 0.424, 0.42, 1)
    leg.rotation.order = 'ZXY'
    leg.rotation.z = Math.atan2(across, down)
    foot.rotation.set(
      -leg.rotation.x -
        calf.rotation.x +
        f.roll * stride -
        0.38 * raise -
        0.64 * airborne -
        (t.legs[i] || t.dying ? 0.91 * k : 0),
      -0.069 * side,
      -leg.rotation.z,
    )
    const lead = i === 0
    const active = lead || bite
    const extend = active && !stomp ? hit : 0
    const swing = side * cos(p - 0.47) * stride
    const wind = active ? load : 0
    const capture = lead ? hold : 0
    const reach = clamp(extend + capture, 0, 1)
    const tense = clamp(wind + reach + 0.22 * drag + injured, 0, 1)
    const downArm = 0.569 - 0.085 * running - 0.031 * sin(breath + side)
    const push = throwing ? -0.45 : bite ? 0.035 : -0.074 + 0.206 * aim
    const target = lerp(downArm, throwing ? -0.38 : 0.446, wind)
    const handY = lerp(lerp(target, push, extend), -0.255, capture) - 0.446 * injured
    const handZ =
      lerp(
        -0.057 + (0.251 + 0.166 * running) * swing + 0.13 * wind + 0.125 * drag * (lead ? 0 : 1),
        -0.617,
        reach,
      ) -
      0.251 * injured +
      0.19 * capture
    twoBone(arm, fore, handZ, handY, 0.327, 0.296, -1)
    arm.rotation.order = 'YXZ'
    arm.rotation.z =
      side *
      ((heavy ? 0.214 : 0.125) +
        0.054 * sin(breath + side) +
        0.27 * wind +
        0.255 * raise +
        0.079 * stride +
        (heavy ? 0.53 : 0.249) * injured +
        0.16 * airborne)
    arm.rotation.y =
      side * 0.14 + (lead ? (swipe ? 1.02 * load - 0.36 * hit - 0.93 * drag : -0.28 * reach) : 0.27 * hit)
    wrist.rotation.set(
      0.112 + 0.123 * sin(breath * 1.32 + side) - 0.49 * extend,
      0.39 * side * (1 - tense),
      side * (0.067 - 0.19 * reach),
    )
    fingers.rotation.x =
      0.26 +
      0.132 * cos(breath * 1.31 + side) +
      0.21 * stride +
      0.81 * capture +
      0.38 * wind -
      0.46 * extend +
      0.31 * drag
  }
  if (t.boss && t.attack === 'cast' && t.wind) {
    const u = t.wind
    const bend = smoothstep(u, 0, 0.265) - smoothstep(u, 0.34, 0.636)
    const load = smoothstep(u, 0.41, 0.66) - smoothstep(u, 0.67, 0.794)
    const drive = smoothstep(u, 0.665, 0.827) - smoothstep(u, 0.83, 1)
    torso.position.x -= 0.073 * bend
    torso.position.y -= 0.42 * bend + 0.06 * drive
    torso.position.z += 0.086 * bend + 0.052 * load - 0.083 * drive
    torso.rotation.x += -1.04 * bend + 0.23 * load - 0.41 * drive
    torso.rotation.y += 0.53 * bend + 0.51 * load - 0.48 * drive
    torso.rotation.z += 0.236 * bend - 0.114 * load + 0.13 * drive
    head.rotation.x += 0.15 * bend + 0.24 * drive
    head.rotation.y += (0.33 - head.rotation.y) * bend
    limbs[1].arm.rotation.z += 0.63 * bend
    limbs[1].arm.rotation.x += 0.69 * load - 0.53 * drive
  }
  if (heavy && !t.staged) support(r, t, dt, stomp ? stamp : 0, down)
  return Math.min(1, load * 0.51 + hit + 0.24 * drag + hold)
}
