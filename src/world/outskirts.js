import { PI, sin, cos, abs, floor, seeded } from '../core/math.js'
import { fieldHeight, inside, noise, trailX, plots, crop } from './layout.js'

// Uneven stands with open grazing areas, solitary trees, scree and hedgerows.
export function outskirts(w, tree) {
  const f = w.batch.frame(),
    r = seeded(263)
  const occupied = new Set()
  const free = (x, z) => !inside(x, z, -12) && abs(z + 130) > 11 && abs(x - trailX(z)) > 8 && !crop(x, z, 1.4)
  for (let i = 0; i < 39750; i++) {
    const x = r(-716, 716),
      z = r(-681, 699)
    if (!free(x, z)) continue
    const density = noise(x / 88, z / 87) + noise(x / 28, z / 37) * 0.52
    const id = floor(x / 6) * 1000 + floor(z / 6)
    if (occupied.has(id) || r() > 0.022 + Math.max(0, density + 0.102) * 1.19) continue
    occupied.add(id)
    tree(w, x, z, r(6.4, 15.5) * (1 + density * 0.29), true)
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 34; j++) {
      const z = s * (178 + j * 10.7 + r(-1.7, 1.7)),
        x = trailX(z) + (j % 3 ? 1 : -1) * r(8.3, 18.4)
      tree(w, x, z, r(6.1, 13), true)
      for (let i = 0; i < 3; i++) w.shrubs.push([x + r(-3, 3), z + r(-3, 3), r(1.14, 2.4)])
    }
    for (const side of [-1, 1]) {
      let last
      for (let j = 0; j < 140; j++) {
        if (j % 26 > 21 || noise(j * 0.12, s * side) < -0.39) {
          last = null
          continue
        }
        const z = s * (s > 0 ? 164 : 143) + s * j * 2.7,
          x = trailX(z) + side * (5.93 + sin(j * 0.21) * 0.64),
          h = fieldHeight(x, z)
        const spans = z > 160 && z < 245 ? new Map() : null
        w.batch.building = spans
        f.box(x, h + 0.455, z, 0.104, 1.17, 0.132, 0x63462c, 1, 1, r(-0.06, 0.06), r(-0.096, 0.096))
        if (last)
          for (const dh of [0.434, 0.815])
            f.beam(last.x, last.h + dh, last.z, x, h + dh, z, 0.085, 0x906d47, 1, 1, 'box', 0.132)
        w.batch.building = null
        if (spans) {
          const prev = last || { x, z }
          ;(w.rails ??= []).push({
            spans,
            x: (prev.x + x) / 2,
            z: (prev.z + z) / 2,
            a: 0.28,
            b: Math.abs(z - prev.z) / 2 + 0.1,
            base: h,
            top: h + 1.1,
            on: true,
          })
        }
        last = { x, z, h }
      }
    }
  }
  for (let i = 0; i < 1400; i++) {
    const x = r(-570, 575),
      z = r(-590, 573)
    if (!free(x, z)) continue
    if (i % 2 === 0) {
      w.shrubs.push([x, z, r(0.72, 2.3)])
      continue
    }
    const size = r(0.37, 3.23)
    for (let j = 0; j < 5; j++) {
      const u = x + r(-size, size),
        v = z + r(-size, size),
        k = size * (j ? 0.41 : 1) * r(0.54, 1.34)
      const y = fieldHeight(u, v)
      f.part(
        'rock',
        u,
        y + k * 0.082,
        v,
        k * 1.26,
        k * 0.86,
        k,
        j % 2 ? 0x706e5d : 0x918c75,
        7,
        j ? 1 : 0,
        r(-0.29, 0.29),
        r(-0.33, 0.33),
        r(0, PI),
      )
      if (k > 1) w.physics.add(u, v, k, k * 0.78, y + k * 0.469, 0, y - 1)
    }
  }
  for (const { x, z, c, s, w: width, d } of plots) {
    for (const side of [-1, 1]) {
      let last
      const count = Math.ceil(d * 0.64)
      for (let j = 0; j <= count; j++) {
        const u = side * (width + 0.42),
          v = ((j / count) * 2 - 1) * d
        const px = x + c * u + s * v,
          pz = z + c * v - s * u,
          h = fieldHeight(px, pz)
        f.box(px, h + 0.4, pz, 0.14, 1.23, 0.144, 0x7a5632, 1, 1, 0, r(-0.067, 0.067))
        if (last) f.beam(last.px, last.h + 0.69, last.pz, px, h + 0.69, pz, 0.122, 0x996f4b, 1, 1)
        if (j % 7 === 0) w.shrubs.push([px + 0.6 * side, pz, r(1, 1.6)])
        last = { px, pz, h }
      }
    }
    for (let j = 0; j < 5; j++) {
      const u = r(-0.87, 0.87) * width,
        v = r(-0.84, 0.84) * d
      const px = x + c * u + s * v,
        pz = z + c * v - s * u,
        h = fieldHeight(px, pz)
      const stack = w.batch.frame(px, pz, r(0, PI), h)
      stack.part('taper', 0, 0.58, 0, 1.68, 1.44, 1.66, 0xb88934, 8, 1)
      stack.part('cone', 0, 1.59, 0, 1.277, 0.9, 1.283, 0xdeb557, 8, 1)
      stack.part('tube', 0, 1.17, 0, 1.417, 0.064, 1.419, 0x80552b, 1, 2)
      for (let k = 0; k < 23; k++) {
        const a = k * 2.4
        stack.beam(
          cos(a) * 0.84,
          0.07,
          sin(a) * 0.84,
          cos(a) * 0.56,
          1.41,
          sin(a) * 0.56,
          0.078,
          0xd7ad4f,
          8,
          2,
          'rod',
        )
      }
      w.physics.add(px, pz, 1.23, 1.24, h + 1.64, 0, h - 0.3)
    }
  }
  for (let i = 0; i < 4600; i++) {
    const z = r(165, 574),
      x = trailX(z) + (i % 2 ? 1 : -1) * r(2.3, 5.5),
      k = r(0.03, 0.21)
    f.part(
      'rock',
      x,
      fieldHeight(x, z),
      z,
      k,
      k * 0.58,
      k * 0.86,
      0x95856e,
      7,
      3,
      r(-0.42, 0.42),
      0,
      r(0, PI),
    )
  }
}
