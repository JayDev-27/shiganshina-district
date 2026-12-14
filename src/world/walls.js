import { gatehouse } from './gatehouse.js'
import { PI, cos, sin, hypot, atan2, pick, rnd, tint } from '../core/math.js'
import { R, north, south, arcZ, stairs as st, lift } from './layout.js'
import { banner } from '../materials/heraldry.js'
import { Batch } from '../core/batch.js'
const stone = 0xc6bca5,
  base = 0x958977,
  trim = 0xd6c9ae,
  wood = 0x653c28,
  iron = 0x403d38
export function walls(w) {
  const { batch, physics: ph } = w
  function segment(ax, az, bx, bz, index, isNorth = false) {
    const x = (ax + bx) / 2,
      z = (az + bz) / 2,
      len = hypot(bx - ax, bz - az),
      angle = atan2(az - bz, bx - ax)
    const { box, part, beam, point } = batch.frame(x, z, angle)
    box(0, 24.75, 0, len + 0.99, 50.5, 10, tint(stone, rnd(0.925, 1.035)), 3)
    ph.add(x, z, len + 0.98, 10, 50, angle, -2, 'wall')
    for (const side of [-1, 1]) {
      for (const [height, h, depth, color] of [
        [1.5, 3.1, 0.72, base],
        [3.15, 0.38, 0.97, trim],
        [45.65, 0.33, 0.35, base],
        [47.5, 1, 0.52, stone],
        [48.4, 0.52, 0.88, base],
        [49.58, 0.76, 1, trim],
      ]) {
        if (isNorth && side === 1 && height > 45 && x < 45 && x > -155) continue
        box(0, height, (5 + depth * 0.46) * side, len + 0.99, h, depth, color, 3)
      }
      if (!(isNorth && side === 1 && ((x > -66 && x < -46) || (x > 14 && x < 35)))) {
        box(0, 50.48, side * 4.68, len + 0.8, 1, 0.64, stone, 7)
        box(0, 51.02, side * 4.68, len + 0.88, 0.17, 0.85, trim, 7)
        ph.add(...point(0, side * 4.68), len + 0.8, 0.64, 51.1, angle, 50)
      }
      const xx = -len / 2
      if (!(isNorth && side === 1 && x < 45 && x > -155)) {
        box(xx, 23.5, side * 5.24, 2.5, 47, 1.22, 0xb7ab94, 3)
        for (const [y, h, d] of [
          [4, 8, 2.4],
          [8.25, 0.52, 2.7],
          [9.2, 1.42, 1.98],
          [43, 0.5, 1.6],
          [44.1, 1.8, 1.9],
          [46, 2.1, 2.2],
        ])
          box(xx, y, side * 5.28, 3.01, h, d, stone, 3)
        ph.add(...point(xx, side * 5.28), 3.02, 2.4, 47, angle)
      }
      for (let i = 1; i < 6; i++) box(xx + (len * i) / 6, 46.85, side * 5.21, 0.57, 1.6, 0.7, base, 3)
    }
    if (index % 3 === 0) {
      // Decorative silhouettes of the historic wall emplacements.
      part('tube', 0, 50.36, -2.7, 2.6, 0.72, 2.6, iron, 10)
      box(0, 51, -2.7, 1.7, 0.84, 2.1, wood, 1)
      part('taper', 0, 51.57, -3.7, 1.16, 4.8, 1.16, 0x383737, 10, 0, -PI / 2 - 0.12)
      for (const s of [-1, 1]) part('tube', s * 0.88, 51, -2.6, 1.38, 0.29, 1.38, iron, 10, 1, 0, PI / 2)
    }
    if (index % 4 === 1) {
      const [xx, zz] = point(0, 5.76)
      banner(w.scene, xx, 37.6, zz, 5.7, 15.4, angle, index % 8 === 1 ? 1 : 2)
      box(0, 45.32, 5.69, 6.9, 0.22, 0.26, iron, 10)
    }
  }
  let idx = 0
  for (let i = 0; i < 10; i++) {
    segment(-174 + i * 16, -130, -158 + i * 16, -130, idx++, true)
    segment(14 + i * 16, -130, 30 + i * 16, -130, idx++, true)
  }
  for (let i = 0; i < 7; i++) {
    segment(174, north + (i * 110) / 7, 174, north + ((i + 1) * 110) / 7, idx++)
    segment(-174, north + ((i + 1) * 110) / 7, -174, north + (i * 110) / 7, idx++)
  }
  const gap = Math.asin(14 / R)
  for (let i = 0; i < 32; i++) {
    const offset = i < 16 ? 0 : gap * 2
    const a = offset + (i * (PI - 2 * gap)) / 32,
      b = offset + ((i + 1) * (PI - 2 * gap)) / 32
    segment(R * cos(a), arcZ + R * sin(a), R * cos(b), arcZ + R * sin(b), idx++)
  }
  for (const side of [-1, 1]) {
    const f = batch.frame()
    f.box(side * 832, 24.5, north, 1316, 51, 10, stone, 3)
    f.box(side * 832, 49.61, north, 1316, 1.7, 11.9, trim, 3)
    f.box(side * 832, -4, north, 1316, 10, 10.4, base, 3)
    f.box(side * 832, 1.12, north, 1316, 0.45, 10.7, trim, 3)
    ph.add(side * 832, north, 1316, 10.4, 50.5, 0, -9, 'wall')
    for (let i = 0; i < 69; i++) {
      const x = side * (184 + i * 19)
      f.box(x, 19, north, 2.5, 56, 12, stone, 3)
      f.box(x, -1.5, north, 3.35, 15, 13.2, base, 3)
      f.box(x, 6, north, 3.52, 0.55, 13.5, trim, 3)
      ph.add(x, north, 2.5, 12, 47, 0, -9)
      ph.add(x, north, 3.35, 13.2, 6.25, 0, -9)
    }
  }
  gate(w, 0, north, 0, false)
  gate(w, 0, south, PI, true)
  access(w)
}
function gate(w, x, z, yaw, outer) {
  const { box, part, point, beam } = w.batch.frame(x, z, yaw),
    ph = w.physics
  box(0, 37.5, 0, 28.2, 25, 10.2, stone, 3)
  ph.add(x, z, 28, 10, 50, yaw, 24)
  for (const s of [-1, 1]) {
    box(s * 11.5, 12.5, 0, 5.1, 25, 10.4, stone, 3)
    ph.add(...point(s * 11.5, 0), 5.1, 10.4, 50, yaw)
    for (let j = 0; j < 18; j++) {
      const rise = (j + 0.5) * 0.5,
        u = Math.sqrt(81 - rise * rise)
      box((s * (9.1 + u)) / 2, 16 + rise, 0, 9.12 - u, 0.51, 10.5, base, 3)
    }
    box(s * 13.5, 24.95, 0, 6.7, 50.1, 15.2, 0xbeb09a, 3)
    ph.add(...point(s * 13.5, 0), 6.7, 15.2, 50, yaw)
    for (const h of [2.5, 6, 16, 29, 43, 48, 49.61])
      box(s * 13.5, h, 0, 7.5, h === 2.5 ? 5 : 0.71, 16.1, trim, 3)
    for (const side of [-1, 1]) {
      box(s * 13.5, 50.59, side * 6.91, 7.26, 1.14, 0.87, stone, 7)
      ph.add(...point(s * 13.5, side * 6.91), 7.3, 0.85, 51.16, yaw, 50)
      box(s * 9.89, 8, side * 5.55, 2.02, 16, 2.5, trim, 7)
      box(s * 9.89, 15.97, side * 5.66, 2.72, 0.78, 2.81, base, 7)
      for (let i = 0; i < 8; i++) box(s * 9.81, 1 + 2 * i, side * 6.8, 1.7, 1.95, 0.37, stone, 3)
      banner(
        w.scene,
        ...[point(s * 13.5, side * 8.22)[0], 36.4, point(s * 13.5, side * 8.22)[1]],
        4.54,
        11.8,
        yaw + (side < 0 ? PI : 0),
        outer ? 1 : 0,
      )
      for (let j = 0; j < 3; j++)
        box(s * 13.5 + (j - 1) * 1.52, 45.35, side * 7.66, 0.71, 2.6, 0.27, 0x373233, 10)
    }
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 31; j++) {
      const a = ((j + 0.5) * PI) / 31
      box(
        cos(a) * 9.91,
        16 + sin(a) * 9.91,
        side * 5.85,
        1.1,
        j === 15 ? 3.4 : 2.07,
        2.3,
        j % 2 ? trim : stone,
        7,
        0,
        0,
        a - PI / 2,
      )
      box(cos(a) * 11.17, 16 + sin(a) * 11.17, side * 5.62, 1.18, 0.33, 1.4, base, 7, 0, 0, a - PI / 2)
    }
    box(0, 29.5, side * 5.9, 21, 0.8, 1.7, trim, 3)
    box(0, 44, side * 5.7, 21, 0.76, 1.3, base, 3)
    box(0, 49.48, side * 5.13, 22, 1, 1, trim, 3)
    box(0, 50.51, side * 4.7, 21, 1.15, 0.71, stone, 7)
    ph.add(...point(0, side * 4.7), 21, 0.72, 51.12, yaw, 50)
    banner(
      w.scene,
      point(0, side * 5.98)[0],
      37.8,
      point(0, side * 5.98)[1],
      6.2,
      11.4,
      yaw + (side < 0 ? PI : 0),
      2,
    )
  }
  for (const s of [-1, 1]) {
    part('tube', s * 6, 27.6, 6.44, 1.7, 1.03, 1.7, iron, 10, 0, PI / 2)
    part('tube', s * 7.75, 3.5, 7, 1.62, 2.34, 1.62, wood, 1, 0, 0, PI / 2)
    box(s * 7, 15.2, 6.8, 0.14, 24.6, 0.14, iron, 10)
    ph.add(...point(s * 7.8, 7), 2.4, 1.8, 4.5, yaw)
  }
  const door = outer ? new Batch(w.door, w.mat) : w.batch
  const d = door.frame(x, z, yaw)
  const collider = ph.add(x, z, 18, 1.26, 25, yaw, 0, 'gate')
  if (outer) w.gateCollider = collider
  for (let i = -18; i < 18; i++) {
    const a = i * 0.5 + 0.25,
      h = 16 + Math.sqrt(81 - a * a)
    d.box(a, h / 2, 0, 0.492, h, 1.23, pick([wood, 0x71432c, 0x593526]), 1)
  }
  for (const side of [-1, 1])
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const a = 0.15 + i * 1.69,
          h = 16 + Math.sqrt(81 - a * a)
        d.box(s * a, h / 2, side * 0.65, 0.2, h, 0.2, iron, 10)
      }
      for (let i = 0; i < 5; i++) {
        const y = 1 + i * 4
        d.box(s * 4.5, y, side * 0.79, 8.87, 0.35, 0.19, iron, 10)
        for (let j = 0; j < 6; j++)
          d.part('rock', s * (j * 1.68 + 0.16), y, side * 0.92, 0.19, 0.19, 0.19, 0xc9ae73, 10, 1)
        d.part('tube', s * 8.79, y, side * 0.91, 0.48, 1.32, 0.48, iron, 10)
        if (i < 4) d.beam(s * 0.32, y, side * 0.86, s * 8.6, y + 4, side * 0.86, 0.3, iron, 10, 0)
      }
    }
  if (outer) {
    gatehouse({ box, part, beam }, d)
    door.finish()
  }
}
function access(w) {
  const { box, beam, part } = w.batch.frame(),
    ph = w.physics
  for (let i = 0; i < 250; i++) {
    const x = st.start + (i + 0.5) * 0.344,
      y = (i + 1) * 0.2
    box(x, y / 2, st.z, 0.345, y, 4, 0xb6a38a, 7)
    ph.add(x, st.z, 0.344, 4, y, 0, -1, 'stair')
    if (i % 5 === 0) for (const s of [-1, 1]) box(x, y + 0.5, st.z + s * 1.94, 0.1, 1.15, 0.1, iron, 10, 1)
  }
  for (const s of [-1, 1]) {
    beam(st.start, 1, st.z + s * 1.94, st.end, 51, st.z + s * 1.94, 0.12, wood, 1, 0)
    for (let i = 0; i < 25; i++)
      ph.add(-141 + (i + 0.5) * 3.44, st.z + s * 1.94, 3.44, 0.11, 3 + i * 2, 0, i * 2 - 0.06, 'rail')
  }
  // Close just the outer edges. The opening at the rear leads onto the walk.
  box(-51.14, 50.62, -121.7, 0.27, 1.32, 7.11, stone, 7)
  box(-53, 50.62, -118.16, 4, 1.32, 0.27, stone, 7)
  ph.add(-51.14, -121.7, 0.27, 7.11, 51.29, 0, 49.98)
  ph.add(-53, -118.16, 4, 0.27, 51.29, 0, 49.98)
  for (const [x, width] of [
    [-58.5, 7],
    [-48.6, 5.2],
    [17.98, 7.97],
    [28, 4],
  ]) {
    box(x, 50.56, -125.36, width, 1.12, 0.65, stone, 7)
    ph.add(x, -125.36, width, 0.6, 51.12, 0, 49.97)
  }
  for (let i = 0; i < 13; i++) {
    const x = -137 + i * 6.72,
      h = (x + 141) * 0.581
    box(x, h * 0.5, -117.92, 1.14, h + 0.34, 0.65, 0xa89a86, 7)
    box(x, h, -117.92, 1.39, 0.38, 0.92, trim, 7)
    for (let j = 1; j <= h / 9; j++) {
      box(x, 9 * j - 5, -117.71, 1.48, 0.49, 0.86, base, 3)
      if (j === 1 && i % 3 === 0) banner(w.scene, x, 6.5, -117.04, 2.56, 5.34, 0, 1)
    }
  }
  box(-53, 24.9, -122.3, 4, 50.2, 8.6, stone, 3)
  ph.add(-53, -122.3, 4, 8.6, 50)
  box(lift.x, 49.8, -123.97, 4, 0.4, 2.1, iron, 10)
  ph.add(lift.x, -123.97, 4, 2.1, 50, 0, 49.6)
  for (const s of [-1, 1]) {
    box(24 + s * 2.2, 27.2, -121, 0.33, 55, 0.46, wood, 1)
    ph.add(24 + s * 2.2, -121, 0.33, 0.46, 53)
    part('tube', 24 + s * 1.86, 54.42, -120, 0.91, 0.36, 0.91, iron, 10, 0, 0, PI / 2)
    box(24 + s * 1.86, 27, -120, 0.088, 54, 0.088, iron, 10)
  }
  box(24, 54.48, -121, 5, 0.32, 2.5, wood, 1)
  const b = new Batch(w.lift, w.mat),
    f = b.frame(24, -120)
  f.box(0, -0.17, 0, 4, 0.42, 4, wood, 1)
  for (const s of [-1, 1]) {
    f.box(s * 1.93, 1, 0, 0.13, 0.13, 4, iron, 10)
    for (const k of [-1, 1]) f.box(s * 1.93, 0.52, k * 1.9, 0.135, 1.04, 0.135, iron, 10)
  }
  b.finish()
}
