import { vec, clamp, TAU, sin, cos, lerp, smoothstep } from '../core/math.js'

// Exact solution over dt for a critically damped spring with a fixed target.
function spring(x) {
  let velocity = 0
  return (target, omega, dt) => {
    const offset = x - target
    const c = (velocity + omega * offset) * dt
    const decay = Math.exp(-omega * dt)
    velocity = (velocity - omega * c) * decay
    return (x = target + (offset + c) * decay)
  }
}

// Bend at the collar follows the shoulders. Lower rows carry progressively
// more material, so they lag behind changes of direction and air speed.
// Integrating unit tangents keeps length exact without projection impulses.
export class Cape {
  constructor(n = 42) {
    this.rows = Array.from({ length: n + 1 }, () => vec())
    this.bends = Array.from({ length: n }, (_, i) => {
      const u = (i + 0.5) / n,
        rest = 0.595 - 0.348 * smoothstep(u, 0.22, 1)
      return { u, rest, pitch: spring(rest), roll: spring(0) }
    })
    this.update(0, 0, 0, 0)
  }
  update(t, wind, turn, dt) {
    const ds = 0.901 / this.bends.length
    for (let i = 0; i < this.bends.length; i++) {
      const { u, rest, pitch, roll } = this.bends[i]
      const response = 18 - 11 * u
      const angle = pitch(
        clamp(
          rest + wind * (0.4 + 0.48 * u) + u * (0.014 + 0.043 * wind) * sin(2.27 * t - 3.2 * u),
          0.22,
          1.32,
        ),
        response,
        dt,
      )
      const bank = roll(
        u * (turn * 0.86 - 0.048 + (0.031 + wind * 0.081) * sin(1.56 * t - 2.5 * u)),
        response * 0.93,
        dt,
      )
      this.rows[i + 1]
        .set(sin(bank), -cos(angle) * cos(bank), sin(angle) * cos(bank))
        .multiplyScalar(ds)
        .add(this.rows[i])
    }
    return this.rows
  }
}

export function strideLength(run) {
  return lerp(1.48, 3.52, run)
}
export function hipDrop(phase, run) {
  const contact = 0.5 + 0.5 * cos(TAU * phase * 2)
  return lerp(0.016 + 0.072 * contact, 0.064 + 0.082 * (1 - contact), run)
}
// Phase zero is heel strike. During stance the offset advances by exactly
// the distance the pelvis travels. A cubic returns the foot for the next step.
export function footfall(phase, side, run, strength, length = strideLength(run)) {
  const f = (phase + (side < 0 ? 0.5 : 0)) % 1
  const stance = lerp(0.531, 0.216, run)
  const u = clamp((f - stance) / (1 - stance), 0, 1)
  const z = (f - 0.5 * stance - smoothstep(u, 0, 1)) * length * strength
  const arc = sin(u * Math.PI)
  const toe = arc * (0.5 + 0.5 * cos(u * Math.PI))
  const heel = smoothstep(f, stance * 0.74, stance) * (1 - u) ** 5
  const height = strength * (arc * (0.097 + run * 0.213) + 0.09 * toe + 0.072 * heel)
  return { z, height, tilt: strength * (-0.36 * heel - 0.61 * toe + 0.117 * arc) }
}
export function solveLeg(step, drop, thigh = 0.421, shin = 0.421) {
  const dy = drop - step.height,
    reach = clamp(Math.hypot(step.z, dy), 0.1, thigh + shin)
  const hip =
    Math.atan2(-step.z, dy) +
    Math.acos(clamp((thigh * thigh + reach * reach - shin * shin) / (2 * thigh * reach), -1, 1))
  const knee = -Math.acos(clamp((reach * reach - thigh * thigh - shin * shin) / (2 * thigh * shin), -1, 1))
  return [hip, knee, step.tilt - hip - knee]
}

// Analytic eased shuttle with individual acceleration, dwell and turn.
// Integrating speed gives a continuous foot phase through each reversal.
export function promenade(a, t) {
  const pace = 1.27 + 0.24 * sin(a.phase * 4)
  const pause = 1.8 + 1.13 * cos(a.phase * 2)
  const ramp = 0.56
  const travel = (2 * a.route) / pace + ramp
  const period = travel + pause
  const age = t + period * (0.36 + a.phase * 0.41)
  const leg = Math.floor(age / period),
    time = age - leg * period
  const f = Math.min(time, travel),
    dir = leg % 2 ? -1 : 1
  const speed = clamp(Math.min(f, travel - f) / ramp, 0, 1)
  const progress =
    pace *
    (f < ramp
      ? (0.5 * f * f) / ramp
      : f < travel - ramp
        ? f - 0.5 * ramp
        : travel - ramp - (0.5 * (travel - f) ** 2) / ramp)
  const turn = smoothstep(time - travel, pause * 0.14, pause * 0.94)
  return {
    dist: dir * (progress - a.route),
    yaw: ((leg % 2) + turn) * Math.PI,
    speed,
    steps: (2 * a.route * leg + progress) / (a.step * a.h),
  }
}

// The south-road crowd hears the alarm before the breach. Measure distance
// along a straight escape lane, a quarter bend, then the z = 70 cross street.
// This shares the encounter clock so pause, skip and replay also move the crowd.
export function evacuate(a, clock) {
  const side = Math.sign(a.x)
  const lane = a.z === 133 ? 1.9 : 2.72
  const radius = 4,
    arc = (radius * TAU) / 4
  const straight = a.z - 70 - radius
  const refuge = a.z === 133 ? 18 : a.z === 111 ? 22 : 26
  const length = straight + arc + refuge - radius - lane
  const pace = 4.85 + 0.32 * sin(a.phase * 3)
  const ramp = 0.55,
    end = length / pace + ramp
  const t = clamp(clock - 0.27 - 0.25 * (1 + cos(a.phase)), 0, end)
  const speed = clamp(Math.min(t, end - t) / ramp, 0, 1)
  const travel =
    t < ramp
      ? (0.5 * pace * t * t) / ramp
      : t > end - ramp
        ? length - (0.5 * pace * (end - t) ** 2) / ramp
        : pace * (t - ramp * 0.5)
  const angle = clamp((travel - straight) / radius, 0, TAU / 4)
  const x = side * (lane + radius * (1 - cos(angle)) + Math.max(0, travel - straight - arc))
  const z = a.z - Math.min(straight, travel) - radius * sin(angle)
  const step = 2.89 + 0.18 * sin(a.phase)
  return { x, z, yaw: Math.PI - a.yaw - side * angle, speed, steps: travel / (step * a.h), step }
}
