import { TAU, sin, cos } from '../core/math.js'
export const gravity = 9.81
export const waterline = -0.148,
  canalBed = -1.13
export const inCanal = (x, z) => Math.abs(x + 32) < 4.74 && z > -125 && z < 78
export function immersion(p, t) {
  return inCanal(p.x, p.z) && p.y < 0 ? Math.max(0, waterline + waveHeight(p.x, p.z, t) - p.y) : 0
}
export const waves = [
  // wavelength, amplitude, compass angle, phase
  [3.12, 0.021, 0.14, 0.2],
  [1.34, 0.012, -0.73, 1.7],
  [0.78, 0.006, 1.03, 0.77],
  [0.42, 0.0028, -1.94, 3.2],
].map(([length, a, theta, phase]) => {
  const k = TAU / length
  return [k * sin(theta), k * cos(theta), a, Math.sqrt(gravity * k), phase]
})
export function waveHeight(x, z, t) {
  let y = 0
  for (const [u, v, a, w, p] of waves) y += a * sin(x * u + z * v - w * t + p)
  return y
}
export function spout(start, end, source, impact, v = 0.48) {
  const duration = (v + Math.sqrt(v * v + 2 * gravity * (start - end))) / gravity
  return {
    duration,
    at(t) {
      return [source + ((impact - source) * t) / duration, start + v * t - (gravity * t * t) / 2]
    },
  }
}
