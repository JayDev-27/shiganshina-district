import { abs, hypot, smoothstep, lerp, sin, cos, floor } from '../core/math.js'
export const R = 174,
  north = -130,
  arcZ = -20,
  south = 154
export const bridges = [-90, -30, 0, 30, 70]
export const stairs = { start: -141, end: -55, z: -120 }
export const lift = { x: 24, z: -120 }
export function radius(x, z) {
  return hypot(x, Math.max(0, z - arcZ))
}
export const inside = (x, z, b = 0) => z > north + b && radius(x, z) < R - b
function hash(x, z) {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1
}
export function noise(x, z) {
  const i = floor(x),
    j = floor(z),
    a = x - i,
    b = z - j,
    u = a * a * (3 - 2 * a),
    v = b * b * (3 - 2 * b)
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v)
}
export function trailX(z) {
  const a = abs(z) - (z > 0 ? 154 : 130)
  return smoothstep(a, 7, 110) * (21 * sin(a * 0.026) + 31 * sin(a * 0.009))
}
export function fieldHeight(x, z) {
  const d = Math.max(radius(x, z) - 181, north - z - 7)
  if (d <= 0) return 0
  const road = smoothstep(abs(x - trailX(z)), 4, 28)
  const valley = 11 * sin(z * 0.018 + 0.41) + 6 * cos(z * 0.049 + x * 0.008) + 4 * sin(x * 0.029 - z * 0.014)
  const hill =
    13 * noise(x / 68, z / 73) +
    4.2 * noise(x / 29, z / 29) +
    1.18 * noise(x / 12, z / 12) +
    0.23 * noise(x / 5, z / 5)
  const base = valley + hill * (0.18 + 0.82 * road)
  const ridge = 32 * noise(x / 172, z / 136) + 23 * (1 - abs(noise(x / 78, z / 103)))
  const local = smoothstep(d, 0, 76) * base + smoothstep(d, 80, 350) * (19 + ridge) * (0.4 + 0.6 * road)
  // The long northern wings sit on a graded shelf. Bound both the cut
  // and fill at the masonry and ease back into the natural valley.
  const edge = Math.max(abs(z - north), abs(x) - 1490)
  const grade = (height) => {
    if (edge >= 128 || abs(x) < 174) return height
    const gradeHeight = 5 * Math.tanh(height / 15)
    return lerp(gradeHeight, height, smoothstep(edge, 14, 128))
  }
  if (d < 240) return grade(local)
  const ox = x + 63 * noise(x / 280, z / 330),
    oz = z + 54 * noise(x / 427, z / 413)
  const hills = 112 * noise(ox / 490, oz / 530) + 37 * noise(ox / 209, oz / 245) + 13 * noise(x / 101, z / 87)
  return grade(lerp(local, 34 + hills + 0.77 * hill + 0.23 * valley, smoothstep(d, 240, 647)))
}
export const cobbles = (x, z) =>
  abs(x) < 7 || (abs(x) < 18 && abs(z) < 21) || bridges.some((b) => abs(z - b) < 3)
export const landmarks = [
  ['Outer Gate', 0, 154, 27],
  ['Inner Gate', 0, -130, 25],
  ['Wall Maria', -90, -130, 53],
  ['Eren’s House', -13, 36, 11],
  ['Armin’s House', -47, -34, 11],
  ['Market Plaza', 0, 0, 4],
  ['Wall Chapel', 26, -10, 33],
  ['West Stairs', -141, -120, 3],
  ['Wall Lift', 24, -120, 5],
  ['Garrison', 15, 126, 12],
  ['The Copper Stag', 14, -36, 14],
  ['Smithy', -79, -99, 9],
  ['Stables', 76, -99, 9],
]

// Half-extents in a rotated field coordinate system. These plots occupy
// shallow clearings on both slopes above the southern coach road.
export const plots = [
  [84, 275, 22, 16, 0.16, 0xc09d40],
  [130, 289, 20, 26, 0.16, 0x8e9c42],
  [65, 330, 22, 24, -0.26, 0xabb047],
  [113, 335, 22, 24, -0.26, 0xd6b952],
  [80, 380, 25, 17, -0.14, 0x869334],
  [141, 381, 31, 25, -0.14, 0xb5a84b],
  [-49, 335, 26, 17, 0.24, 0xc4aa49],
  [-48, 376, 26, 19, 0.24, 0x83973e],
  [-85, 414, 23, 27, -0.34, 0xc4a544],
  [-23, 429, 32, 29, -0.34, 0xaca34b],
  [-108, 497, 34, 24, -0.17, 0x93993d],
  [-34, 489, 34, 21, -0.17, 0xd5b757],
].map(([x, z, w, d, a, color]) => ({ x, z, w, d, c: cos(a), s: sin(a), color }))
export function crop(x, z, margin = 0) {
  if (z < 242 || z > 542 || x < -156 || x > 185) return null
  for (const p of plots) {
    const u = x - p.x,
      v = z - p.z
    if (abs(u * p.c - v * p.s) < p.w + margin && abs(u * p.s + v * p.c) < p.d + margin) return p
  }
  return null
}
