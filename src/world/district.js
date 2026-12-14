import { outskirts } from './outskirts.js'
import * as T from 'three'
import {
  PI,
  TAU,
  cos,
  sin,
  rnd,
  pick,
  abs,
  min,
  max,
  floor,
  vec,
  mesh,
  canvas,
  texture,
} from '../core/math.js'
import { house } from './houses.js'
import { sign, fence, barrel, crate, plaza } from './props.js'
import { inside, fieldHeight } from './layout.js'
import { banner } from '../materials/heraldry.js'

function dial(w, x, y, z, yaw) {
  const c = canvas(512)
  c.translate(256, 256)
  c.fillStyle = '#263135'
  c.beginPath()
  c.arc(0, 0, 252, 0, TAU)
  c.fill()
  c.strokeStyle = '#f7cd7c'
  c.lineWidth = 13
  c.stroke()
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = 'bold 51px Georgia'
  c.fillStyle = '#ffde94'
  for (const label of ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']) {
    c.fillText(label, 0, -192)
    c.fillRect(-4, -150, 8, 19)
    c.rotate(PI / 6)
  }
  c.rotate(-PI / 3)
  c.fillRect(-9, -116, 18, 150)
  c.rotate(PI / 2)
  c.fillRect(-6, -155, 12, 190)
  const m = mesh(
    w.scene,
    new T.CircleGeometry(1.88, 48),
    new T.MeshStandardMaterial({ map: texture(c) }),
    x,
    y,
    z,
  )
  m.rotation.y = yaw
}
function chapel(w) {
  const f = w.batch.frame(26, -10, -PI / 2),
    { box, part, point } = f
  const trim = 0xead9b7,
    wall = 0xc4ae92,
    roof = 0x456369,
    glass = 0x294455,
    dark = 0x574032
  w.physics.add(26, -10, 14, 15, 12)
  w.physics.addRoof(
    26,
    -10,
    16.24,
    15.14,
    15.35 + 3.92 * Math.tan(0.749) + 0.21 / Math.cos(0.749),
    Math.tan(0.749),
    -PI / 2,
    11.26,
  )
  w.physics.add(19, -10, 7, 7, 33)
  w.footprint(26, -10, 14, 15)
  box(0, 6, 0, 15, 12, 14, wall, 7)
  part('gable', 0, 12, 0, 15, 7, 14, trim, 7)
  for (const s of [-1, 1]) {
    box(3.92 * s, 15.35, 0, 11.1, 0.42, 15.14, 0x97412b, 4, 0, 0, -s * 0.749)
    for (let i = 0; i < 5; i++) {
      box(s * 7.71, 5.97, i * 3.34 - 6.69, 0.91, 12.27, 0.76, trim, 7)
      if (i < 4) {
        const z = i * 3.34 - 5
        box(s * 7.56, 6, z, 0.21, 6.51, 1.85, glass, 9)
        part('tube', s * 7.56, 9.23, z, 1.85, 0.23, 1.85, glass, 9, 1, 0, PI / 2)
        box(s * 7.71, 6.56, z, 0.18, 7.22, 0.11, trim, 7, 1)
        for (const y of [4, 7.5, 9.23]) box(s * 7.71, y, z, 0.18, 0.11, 1.94, trim, 7, 1)
      }
    }
    box(s * 5.2, 6, 7.05, 2.47, 6.7, 0.21, glass, 9)
    banner(w.scene, ...[point(s * 5.2, 7.22)[0], 7, point(s * 5.2, 7.22)[1]], 2.42, 5.81, -PI / 2, 2)
  }
  box(0, 11.5, 7, 6.7, 23, 6.7, wall, 7)
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2,
      u = sin(a) * 3.38,
      v = cos(a) * 3.38
    const [x, z] = point(u, 7 + v)
    dial(w, x, 18.72, z, a - PI / 2)
    for (const s of [-1, 1]) {
      box(u + cos(a) * s * 1.18, 11.2, 7 + v - sin(a) * s * 1.18, 1.31, 5.6, 0.23, glass, 9, 0, 0, 0, a)
      box(u + cos(a) * s * 2.93, 13.56, 7 + v - sin(a) * s * 2.93, 0.83, 27.1, 0.83, trim, 7)
      part('cone', u + cos(a) * s * 2.93, 28.3, 7 + v - sin(a) * s * 2.93, 1.51, 3.6, 1.51, roof, 10)
    }
  }
  for (const y of [1, 7.6, 15.4, 21.4, 22.5, 27, 27.56]) box(0, y, 7, 7.88, 0.47, 7.88, trim, 7)
  w.bell = new T.Group()
  w.bell.position.set(19, 26, -10)
  w.scene.add(w.bell)
  const m = new T.MeshStandardMaterial({ color: 0xd8a150, metalness: 0.54, roughness: 0.32 })
  mesh(
    w.bell,
    new T.LatheGeometry(
      [
        [0.04, 0],
        [0.64, -0.24],
        [0.83, -1.56],
        [1.35, -1.93],
        [1.36, -2.13],
        [0.6, -1.87],
      ].map((p) => new T.Vector2(...p)),
      24,
    ),
    m,
  )
  mesh(w.bell, new T.SphereGeometry(0.23), m, 0, -2.24, 0)
  part('cone', 0, 34.5, 7, 9.39, 13.7, 9.39, roof, 10)
  part('tube', 0, 41.28, 7, 0.19, 3.8, 0.19, 0xffc75a, 10)
  part('sphere', 0, 42.1, 7, 0.62, 0.62, 0.62, 0xffc45b, 10)
  box(0, 2.36, 10.4, 3.29, 4.69, 0.26, dark, 1)
  part('tube', 0, 4.7, 10.4, 3.31, 0.26, 3.31, dark, 1, 1, PI / 2)
  for (let i = 0; i < 13; i++)
    box(
      cos((i * PI) / 12) * 1.92,
      4.62 + sin((i * PI) / 12) * 1.92,
      10.57,
      0.48,
      0.55,
      0.42,
      trim,
      7,
      1,
      0,
      (i * PI) / 12,
    )
  for (let i = 0; i < 3; i++)
    box(0, 0.09 + i * 0.155, 11.3 - i * 0.34, 4.9 - i * 0.24, 0.21, 0.49, trim, 7, 1)
  for (const s of [-1, 1]) box(1.88 * s, 2.3, 10.59, 0.42, 4.64, 0.4, trim, 7)
  sign(w, f, 0, 3.65, 10.7, 'Wall Chapel')
  w.bellAt = vec(14.32, 0, -10)
}

