import { Group } from 'three'
import { Batch } from '../core/batch.js'
import { PI, abs } from '../core/math.js'
import { barrel, crate, bench, sign } from './props.js'
import { bridges } from './layout.js'
const oak = 0x8d5c37,
  plank = 0xb08457,
  tar = 0x3b2a22,
  iron = 0x414448
function punt(w, x, z, yaw) {
  const hull = new Group(),
    batch = new Batch(hull, w.mat)
  w.scene.add(hull)
  hull.position.set(x, 0, z)
  hull.rotation.y = yaw
  w.boats.push(hull)
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const block = (u, v, width, depth, height) =>
    w.physics.add(x + u * c + v * s, z + v * c - u * s, width, depth, height, yaw, -0.45, 'boat')
  block(0, 0, 2.55, 7.16, -0.094)
  block(0, 0, 2, 1.1, 1.23)
  for (const side of [-1, 1]) {
    block(side * 1.34, 0, 0.22, 7.35, 0.52)
    block(0, side * 3.56, 2.64, 0.28, 0.59)
    block(0, side * 1.97, 2.59, 0.41, 0.306)
  }
  const f = batch.frame(),
    { box, beam, part } = f
  box(0, -0.254, 0, 2.55, 0.16, 7.16, tar, 1)
  for (let j = -8; j <= 8; j++) box(0, -0.154, 0.405 * j, 2.42, 0.12, 0.386, plank, 1, 1)
  for (const s of [-1, 1]) {
    box(s * 1.276, 0.05, 0, 0.11, 0.76, 7.36, oak, 1, 0, 0, -s * 0.196)
    box(0, 0.187, s * 3.56, 2.64, 0.81, 0.24, oak, 1, 0, s * 0.29)
    box(0, 0.246, s * 1.97, 2.59, 0.12, 0.41, plank, 1, 1)
    box(s * 1.361, 0.46, 0, 0.19, 0.12, 7.35, tar, 1, 1)
    beam(s * 1.36, 0.443, 3, s * 2.6, 0.69, 4, 0.066, tar, 1, 1, 'rod')
    for (const h of [-3, -1, 1, 3]) part('rod', s * 1.3, 0.266, h, 0.16, 0.81, 0.16, oak, 1, 2)
  }
  barrel(f, -0.65, 0.21, -0.09, 1)
  crate(f, 0.45, 0.24, -0.09, 1)
  beam(-0.8, 0.4, 2.29, 0.49, 0.71, -1.11, 0.082, tar, 1, 1, 'rod')
  batch.finish()
  // The contents move as one hull. Its local bounds work for both the
  // player and reflected cameras, so all LODs can be culled independently.
  for (const part of hull.children) {
    part.computeBoundingSphere()
    part.frustumCulled = true
  }
}
export function waterfront(w) {
  const f = w.batch.frame(),
    ph = w.physics
  for (const s of [-1, 1]) {
    for (let i = -120; i < 76; i += 6) {
      if (bridges.some((b) => abs(b - i) < 7)) continue
      const xx = -32 + s * 5.12
      // Break the rail into bays with access openings along each bank.
      const length = i % 12 === 0 ? 3.5 : 5.94
      const center = i - 3 + length / 2
      f.box(xx, 0.827, center, 0.131, 0.107, length, oak, 1, 1)
      ph.add(xx, center, 0.18, length, 0.89, 0, 0.09, 'rail')
      if (length < 5) f.part('tube', xx, 0.56, i - 3 + length, 0.2, 1.04, 0.2, tar, 1, 1)
      f.part('tube', xx, 0.567, i - 3, 0.21, 1.08, 0.21, tar, 1, 1)
      if (i % 24 === 0) {
        bench(w.batch.frame(xx + s * 2.71, i, (-PI * s) / 2), 0, 0)
        f.part('tube', xx, 0.943, i - 3, 0.275, 0.09, 0.275, iron, 10, 1)
      }
    }
  }
  for (const [s, z] of [
    [-1, 52],
    [1, -16],
    [1, -58],
    [-1, -109],
  ]) {
    const x = -32 + s * 3.98
    ph.add(x, z, 2.4, 10, 0.113, 0, -1.3, 'dock')
    for (let j = -15; j <= 15; j++) f.box(x, 0.043, z + j * 0.322, 2.4, 0.14, 0.31, j % 3 ? plank : oak, 1, 1)
    for (const dz of [-4.8, -2.1, 2.1, 4.8])
      f.part('tube', x - s * 1.08, 0.12, z + dz, 0.26, 1.23, 0.26, tar, 1, 1)
    punt(w, -32 + s * 0.92, z, s * 0.06)
    const shore = w.batch.frame(-32 + s * 7, z, s < 0 ? PI / 2 : -PI / 2)
    crate(shore, -2.4, 0, 0, 1)
    crate(shore, -1.4, 0, 0, 1)
    barrel(shore, -1.8, 0, 0.84, 1)
    barrel(shore, 1.61, 0.13, 0, 1)
    barrel(shore, 2.37, 0.27, 0, 1)
    ph.add(-32 + s * 7, z - 2, 1.01, 1.7, 1.23)
  }
  for (let j = -8; j <= 8; j++) f.part('rod', -32 + j * 0.54, 2.21, -124.4, 0.16, 5.17, 0.16, iron, 10, 1)
  f.box(-32, 4.88, -124, 10.31, 0.85, 1.16, 0xbeb299, 7)
  sign(w, w.batch.frame(-32, -123.36), 0, 4.84, 0, 'North Quay', 3.84)
}
