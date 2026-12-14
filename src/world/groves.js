import { seeded, floor, abs } from '../core/math.js'
import { fieldHeight, noise, trailX, north } from './layout.js'

// The town and its farms have authored trees. Beyond them each 96 m square
// generates its own deterministic stand, shared with the collision queries.
export function grove(i, j) {
  const trees = []
  const r = seeded(Math.imul(i, 1274126177) ^ Math.imul(j, 10619863) ^ 0x9a144)
  for (let k = 0; k < 144; k++) {
    const x = i * 96 + (k % 12) * 8 + r(0.84, 7.16),
      z = j * 96 + floor(k / 12) * 8 + r(0.84, 7.16)
    if (abs(x) <= 716 && z >= -681 && z <= 699) continue
    const density = noise(x / 88, z / 87) + noise(x / 28, z / 37) * 0.52
    if (abs(x - trailX(z)) < 7 || r() > 0.048 + Math.max(0, density + 0.085) * 1.27) continue
    const h = r(6.5, 15.3) * (1 + density * 0.24),
      y = fieldHeight(x, z)
    const type = r() < 0.36 ? 3 : floor(r(0, 3))
    if (abs(z - north) < 12 && abs(x) < 1498) continue
    trees.push({
      x,
      y,
      z,
      h,
      type,
      rotation: r(0, 6.283),
      tone: r(0.72, 1.22),
      a: h * 0.028,
      b: h * 0.028,
      c: 1,
      s: 0,
      base: y - 1,
      top: y + 0.47 * h,
      on: true,
      tag: 'tree',
    })
  }
  return trees
}