function tree(w, x, z, h = 7, far = false) {
  const hue = pick([0x819942, 0xa5ad53, 0x66873a, 0x739348, 0x8eab42, 0xb8b551])
  const altitude = fieldHeight(x, z)
  const trunk = w.physics.add(x, z, h * 0.056, h * 0.056, altitude + h * 0.47, 0, altitude - 1, 'tree')
  w.trees.push([x, z, h, hue, far, trunk])
  if (!far) w.footprint(x, z, h * 0.213, h * 0.215, 0, 0.51)
}
function garden(w, x, z, size) {
  const f = w.batch.frame(x, z)
  f.box(0, -0.019, 0, size, 0.067, size, 0x869049, 8)
  fence(f, -size / 2, size / 2, floor(size / 0.39))
  tree(w, x, z, rnd(5, 10))
  for (let i = 0; i < 6; i++) {
    w.shrubs.push([x + rnd(-0.36, 0.36) * size, z + rnd(-0.36, 0.36) * size, rnd(0.83, 1.36)])
  }
}
export function district(w) {
  chapel(w)
  plaza(w)
  const lots = []
  function reserve(x, z, w, d) {
    lots.push({ x, z, a: w / 2, b: d / 2 })
  }
  reserve(0, 0, 37, 43)
  reserve(26, -10, 16, 16)
  const available = (x, z, a, b, margin = 1.06) =>
    inside(abs(x) + a, z + b, 9.1) &&
    z - b >= -114 &&
    !lots.some((v) => abs(v.x - x) < v.a + a + margin && abs(v.z - z) < v.b + b + margin)
  function build(x, z, W, D, n, yaw, type = '') {
    const a = abs(cos(yaw)) * W + abs(sin(yaw)) * D,
      b = abs(cos(yaw)) * D + abs(sin(yaw)) * W
    reserve(x, z, a, b)
    house(w, x, z, W, D, n, yaw, type)
  }
  build(-13, 36, 9.56, 9.99, 2, PI / 2, 'Eren’s House')
  build(-47, -34, 9.85, 9.6, 2, PI / 2, 'Armin’s House')
  build(14, -36, 10.75, 11.25, 3, -PI / 2, 'The Copper Stag')
  build(15, 126, 13.5, 11, 3, -PI / 2, 'Garrison')
  build(-15, 126, 11.9, 11.59, 2, PI / 2, 'Watch Post')
  build(-79, -99, 12.43, 9.46, 1, 0, 'Smithy')
  build(76, -99, 14.51, 9.91, 1, 0, 'Stables')
  for (const s of [-1, 1]) {
    build(s * 124, -101, 18, 12, 2, 0, 'Warehouse')
    reserve(s * 124, -91, 20, 6)
    const f = w.batch.frame(s * 124, -92)
    for (let i = -6; i <= 6; i++) {
      crate(f, i, 0, 0, 1)
      if (i % 2) barrel(f, i, 0, 0.84, 1)
    }
    for (const z of [-74, 52, 98]) reserve(s * (z === 98 ? 40 : 65), z, 4, 4)
  }
  for (const z of [-90, -30, 0, 30, 70]) reserve(0, z, 335, 5.6)
  reserve(-32, -23, 17, 206)
  reserve(0, 10, 13.8, 289)
  for (const [x, z] of [
    [-22, 36],
    [-22, 16],
    [-22, -14],
    [23, 14],
    [13, 48],
    [-47, -19],
    [40, -34],
    [14, -52],
    [-13, 111],
    [13, 109],
  ]) {
    if (available(x, z, 2.5, 2.5, 0.2)) {
      garden(w, x, z, 5)
      reserve(x, z, 5, 5)
    }
  }
  const streets = [
    [-114, -94],
    [-86, -34],
    [-26, -4],
    [4, 26],
    [34, 66],
    [74, 113],
    [117, 142],
  ]
  for (const [lo, hi] of streets) {
    const n = Math.max(1, Math.round((hi - lo) / 12.8))
    for (let i = 0; i < n; i++) {
      const row = lo + ((hi - lo) * (i + 0.5)) / n
      for (const sign of [-1, 1]) {
        let edge = 8.18
        while (edge < 161) {
          if (sign < 0 && edge > 18 && edge < 41 && row < 82) edge = 41
          const span = rnd(8.28, 11.91),
            d = min(rnd(8.42, 11.15), (hi - lo) / n - 1.65)
          const x = sign * (edge + span / 2),
            z = row + rnd(-0.38, 0.38)
          const yaw = edge < 10 || rnd() < 0.36 ? (-sign * PI) / 2 : pick([0, PI])
          const ang = yaw + rnd(-0.066, 0.066)
          const lengthwise = abs(sin(yaw)) > 0.5
          if (available(x, z, span / 2 + 0.24, d / 2 + 0.24, 0.62)) {
            build(x, z, lengthwise ? d : span, lengthwise ? span : d, pick([1, 2, 2, 2, 2, 3, 3]), ang)
          }
          edge += span + rnd(1.83, 3.36) + (rnd() < 0.18 ? 3.25 : 0)
        }
      }
    }
  }
  // Infill odd plots and arc edges with compact cottages, orchards and gardens.
  for (let i = 0; i < 4700; i++) {
    const x = rnd(-162, 162),
      z = rnd(-109, 137)
    if (available(x, z, 4.25, 4.25, 1.23) && i < 3200)
      build(
        x,
        z,
        rnd(7, 8),
        rnd(7.1, 8.32),
        pick([1, 2]),
        pick([0, PI / 2, PI, -PI / 2]) + rnd(-0.085, 0.085),
      )
    else if (available(x, z, 2.06, 2.06, 0.6)) {
      garden(w, x, z, 4.11)
      reserve(x, z, 4.38, 4.38)
    }
  }
  outskirts(w, tree)
}
