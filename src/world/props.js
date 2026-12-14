import * as T from 'three'
import { PI, TAU, sin, cos, rnd, pick, canvas, texture, mesh } from '../core/math.js'
import { banner } from '../materials/heraldry.js'
const oak = 0x74442a,
  wood = 0xa37546,
  dark = 0x462e22,
  metal = 0x3b3934,
  stone = 0xc1ac8f
export function sign(w, f, x, y, z, text, width = 2.35) {
  const c = canvas(512, 160)
  c.fillStyle = '#30251e'
  c.fillRect(0, 0, 512, 160)
  c.strokeStyle = '#dbb36e'
  c.lineWidth = 5
  c.strokeRect(8, 8, 496, 144)
  c.lineWidth = 2
  c.strokeRect(18, 18, 476, 124)
  c.textAlign = 'center'
  c.fillStyle = '#ffe0a0'
  c.font = 'bold 48px Georgia,serif'
  c.fillText(text.toUpperCase(), 256, 97, 448)
  const [a, b] = f.point(x, z + 0.06)
  const m = mesh(
    w.scene,
    new T.PlaneGeometry(width, width * 0.3125),
    new T.MeshStandardMaterial({ map: texture(c) }),
    a,
    y,
    b,
  )
  m.rotation.y = f.yaw
  f.box(x, y, z, width + 0.08, width * 0.3125 + 0.08, 0.1, dark, 1)
}
export function barrel(f, x, z, y = 0, l = 2) {
  f.part('taper', x, y + 0.73, z, 0.8, 0.49, 0.8, oak, 1, l)
  f.part('taper', x, y + 0.25, z, 0.8, 0.5, 0.8, oak, 1, l, PI)
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12
    for (const d of [-1, 1]) {
      f.beam(
        x + sin(a) * 0.4,
        y + 0.482,
        z + cos(a) * 0.4,
        x + sin(a) * 0.307,
        y + 0.487 + d * 0.477,
        z + cos(a) * 0.307,
        0.014,
        dark,
        1,
        3,
      )
    }
  }
  for (let j = -2; j <= 2; j++)
    f.box(x + j * 0.108, y + 0.978, z, 0.101, 0.019, 0.54 - 0.055 * j * j, wood, 1, 3)
  f.part('rod', x + 0.179, y + 0.994, z, 0.074, 0.027, 0.074, dark, 1, 3)
  for (const h of [0.12, 0.48, 0.86])
    f.part('tube', x, y + h, z, h === 0.48 ? 0.82 : 0.68, 0.062, h === 0.48 ? 0.82 : 0.68, metal, 10, l)
}
export function crate(f, x, z, y = 0, l = 2) {
  f.box(x, y + 0.41, z, 0.92, 0.81, 0.88, wood, 1, l)
  for (let j = -2; j <= 2; j++) {
    for (const t of [-1, 1]) f.box(x + j * 0.164, y + 0.41, z + 0.442 * t, 0.012, 0.61, 0.013, dark, 1, 3)
    f.box(x + j * 0.174, y + 0.828, z, 0.168, 0.03, 0.844, oak, 1, 3)
  }
  for (const h of [0.07, 0.75]) f.box(x, y + h, z, 0.99, 0.114, 0.94, oak, 1, l)
  for (const s of [-1, 1])
    f.beam(x - 0.39, y + 0.1, z + s * 0.45, x + 0.4, y + 0.73, z + s * 0.45, 0.085, oak, 1, l)
}
export function pot(f, x, z, y = 0) {
  f.part('taper', x, y + 0.285, z, 0.56, 0.56, 0.56, 0xb94f32, 0, 2, PI)
  f.part('tube', x, y + 0.53, z, 0.63, 0.13, 0.63, 0xcb6238, 0, 2)
  f.part('tube', x, y + 0.599, z, 0.542, 0.012, 0.542, 0x3c2c19, 6, 2)
  for (let j = 0; j < 11; j++) {
    const a = j * 2.4,
      r = 0.215 * Math.sqrt(j / 11)
    f.flower(
      x + r * cos(a),
      y + 0.593,
      z + r * sin(a),
      rnd(0.26, 0.49),
      pick([0xffaf32, 0xff5843, 0xf8efda, 0xc34365]),
      j % 2,
    )
  }
}
export function fence(f, x, z, n) {
  for (let i = 0; i <= n; i++) f.box(x + i * 0.39, 0.53, z, 0.23, 1.06, 0.09, wood, 1, 2)
  for (const y of [0.32, 0.84]) f.box(x + n * 0.195, y, z - 0.08, n * 0.39 + 0.22, 0.12, 0.12, oak, 1, 1)
}
export function bench(f, x, z) {
  for (let i = 0; i < 3; i++) f.box(x, 0.49, z + i * 0.195, 2.3, 0.1, 0.18, wood, 1, 2)
  for (const s of [-1, 1]) {
    f.box(x + s * 0.86, 0.24, z + 0.18, 0.13, 0.45, 0.57, dark, 1, 2)
    f.box(x + s * 0.86, 0.62, z - 0.09, 0.12, 0.94, 0.11, dark, 1, 2, -0.09)
  }
  for (const y of [0.82, 1.03]) f.box(x, y, z - 0.07, 2.25, 0.15, 0.1, wood, 1, 2)
}
function lamp(w, x, z) {
  const f = w.batch.frame(x, z)
  f.part('tube', 0, 1.9, 0, 0.125, 3.8, 0.125, metal, 10, 1)
  f.part('taper', 0, 0.53, 0, 0.36, 1.1, 0.36, metal, 10, 1)
  f.part('taper', 0, 3.73, 0, 0.51, 0.64, 0.51, 0xffc267, 12, 1, PI)
  for (const s of [-1, 1])
    for (const t of [-1, 1]) f.box(0.16 * s, 3.73, 0.16 * t, 0.036, 0.68, 0.036, metal, 10, 2)
  f.part('cone', 0, 4.22, 0, 0.79, 0.4, 0.79, metal, 10, 1)
  for (const y of [0.172, 1.067, 3.31, 4.062])
    f.part(
      'tube',
      0,
      y,
      0,
      y > 4 ? 0.59 : y < 0.2 ? 0.406 : 0.229,
      0.064,
      y > 4 ? 0.59 : y < 0.2 ? 0.406 : 0.229,
      0x94673f,
      10,
      2,
    )
  f.part('sphere', 0, 4.43, 0, 0.148, 0.153, 0.148, 0xbb9255, 10, 2)
  f.part('tube', 0, 3.4, 0, 0.52, 0.09, 0.52, metal, 10, 2)
  w.physics.add(x, z, 0.25, 0.25, 4.3)
}
export function cart(w, x, z, a) {
  const f = w.batch.frame(x, z, a)
  f.box(0, 0.74, 0, 1.52, 0.19, 2.45, wood, 1, 1)
  for (const s of [-1, 1]) {
    for (let y = 0; y < 4; y++) {
      f.box(s * 0.73, 0.89 + y * 0.163, 0, 0.09, 0.14, 2.44, oak, 1, 2)
      f.box(0, 0.89 + y * 0.163, -1.19, 1.47, 0.14, 0.12, wood, 1, 2)
    }
    f.box(s * 0.53, 0.71, 1.77, 0.11, 0.11, 3.61, dark, 1, 1, 0.14)
    f.part('wheel', s * 0.94, 0.65, 0, 1.28, 1.28, 1.28, metal, 10, 2, 0, 0, PI / 2)
    f.part('tube', s * 0.94, 0.65, 0, 0.26, 0.34, 0.26, oak, 1, 2, 0, PI / 2)
    for (let i = 0; i < 6; i++) f.box(s * 0.94, 0.65, 0, 0.08, 1.23, 0.066, wood, 1, 2, (i * PI) / 6)
    f.box(0, 1.25, s * 0.53, 1.34, 0.81, 1, 0xd6a035, 8, 1)
  }
  w.physics.add(x, z, 1.92, 2.58, 1.75, a)
}
function well(w, x, z) {
  const f = w.batch.frame(x, z)
  f.part('tube', 0, 0.46, 0, 2.55, 0.94, 2.55, stone, 7, 1)
  w.wells.push([x, z, 1.095, 0.955])
  for (let j = 0; j < 16; j++) {
    const a = (j * TAU) / 16
    f.box(sin(a) * 1.17, 1.014, cos(a) * 1.17, 0.452, 0.18, 0.274, j % 2 ? 0xccb48d : stone, 7, 2, 0, 0, a)
  }
  f.part('tube', 0, 1.324, 0, 0.39, 0.41, 0.39, oak, 1, 2)
  for (const y of [1.18, 1.48]) f.part('tube', 0, y, 0, 0.405, 0.036, 0.405, metal, 10, 2)
  for (const s of [-1, 1]) {
    f.box(s, 1.81, 0, 0.16, 2.1, 0.19, dark, 1, 1)
    f.box(0.7 * s, 3, 0, 1.78, 0.16, 2.71, 0xba5025, 4, 1, 0, -s * 0.49)
  }
  f.box(0, 2.23, 0, 2.72, 0.16, 0.16, oak, 1, 1)
  f.box(0, 1.61, 0, 0.039, 1.3, 0.039, wood, 1, 2)
  w.physics.add(x, z, 2.52, 2.52, 3.5)
  w.footprint(x, z, 2.1, 2.1)
}
function stall(w, x, z, angle, color) {
  const f = w.batch.frame(x, z, angle)
  f.box(0, 0.49, 0, 4.45, 0.92, 1.87, oak, 1, 1)
  for (let i = 0; i < 17; i++) f.box((i - 8) * 0.256, 0.54, 0.94, 0.242, 0.84, 0.085, wood, 1, 2)
  for (const side of [-1, 1]) {
    f.box(0, 0.151, side * 0.982, 4.51, 0.126, 0.084, dark, 1, 2)
    f.box(0, 0.91, side * 0.982, 4.52, 0.074, 0.084, dark, 1, 2)
    for (let i = 0; i < 17; i++)
      f.part('rod', (i - 8) * 0.256, 0.907, side * 1.034, 0.037, 0.027, 0.037, 0xb7a484, 10, 3, PI / 2)
    for (const x of [-2.13, 2.13]) {
      f.beam(x, 2.26, side * 0.91, x, 2.84, side * 1.48, 0.066, wood, 1, 2)
      for (let j = 0; j < 4; j++)
        f.part('tube', x, 2.237 + j * 0.036, side * 0.92, 0.194, 0.034, 0.194, 0xc69962, 1, 3)
    }
  }
  f.box(0, 1, 0, 4.72, 0.13, 2.21, 0x986037, 1, 1)
  for (const s of [-1, 1])
    for (const t of [-1, 1]) f.part('rod', s * 2.13, 1.6, t * 0.92, 0.14, 3.2, 0.14, dark, 1, 1)
  for (let i = 0; i < 12; i++) {
    const c = i % 2 ? 0xffe4b2 : color
    for (const s of [-1, 1]) {
      f.box((i - 5.5) * 0.43, 3.15, s * 0.84, 0.431, 0.085, 1.82, c, 13, 0, s * 0.36)
      f.box((i - 5.5) * 0.43, 2.67, s * 1.69, 0.431, 0.41, 0.09, c, 13, 1)
      f.part('tube', (i - 5.5) * 0.43, 2.51, s * 1.69, 0.424, 0.09, 0.42, c, 13, 2, PI / 2)
    }
  }
  for (let i = -2; i <= 2; i++) {
    const c = pick([0xcf3015, 0xf69216, 0x97ba2e, 0xffcc3d, 0x723347, 0xa52d17])
    for (const t of [-1, 1]) {
      f.box(i * 0.9, 1.17, t * 0.73, 0.91, 0.19, 0.07, wood, 1, 2)
      f.box(i * 0.9 + 0.43 * t, 1.17, 0, 0.085, 0.2, 1.47, wood, 1, 2)
    }
    for (let j = 0; j < 33; j++) {
      const r = rnd(0.153, 0.231),
        u = i * 0.9 + rnd(-0.31, 0.31),
        v = rnd(-0.63, 0.63)
      const y = 1.188 + (j > 21 ? 0.144 : 0)
      const pear = c === 0x97ba2e,
        plum = c === 0x723347
      const tone = new T.Color(c).multiplyScalar(0.91 + 0.21 * sin(j * 7.4))
      f.part('sphere', u, y, v, r, r * (pear ? 1.18 : plum ? 1.1 : 0.89), r, tone, 0, 3)
      if (pear) f.part('sphere', u + 0.014, y + r * 0.34, v, r * 0.68, r * 0.81, r * 0.68, tone, 0, 3)
      if (j > 17) {
        const stem = y + r * (pear ? 0.71 : 0.4)
        f.beam(u, stem, v, u + 0.023, stem + 0.054, v + 0.018, 0.017, dark, 1, 3, 'rod')
        if (j % 3)
          f.part(
            'sphere',
            u + 0.047,
            stem + 0.034,
            v + 0.02,
            0.108,
            0.016,
            0.055,
            j % 2 ? 0x608130 : 0x43572b,
            0,
            3,
            0.21,
            0.38,
            j,
          )
      }
    }
  }
  crate(f, 2.74, 0.22, 0, 1)
  barrel(f, -2.88, 0, 0, 1)
  w.physics.add(x, z, 4.7, 2.15, 1.47, angle)
  w.physics.add(x, z, 5.12, 3.5, 3.57, angle, 2.48)
  w.footprint(x, z, 4.7, 2.2, angle)
}
export function plaza(w) {
  const f = w.batch.frame()
  for (const x of [-8.02, 8.02])
    for (const z of [-19.8, 19.8]) {
      const box = w.batch.frame(x, z)
      box.box(0, 0.173, 0, 3.39, 0.269, 1.43, 0x402716, 6, 2)
      for (const side of [-1, 1]) {
        box.box(0, 0.2, side * 0.75, 3.55, 0.348, 0.103, 0x8b5637, 1, 2)
        box.box(side * 1.72, 0.2, 0, 0.105, 0.348, 1.57, 0x74432b, 1, 2)
        box.box(0, 0.361, side * 0.75, 3.57, 0.061, 0.131, 0xb47743, 1, 2)
        for (const u of [-1.62, -0.53, 0.51, 1.62]) {
          box.box(u, 0.198, side * 0.789, 0.094, 0.369, 0.06, 0x554235, 10, 2)
          for (const h of [0.083, 0.292])
            box.part('sphere', u, h, side * 0.816, 0.026, 0.026, 0.026, 0xb58847, 10, 3)
        }
      }
      w.physics.add(x, z, 3.56, 1.61, 0.388)
    }
  f.part('tube', 0, 0.12, 0, 7, 0.28, 7, stone, 7)
  f.part('tube', 0, 0.5, 0, 5.9, 0.66, 5.9, 0xac9a87, 7)

  for (let i = 0; i < 24; i++) {
    const a = (i * PI) / 12
    f.box(2.91 * sin(a), 0.86, 2.91 * cos(a), 0.77, 0.24, 0.44, 0xe7d5b4, 7, 1, 0, 0, a)
  }
  for (const h of [1, 2.66]) {
    const d = h === 1 ? 2 : 1.24
    f.part('taper', 0, h + 0.55, 0, d * 0.54, 1.58, d * 0.54, stone, 7)
    f.part('taper', 0, h + 1.29, 0, d * 1.44, 0.56, d * 1.44, 0xd9c7a7, 7, 0, PI)
    f.part('tube', 0, h + 1.6, 0, d * 1.48, 0.12, d * 1.48, stone, 7)
    for (let j = 0; j < 18; j++) {
      const a = (j * TAU) / 18
      f.part(
        'sphere',
        sin(a) * d * 0.704,
        h + 1.534,
        cos(a) * d * 0.704,
        0.104,
        0.122,
        0.104,
        0xba9356,
        10,
        2,
      )
    }
  }
  f.part('sphere', 0, 4.51, 0, 0.74, 0.74, 0.74, 0xc7974c, 10)
  w.physics.add(0, 0, 5.86, 5.86, 1.4)
  w.footprint(0, 0, 5.6, 5.6)
  for (const s of [-1, 1]) {
    for (let j = 0; j < 5; j++)
      stall(
        w,
        s * (11 + sin(j * 2)),
        (j - 2) * 7.32,
        (-s * PI) / 2,
        [0xb23622, 0x60806b, 0xd19230, 0x365876, 0x9d3520][j],
      )
    for (let z = -111; z < 142; z += 16) lamp(w, s * 6.45, z)
    for (const z of [-19, 19]) bench(w.batch.frame(s * 5, z, z < 0 ? 0 : PI), 0, 0)
    for (const z of [-74, 52, 98]) well(w, s * (z === 98 ? 40 : 65), z)
    for (const z of [-65, 24, 85, 116]) cart(w, s * 5, z + s * 3, 0.19 * s)
    cart(w, s * 14, 18.5, PI / 2)
  }
  for (const z of [-19, 19, 64, 105, -59]) {
    for (const s of [-1, 1]) {
      f.box(s * 8, 3.65, z, 0.19, 7.3, 0.19, dark, 1, 1)
      banner(w.scene, s * 8, 5.91, z + 0.12, 1.43, 2.67, z > 0 ? PI : 0, z > 100 ? 1 : 0)
    }
    for (let i = -12; i <= 12; i++) {
      const x = i * 0.645,
        h = 5.7 + x * x * 0.023
      f.box(x, h, z, 0.66, 0.031, 0.032, metal, 10, 1, 0, x * 0.046)
      f.part(
        'cone',
        x,
        h - 0.34,
        z,
        0.48,
        0.7,
        0.11,
        pick([0xc64628, 0xf6c469, 0x457a7b, 0xffefce]),
        13,
        1,
        PI,
        0,
        PI / 4,
      )
    }
  }
  sign(w, w.batch.frame(-140, -117), 2, 2, 0.05, 'Wall stairs →', 3.15)
  f.box(-138, 1, -117, 0.14, 2, 0.14, dark, 1, 1)
  sign(w, w.batch.frame(27, -118), 0, 2, 0, 'Wall lift')
  f.box(27, 1, -118, 0.14, 2, 0.14, dark, 1, 1)
}
