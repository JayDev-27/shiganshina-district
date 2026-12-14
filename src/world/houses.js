import { fire } from './fire.js'
import * as T from 'three'
import { PI, rnd, pick, hypot, max, floor, tint, vec } from '../core/math.js'
import { sign, barrel, crate, pot, bench } from './props.js'
import { banner } from '../materials/heraldry.js'
import { Batch } from '../core/batch.js'

const brown = 0x462b20,
  stone = 0xa39079,
  iron = 0x383339,
  glass = 0x3e5356
const plaster = [0xefd6ac, 0xffecc5, 0xe0ae79, 0xf8e6cc, 0xffe9bc, 0xe6cca7, 0xe2ddbd, 0xe9b992]
const tiles = [0xbd4a26, 0xc75834, 0xc5643b, 0x98422c, 0xb54525, 0xd36939, 0xbb5635, 0x91442f]
function windowFrame(f, x, y, z, shutter, detail = true, flower = false) {
  const { box, part } = f
  // A projecting drip cap, inset frame, tapering sill and shutter hardware.
  box(x, y + 0.806, z + 0.04, 1.347, 0.085, 0.209, tint(brown, 1.73), 1, 2)
  box(x, y + 0.862, z + 0.05, 1.446, 0.042, 0.253, 0x9e6d4a, 1, 3, 0.09)
  box(x, y, z, 1.21, 1.57, 0.119, brown, 1, 1)
  box(x, y, z + 0.068, 1, 1.34, 0.063, glass, 9, 1)
  box(x, y, z + 0.121, 0.059, 1.4, 0.055, 0xb6946c, 1, 2)
  for (const a of [-1, 1]) {
    box(x, y + a * 0.235, z + 0.11, 1.04, 0.044, 0.046, 0xc1a77e, 1, 2)
    box(x + a * 0.521, y, z + 0.092, 0.037, 1.41, 0.047, 0x91633f, 1, 3)
    box(x + a * 0.431, y - 0.913, z + 0.084, 0.111, 0.131, 0.178, brown, 1, 3)
    if (detail) {
      for (const t of [-1, 1]) {
        box(x + a * 0.86 + t * 0.076, y, z + 0.085, 0.014, 1.41, 0.013, tint(shutter, 0.31), 1, 3)
        part('rod', x + a * 0.625, y + t * 0.47, z + 0.121, 0.052, 0.156, 0.053, iron, 10, 3)
        box(x + a * 0.947, y + t * 0.47, z + 0.129, 0.033, 0.034, 0.028, 0xd1964a, 10, 3)
      }
      f.beam(
        x + a * 0.68,
        y + 0.42,
        z + 0.101,
        x + a * 1.037,
        y - 0.42,
        z + 0.101,
        0.059,
        tint(shutter, 0.62),
        1,
        3,
        'box',
        0.032,
      )
      box(x + a * 0.86, y, z + 0.03, 0.444, 1.43, 0.104, shutter, 1, 1)
      for (const s of [-1, 1]) box(x + a * 0.86, y + s * 0.47, z + 0.098, 0.47, 0.088, 0.04, brown, 1, 3)
    }
  }
  box(x, y - 0.813, z + 0.038, 1.44, 0.13, 0.38, 0x87644a, 1, 1)
  if (flower) {
    box(x, y - 0.714, z + 0.34, 1.38, 0.284, 0.34, 0x8f4230, 1, 2)
    box(x, y - 0.57, z + 0.349, 1.42, 0.049, 0.366, 0xbb6842, 1, 3)
    box(x, y - 0.535, z + 0.346, 1.34, 0.036, 0.302, 0x392c1e, 6, 3)
    for (const t of [-1, 1]) box(x + t * 0.48, y - 0.712, z + 0.522, 0.053, 0.298, 0.035, iron, 10, 3)
    for (let i = -4; i <= 4; i++) {
      f.flower(
        x + i * 0.145,
        y - 0.58,
        z + 0.342,
        rnd(0.18, 0.33),
        pick([0xffe9af, 0xef4036, 0xef9133, 0xd13e64]),
        i % 2 ? 1 : 0,
      )
    }
  }
}
function roof(ph, f, y, w, d, h, tile, facade, beam, dormer) {
  const run = w / 2 + 0.46,
    angle = Math.atan2(h, w / 2),
    rise = run * Math.tan(angle)
  const { part, box } = f
  // The slab's thickness is normal to its slope, not vertical.
  const thickness = 0.185,
    pitch = h / (w / 2)
  const peak = y + h + thickness / 2 / Math.cos(angle)
  ph.addRoof(f.x, f.z, run * 2 + 0.15, d + 1.02, peak, pitch, f.yaw, y + h - rise - 0.24)
  // A short bevel meets the ridge tiles without a step that catches boots.
  ph.addRoof(f.x, f.z, 0.64, d + 1.06, y + h + 0.365, 2.24, f.yaw, y + h - 0.27, 0.082)
  part('gable', 0, y, 0, w, h, d, facade, 2)
  box(0, y + h + 0.125, 0, 0.29, 0.25, d + 1.06, tint(tile, 0.76), 4, 1)
  const sections = Math.ceil((d + 1) / 0.461)
  for (let j = 0; j < sections; j++) {
    part(
      'tube',
      0,
      y + h + 0.213,
      (d + 1) * ((j + 0.5) / sections - 0.5),
      0.304,
      0.454,
      0.304,
      tint(tile, j % 2 ? 1.07 : 0.91),
      4,
      2,
      PI / 2,
    )
  }
  for (const a of [-1, 1]) {
    const eave = y + h - rise
    part('rod', a * (run + 0.042), eave - 0.106, 0, 0.176, d + 0.94, 0.176, 0x524442, 10, 2, PI / 2)
    for (let j = 0; j <= d + 0.13; j += 0.77) {
      box(a * (run - 0.19), eave - 0.17, j - d * 0.5 - 0.13, 0.61, 0.122, 0.095, beam, 1, 2, 0, -a * angle)
    }
    for (const side of [-1, 1]) {
      const dz = side * (d * 0.5 + 0.492)
      f.beam(a * run, eave - 0.067, dz, 0, y + h - 0.045, dz, 0.163, tint(beam, 1.47), 1, 2, 'box', 0.091)
      f.beam(a * run, eave + 0.038, dz, 0, y + h + 0.059, dz, 0.054, tint(tile, 0.86), 4, 2)
    }
    const pipeX = a * (w * 0.5 + 0.103),
      pipeZ = d * 0.5 - 0.28
    part('rod', pipeX, eave * 0.5, pipeZ, 0.107, eave, 0.107, 0x5e4f44, 10, 2)
    f.beam(pipeX, eave - 0.24, pipeZ, a * run, eave - 0.11, pipeZ, 0.128, 0x55473f, 10, 2, 'rod')
    f.beam(pipeX, 0.29, pipeZ, pipeX + 0.29 * a, 0.137, pipeZ, 0.119, 0x615448, 10, 2, 'rod')
    for (let h = 0.47; h < eave; h += 1.56) part('tube', pipeX, h, pipeZ, 0.142, 0.079, 0.142, iron, 10, 3)
    const u = (run * a) / 2,
      v = y + h - rise / 2,
      len = hypot(run, rise)
    box(u, v, 0, len + 0.05, thickness, d + 0.91, tile, 4, 0, 0, -a * angle)
    box(u, v - 0.117, 0, len + 0.04, 0.141, d + 0.98, beam, 1, 1, 0, -a * angle)
    box(a * (run - 0.14), y + h - rise - 0.05, 0, 0.214, 0.22, d + 1.03, beam, 1, 1)
    box(0, y + h * 0.43, a * d * 0.5, 0.17, h * 0.88, 0.17, beam, 1, 1)
    box(0, y + h * 0.4, a * d * 0.5, w * 0.6, 0.15, 0.17, beam, 1, 1)
    for (const s of [-1, 1]) {
      const xx = w * 0.211 * s
      f.beam(xx, y, a * d * 0.5, 0, y + h * 0.41, a * d * 0.5, 0.112, beam, 1, 2)
    }
    if (h > 2.54) {
      box(0, y + h * 0.611, a * (d * 0.5 + 0.085), 0.64, 0.67, 0.093, beam, 1, 2)
      box(0, y + h * 0.611, a * (d * 0.5 + 0.143), 0.49, 0.54, 0.042, 0x292022, 1, 2)
      for (let k = -2; k <= 2; k++)
        box(0, y + h * 0.611 + k * 0.098, a * (d * 0.5 + 0.178), 0.5, 0.049, 0.071, 0x916747, 1, 3, -a * 0.34)
    }
    if (dormer) {
      const front = u * 1.14 + a * (run * 0.29 + 0.112)
      const slope = Math.tan(0.54)
      ph.addRoof(
        ...f.point(u * 1.11, 0),
        2.36,
        run * 0.73,
        v + 1.53 + 0.56 * slope + 0.07 / Math.cos(0.54),
        slope,
        f.yaw + PI / 2,
        v - 0.31,
      )
      box(front, v + 0.449, 0, 0.061, 0.935, 0.056, 0xdaa973, 1, 2)
      box(front, v + 0.449, 0, 0.061, 0.063, 0.78, 0xdaa973, 1, 2)
      box(front, v - 0.14, 0, 0.297, 0.094, 1.14, beam, 1, 2)
      part('box', u * 1.14, v + 0.48, 0, run * 0.58, 1.58, 1.85, facade, 2, 1)
      box(u * 1.14 + a * run * 0.29, v + 0.449, 0, 0.083, 1.13, 0.92, beam, 1, 1)
      box(u * 1.14 + a * (run * 0.29 + 0.05), v + 0.449, 0, 0.071, 0.91, 0.73, glass, 9, 2)
      for (const s of [-1, 1]) box(u * 1.11, v + 1.53, s * 0.56, run * 0.73, 0.14, 1.36, tile, 4, 1, s * 0.54)
    }
  }
}
function movableDoor(w, f, width, height, z, x = 0, hatch = false) {
  const [a, b] = f.point(x - width / 2, z)
  const hinge = new T.Group()
  hinge.position.set(a, hatch ? 0.218 : 0.16, b)
  hinge.rotation.y = f.yaw
  w.scene.add(hinge)
  const m = new Batch(hinge, w.mat),
    p = m.frame()
  for (let i = 0; i < 8; i++)
    p.box(
      (width * (i + 0.5)) / 8,
      height / 2,
      0,
      width / 8 - 0.006,
      height,
      0.116,
      i % 2 ? 0x915028 : 0x734629,
      1,
    )
  for (const h of [0.21, height * 0.79]) p.box(width / 2, h, 0.079, width - 0.08, 0.106, 0.06, iron, 10)
  p.part('sphere', width - 0.155, height * 0.47, 0.117, 0.146, 0.146, 0.124, 0xd39847, 10)
  p.beam(0.11, 0.27, 0.07, width - 0.12, height * 0.77, 0.07, 0.097, 0x674129, 1, 0)
  m.finish()
  const [cx, cz] = f.point(x, z)
  const col = w.physics.add(cx, cz, width, 0.14, height + 0.15, f.yaw)
  w.doors.push({ x: cx, z: cz, hinge, col, yaw: f.yaw, open: false, amount: 0, hatch })
}
function interior(w, f, W, D, h, eren) {
  const { box, point, yaw, part } = f,
    a = W / 2,
    b = D / 2,
    ph = w.physics
  const block = (x, z, width, depth, top, start = -1) => ph.add(...point(x, z), width, depth, top, yaw, start)
  block(0, 0, W, D, 0.17)
  block(0, b + 0.32, 2.17, 0.84, 0.19)
  box(0, 0.075, 0, W, 0.18, D, 0xb48553, 1)
  box(0, h - 0.12, 0, W, 0.2, D, 0x764929, 1)
  box(0, h / 2, -b + 0.13, W, h, 0.26, 0xffe3ac, 2)
  block(0, -b + 0.13, W, 0.26, h)
  for (const s of [-1, 1]) {
    box(s * (a - 0.13), h / 2, 0, 0.26, h, D, 0xefd7b5, 2)
    block(s * (a - 0.13), 0, 0.26, D, h)
    box((s * (a + 0.83)) / 2, h / 2, b - 0.13, a - 0.83, h, 0.26, 0xf4d8ac, 2)
    block((s * (a + 0.83)) / 2, b - 0.13, a - 0.83, 0.26, h)
    if (s === 1)
      for (let i = 0; i < 6; i++) box(0, h - 0.255, ((i - 2.5) * (D - 0.5)) / 6, W, 0.2, 0.17, brown, 1, 1)
  }
  box(0, h - 0.33, b - 0.13, 1.66, 0.67, 0.26, 0xf4d8ac, 2)
  block(0, 0, W, D, h * 2, h - 0.23)
  movableDoor(w, f, 1.61, 2.45, b + 0.015)
  // Kitchen, books, hearth and writing table.
  box(1.85, 1.04, 0, 2.47, 0.15, 1.41, 0x935e3b, 1)
  block(1.85, 0, 2.48, 1.42, 1.13)
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) box(1.85 + s * 1.06, 0.57, t * 0.56, 0.12, 0.91, 0.12, brown, 1)
    bench(f, 1.85, s * 1.36)
    part('taper', 1.85 + s * 0.63, 1.206, 0, 0.44, 0.19, 0.44, 0xe4ccc1, 0, 1, PI)
    part('tube', 1.85 + s * 0.63, 1.306, 0, 0.32, 0.017, 0.32, 0x894529, 0, 1)
  }
  box(1.65, 0.178, 0, 3.98, 0.028, 4.27, 0x99392a, 13, 1)
  for (let j = 0; j < 6; j++) box(1.65, 0.196, -1.95 + j * 0.078, 3.92, 0.015, 0.038, 0xebaa4e, 0, 1)
  part('tube', 1.7, 1.29, 0.42, 0.116, 0.36, 0.116, 0xf8d89e)
  part('sphere', 1.7, 1.52, 0.42, 0.078, 0.175, 0.078, 0xff9d16, 12)
  box(1.85, h / 2, -b + 0.61, 3.5, h, 0.45, brown, 1)
  block(1.85, -b + 0.74, 3.49, 0.82, h)
  for (let i = 0; i < 5; i++) {
    box(1.85, 0.46 + i * 0.516, -b + 0.8, 3.6, 0.085, 0.63, 0xa77049, 1)
    for (let j = 0; j < 21; j++)
      box(
        0.31 + j * 0.151,
        0.67 + i * 0.516,
        -b + 1,
        0.13,
        rnd(0.33, 0.43),
        0.27,
        pick([0x854033, 0x435746, 0xd8ab6b, 0x4b3640, 0xac7c42]),
        1,
        2,
      )
  }
  box(-a + 0.69, h / 2, -0.33, 1.1, h, 2.31, stone, 7)
  block(-a + 0.71, -0.33, 1.15, 2.39, h)
  box(-a + 1.251, 0.84, -0.33, 0.054, 1.17, 1.66, 0x251e1c)
  box(-a + 1.42, 0.26, -0.33, 0.81, 0.36, 2.3, stone, 7, 1)
  box(-a + 1.37, 1.59, -0.33, 0.44, 0.17, 2.56, brown, 1)
  for (let i = -3; i <= 3; i++)
    part(
      'rod',
      -a + 1.56,
      0.49,
      -0.33 + i * 0.184,
      0.155,
      rnd(0.36, 0.83),
      0.15,
      0x442519,
      1,
      1,
      0.34,
      PI / 2,
    )
  const [fireX, fireZ] = point(-a + 1.6, -0.33)
  fire(w.scene, fireX, 0.44, fireZ, 1.58, 1.17, f.yaw + PI / 2)
  barrel(f, -a + 0.93, 2, 0.15, 1)
  crate(f, -a + 1.82, 2, 0.15, 1)
  if (eren) {
    const x = -2.04,
      z = -b + 1.62
    for (const s of [-1, 1]) {
      box(x + s * 0.872, 1.61, z - 0.66, 0.24, 2.91, 1.51, stone, 7)
      block(x + s * 0.87, z - 0.66, 0.24, 1.5, 3)
    }
    box(x, 2.66, z, 1.82, 0.67, 0.26, brown, 1)
    movableDoor(w, f, 1.48, 2.14, z, x, true)
    // A descending flight seen through the threshold, above a recessed dark landing.
    box(x, 1.15, z - 1.28, 1.48, 2.32, 0.17, 0x211810, 1, 1)
    for (let i = 0; i < 6; i++)
      box(x, 0.41 - 0.043 * i, z - 0.2 * i - 0.12, 1.48, 0.09, 0.205, 0x67594c, 7, 1)
    sign(w, f, x, 2.66, z + 0.15, 'Cellar', 1.51)
  }
  for (let i = 0; i < 16; i++) box(0, 0.169, ((i - 7.5) * D) / 16, W, 0.009, 0.014, 0x38231c, 1, 1)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) box(s * (a - 0.27), 1.64, (i - 1.5) * 2.36, 0.28, 3.22, 0.24, brown, 1, 1)
    box(s * (a - 0.22), 0.35, 0, 0.26, 0.27, D, 0x663620, 1, 1)
  }
  for (const offset of [-2.14, 1.77]) {
    box(a - 0.31, 1.88, offset, 0.13, 1.73, 1.42, brown, 1, 1)
    box(a - 0.391, 1.88, offset, 0.08, 1.51, 1.21, 0x9fb8bf, 12, 1)
    for (const j of [-1, 0, 1]) box(a - 0.46, 1.88 + j * 0.36, offset, 0.07, 0.06, 1.26, brown, 1, 1)
    box(a - 0.46, 1.88, offset, 0.07, 1.53, 0.07, brown, 1, 1)
    box(a - 0.41, 1.01, offset, 0.45, 0.12, 1.69, 0x935e3b, 1, 1)
  }
  const [x, z] = point(0, 0)
  const bulb = new T.PointLight(0xffb55f, 11, 7)
  bulb.name = 'Hearth'
  bulb.position.set(x, 2.12, z)
  w.scene.add(bulb)
}
export function house(w, x, z, W, D, floors, yaw, type = '') {
  const f = w.batch.frame(x, z, yaw),
    { part, box, beam, point } = f
  const h = type ? 3.34 : rnd(3.03, 3.46),
    H = floors * h,
    rise = W * rnd(0.389, 0.569)
  const a = W * 0.5,
    b = D * 0.5,
    oak = pick([brown, 0x5f402e, 0x66402d, 0x674431, 0x784732])
  const face = type === 'Eren’s House' ? 0xf8dbac : pick(plaster),
    tile = pick(tiles)
  const shutter =
    type === 'Armin’s House' ? 0x38586a : pick([0x536452, 0x673522, 0x875137, 0x973e29, 0x49615c, 0x8c6444])
  const walk = type.includes('House'),
    utility = ['Smithy', 'Stables', 'Warehouse'].includes(type)
  const house = { x, z, W, D, yaw, H, rise, type }
  const start = [w.physics.list.length, w.scene.children.length, w.smoke.length, w.doors.length]
  const spans = (w.batch.building = new Map())
  w.houses.push(house)
  w.footprint(x, z, W, D, yaw)
  if (walk) {
    interior(w, f, W, D, h, type.startsWith('Eren'))
    box(0, h + (H - h) / 2, 0, W, H - h, D, face, 2)
  } else {
    box(0, H / 2, 0, W, H, D, face, 2)
    box(0, 0.331, 0, W + 0.15, 0.81, D + 0.15, stone, 7)
    w.physics.add(x, z, W + 0.13, D + 0.13, H, yaw, -1, 'house')
  }
  roof(w.physics, f, H, W, D, rise, tile, face, oak, rnd() < 0.37)
  const cx = a * 0.52 * pick([-1, 1]),
    cz = rnd(-b * 0.64, b * 0.64)
  const cy = H + rise * 0.94
  w.physics.add(...point(cx, cz), 1.03, 1.07, cy + 0.632, yaw, cy - 2.93, 'chimney')
  box(cx, cy - 1.32, cz, 0.81, 3.22, 0.86, 0x9b664c, 7)
  box(cx, cy + 0.34, cz, 1.03, 0.22, 1.07, stone, 7, 1)
  box(cx, cy + 0.459, cz, 0.663, 0.036, 0.689, 0x271f1d, 7, 2)
  for (const a of [-1, 1]) {
    box(cx + a * 0.404, cy + 0.528, cz, 0.137, 0.208, 0.957, 0x905039, 7, 2)
    box(cx, cy + 0.528, cz + a * 0.411, 0.679, 0.208, 0.137, 0xad664a, 7, 2)
    if (a === 1) box(cx, cy + 0.063, cz, 0.913, 0.092, 0.932, 0x7e4834, 7, 2)
  }
  if (rnd() < 0.31) w.smoke.push(vec(...[point(cx, cz)[0], cy + 0.55, point(cx, cz)[1]]))
  for (let i = 0; i <= floors; i++) {
    const y = i ? h * i - 0.11 : 0.67
    if (!i && walk) continue
    box(0, y, 0, W + 0.16, 0.196, D + 0.16, oak, 1, i === floors ? 0 : 1)
  }
  const count = W >= 11.5 ? 5 : 3,
    spacing = W / count
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) box(s * (a - 0.05), H / 2, t * (b - 0.05), 0.248, H, 0.25, oak, 1, 1)
    for (let i = 1; i < floors; i++) {
      for (let j = 0; j <= count; j++) {
        const k = -a + j * spacing
        box(k, h * i - 0.217, s * (b + 0.081), 0.218, 0.167, 0.201, oak, 1, 2)
        box(k, h * i - 0.107, s * (b + 0.202), 0.106, 0.104, 0.05, 0xa77750, 1, 3)
      }
    }
    // Rear and side façades have their own outward-facing frames.
    const front = s === 1 ? f : w.batch.frame(x, z, yaw + PI)
    for (let i = 1; i < count; i++) front.box(-a + i * spacing, H / 2, b, 0.151, H, 0.158, oak, 1, 1)
    for (let i = 0; i < floors; i++) {
      for (let j = 0; j < count; j++) {
        if (!i && j === (count - 1) / 2 && s === 1) continue
        const xx = (j - (count - 1) / 2) * spacing
        if (i && rnd() < 0.2 && j !== 1) {
          front.beam(
            xx - spacing * 0.47,
            i * h + 0.14,
            b,
            xx + spacing * 0.47,
            i * h + h - 0.24,
            b,
            0.159,
            oak,
            1,
            1,
            'box',
            0.16,
          )
          front.beam(
            xx + spacing * 0.47,
            i * h + 0.14,
            b,
            xx - spacing * 0.47,
            i * h + h - 0.24,
            b,
            0.159,
            oak,
            1,
            1,
          )
        } else
          windowFrame(
            front,
            xx,
            h * i + 1.71,
            b + 0.013,
            shutter,
            spacing > 2.23 && rnd() < 0.84,
            s === 1 && rnd() < 0.32,
          )
      }
    }
    const side = w.batch.frame(x, z, yaw + (s * PI) / 2)
    const bays = max(2, floor(D / 3))
    for (let i = 0; i < bays; i++) {
      const zz = -b + (D / bays) * (i + 0.5)
      if (i) side.box(zz - (D / bays) * 0.5, H / 2, a, 0.158, H, 0.174, oak, 1, 1)
      for (let l = 0; l < floors; l++) windowFrame(side, zz, 1.71 + h * l, a + 0.03, shutter, rnd() < 0.54)
    }
    if (!walk) box(s * 0.827, 1.26, b + 0.081, 0.161, 2.56, 0.22, brown, 1, 1)
    if (!walk) for (const y of [0.61, 1.88]) box(0.01, y, b + 0.217, 1.51, 0.095, 0.047, iron, 10, 2)
  }
  if (!walk) {
    box(0, 1.25, b + 0.085, 1.55, 2.44, 0.197, pick([oak, shutter]), 1, 1)
    for (let j = 0; j < 7; j++) box((j - 3) * 0.206, 1.25, b + 0.187, 0.013, 2.42, 0.016, brown, 1, 3)
    part('sphere', 0.54, 1.22, b + 0.254, 0.148, 0.148, 0.148, 0xe2b465, 10, 2)
  }
  for (const s of [-1, 1]) {
    box(s * 0.836, 2.401, b + 0.109, 0.263, 0.134, 0.274, 0x885c3c, 1, 2)
    box(s * 0.839, 0.404, b + 0.11, 0.241, 0.48, 0.272, stone, 7, 2)
    box(s * 0.841, 0.67, b + 0.114, 0.259, 0.064, 0.299, 0xbfa586, 7, 2)
    if (!walk)
      for (const h of [0.609, 1.88])
        for (const dx of [0.13, 0.66])
          part('rod', dx * s, h, b + 0.246, 0.053, 0.041, 0.053, 0xc3975a, 10, 3, PI / 2)
  }
  box(0, 2.57, b + 0.076, 1.99, 0.17, 0.36, brown, 1, 1)
  box(0, 0.082, b + 0.32, 2.17, 0.21, 0.84, stone, 7, 1)
  if (floors > 1 && (rnd() < 0.29 || walk)) {
    box(0, h, b + 0.59, 3.58, 0.18, 1.29, oak, 1, 1)
    box(0, h + 1, b + 1.19, 3.5, 0.12, 0.13, oak, 1, 1)
    box(0, h + 0.223, b + 1.19, 3.51, 0.087, 0.126, oak, 1, 2)
    box(0, h + 1.084, b + 1.19, 3.63, 0.065, 0.171, 0x915936, 1, 2)
    for (const s of [-1, 1]) {
      box(s * 1.689, h + 1, b + 0.619, 0.113, 0.131, 1.151, oak, 1, 2)
      for (let j = 0; j < 4; j++) box(s * 1.689, h + 0.52, b + j * 0.293, 0.097, 0.964, 0.096, oak, 1, 2)
      part('sphere', s * 1.689, h + 1.157, b + 1.19, 0.162, 0.169, 0.162, 0xac7745, 1, 3)
    }
    for (let j = -5; j <= 5; j++) box(j * 0.324, h + 0.54, b + 1.19, 0.109, 0.93, 0.12, oak, 1, 2)
    for (const s of [-1, 1]) beam(s * 1.48, h - 0.96, b, s * 1.48, h, b + 1.16, 0.17, brown, 1, 1)
  } else box(0, 2.83, b + 0.42, 2.59, 0.14, 1.17, tile, 4, 1, 0.246)
  if (type) sign(w, f, 0, walk ? 2.9 : 2.72, b + (walk ? 1.27 : 1.06), type, walk ? 2.41 : 3.1)
  if (type === 'Garrison' || type === 'Watch Post')
    for (const s of [-1, 1]) {
      const [xx, zz] = point(s * 2.6, b + 0.24)
      banner(w.scene, xx, H - 1.61, zz, 1.87, 3.58, yaw, 1)
    }
  if (type === 'The Copper Stag') {
    box(3.86, 4.61, b + 1.13, 0.15, 0.18, 2.7, brown, 1)
    const p = point(3.86, b + 1.51)
    sign(w, w.batch.frame(...p, yaw + PI / 2), 0, 4, 0, 'The Copper Stag', 2.62)
    for (const s of [-1, 1]) box(3.86, 4.49, b + 1.52 + s * 0.85, 0.049, 0.49, 0.055, iron, 10)
  }
  const v = pick([-1, 1])
  if (rnd() < 0.56 || walk) pot(f, 1.57 * v, b + 0.5)
  if (rnd() < 0.5) barrel(f, -v * (a - 0.67), b + 0.52)
  else bench(f, -v * (a - 1.38), b + 0.39)
  if (rnd() < 0.5) crate(f, (a - 0.66) * v, b + 0.54)
  if (utility) {
    for (let i = -2; i <= 2; i++) {
      if (type === 'Stables') box(i * 1.51, 0.65, b + 1.36, 1.4, 1.33, 1.52, 0xe0b03d, 8, 1)
      else crate(f, i, b + 1.36, 0, 1)
    }
    box(0, 3.25, b + 1.51, 9, 0.21, 3.47, tile, 4, 1, 0.17)
    for (const d of [-1, 1]) box(d * 4.15, 1.5, b + 2.91, 0.21, 3, 0.2, brown, 1, 1)
    if (type === 'Smithy') {
      box(-2, 0.91, b + 2.4, 2, 1.88, 1.03, stone, 7, 1)
      box(-2, 1.21, b + 2.94, 1.26, 0.68, 0.11, 0xff681b, 12, 1)
      part('taper', -2, 2.7, b + 2.4, 1.2, 1.83, 1.2, iron, 10, 1)
      box(2, 0.66, b + 3, 0.7, 1.29, 0.65, iron, 10, 1)
      box(2, 1.27, b + 3, 1.32, 0.24, 0.76, iron, 10, 1)
    }
  }
  if (rnd() < 0.38) {
    for (const s of [-1, 1]) box(2.96 * s, 1.84, -b - 0.76, 0.107, 3.74, 0.113, oak, 1, 2)
    box(0, 3.56, -b - 0.76, 6, 0.034, 0.028, iron, 1, 2)
    for (let i = 0; i < 6; i++)
      box(
        i * 0.88 - 2.21,
        2.97,
        -b - 0.76,
        0.77,
        1.2,
        0.06,
        pick([0xfff1ca, 0xc29c72, 0x708591, 0xdfb090]),
        13,
        2,
        0.06,
      )
  }

  w.batch.building = null
  const colliders = w.physics.list.slice(start[0])
  for (const b of colliders) Object.defineProperty(b, 'building', { value: house })
  Object.defineProperty(house, 'structure', {
    value: {
      spans,
      colliders,
      oak,
      face,
      tile,
      nodes: w.scene.children.slice(start[1]),
      smoke: w.smoke.slice(start[2]),
      doors: w.doors.slice(start[3]),
    },
  })
}
