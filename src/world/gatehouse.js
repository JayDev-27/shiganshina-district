import { sin, cos, PI, seeded } from '../core/math.js'
import { south } from './layout.js'
import { S } from '../materials/surfaces.js'

const dark = 0x29282a,
  iron = 0x554942,
  bronze = 0xb38448,
  lime = 0xdac9a8,
  oak = 0x67412b
// Local +Z faces the city. All door ornaments share the removable door batch.
export function gatehouse(f, door) {
  const { part, box, beam } = f
  for (const face of [-1, 1]) {
    const z = face * 7.04
    // Raised voussoirs, alternating tooling and a recessed bronze star.
    for (let i = 0; i < 31; i++) {
      const a = ((i + 0.5) * PI) / 31,
        x = cos(a),
        y = sin(a)
      const size = i === 15 ? 1.9 : i % 2 ? 0.83 : 1.19
      box(
        9.94 * x,
        16 + 9.94 * y,
        z,
        0.56,
        size,
        0.15,
        i % 2 ? 0x9c8d7c : lime,
        S.foundation,
        1,
        0,
        a - PI / 2,
      )
      if (i % 2 === 0)
        part('rock', 9.94 * x, 16 + 9.94 * y, z + 0.095 * face, 0.27, 0.27, 0.14, bronze, S.metal, 1)
    }
    // Timber inspection gallery with bolted corbels on the two piers.
    for (const side of [-1, 1]) {
      const x = side * 13.5,
        deck = face * 8.7
      box(x, 16.6, deck, 6.83, 0.39, 2.42, oak, S.oak)
      for (let i = -3; i <= 3; i++) {
        const at = x + i * 1.02
        box(at, 17.48, 9.69 * face, 0.139, 1.73, 0.14, iron, S.metal, 1)
        if (i % 2) {
          box(at, 16.17, deck, 0.37, 0.54, 2.68, oak, S.oak, 1)
          beam(at, 13.73, 7.56 * face, at, 16.16, 9.64 * face, 0.32, oak, S.oak)
          box(at, 14.06, 7.73 * face, 0.57, 0.66, 0.32, dark, S.metal, 1)
          part('rock', at, 14.06, 7.93 * face, 0.18, 0.18, 0.13, bronze, S.metal, 1)
        }
        if (i < 3) beam(at, 16.92, face * 9.65, at + 1.02, 18.15, face * 9.65, 0.092, oak, S.oak)
      }
      for (const h of [17.05, 18.25]) {
        box(x, h, 9.69 * face, 6.47, 0.17, 0.18, oak, S.oak, 1)
        for (const edge of [-1, 1]) box(x + edge * 3.08, h, deck, 0.18, 0.17, 2.23, oak, S.oak, 1)
      }
      for (const h of [8.85, 20.51]) {
        for (let j = -1; j <= 1; j++) {
          const at = x + j * 1.55
          box(at, h, face * 7.65, 0.65, 2.65, 0.18, dark, S.metal)
          box(at, h - 1.39, face * 7.81, 1.14, 0.23, 0.63, lime, S.foundation)
          for (const lip of [-1, 1])
            box(at + lip * 0.405, h, face * 7.71, 0.17, 2.74, 0.31, 0xa29886, S.foundation, 1)
          box(at, h + 1.42, face * 7.73, 1.11, 0.33, 0.51, lime, S.foundation, 1)
          for (let k = -1; k <= 1; k++)
            box(at + k * 0.19, h, face * 7.79, 0.047, 2.62, 0.05, iron, S.metal, 1)
        }
      }
      // Caged hanging lamps and wrought brackets frame the passage.
      const a = side * 9.77
      for (const h of [5.28, 12.27]) {
        box(a, h + 1.11, z + 0.67 * face, 0.18, 0.18, 1.64, iron, S.metal, 1)
        beam(a, h + 0.12, z, a, h + 1.07, z + 1.1 * face, 0.096, dark, S.metal)
        const v = z + 1.27 * face
        part('tube', a, h, v, 0.52, 1.02, 0.52, 0xffca6e, S.light, 1)
        for (const b of [-1, 1]) part('tube', a, h + b * 0.52, v, 0.73, 0.19, 0.73, iron, S.metal, 1)
        part('cone', a, h + 0.78, v, 0.86, 0.49, 0.86, 0x946439, S.metal, 1)
        for (let l = 0; l < 6; l++)
          box(
            a + 0.29 * cos((PI * l) / 3),
            h,
            v + 0.29 * sin((PI * l) / 3),
            0.056,
            1.09,
            0.056,
            dark,
            S.metal,
            1,
          )
      }
      // Hinge plates, corner straps and iron bosses remain on the leaves.
      for (const y of [1, 5, 9, 13, 17]) {
        door.box(side * 8.04, y, face * 0.93, 1.38, 0.68, 0.12, iron, S.metal)
        for (const v of [-1, 1]) {
          door.beam(
            side * 8.51,
            y,
            face * 0.97,
            side * 6.69,
            y + 0.87 * v,
            face * 0.97,
            0.16,
            iron,
            S.metal,
            0,
          )
          door.part('rock', side * 7.58, y + 0.18 * v, face * 1.03, 0.16, 0.16, 0.18, bronze, S.metal)
        }
      }
    }
    // The split compass seal marks the seam between the leaves.
    for (const radius of [1.97, 2.36]) {
      door.part('wheel', 0, 10.3, face * 1.095, radius * 2, radius * 2, 1.8, bronze, S.metal)
    }
    door.part('tube', 0, 10.3, face * 1.01, 4.38, 0.16, 4.38, 0x263736, S.metal, 0, PI / 2)
    for (let i = 0; i < 8; i++) {
      const a = (PI * i) / 4,
        L = i % 2 ? 1.08 : 1.75
      for (const s of [-1, 1])
        door.beam(
          cos(a + 0.64 * s) * 0.5,
          10.3 + sin(a + 0.64 * s) * 0.5,
          face * 1.17,
          cos(a) * L,
          10.3 + sin(a) * L,
          face * 1.17,
          0.13,
          0xd8ba72,
          S.metal,
          0,
        )
    }
    door.part('rock', 0, 10.3, face * 1.18, 0.72, 0.72, 0.35, bronze, S.metal)
  }
  for (const side of [-1, 1]) {
    // The capstan bearings are seated in the jambs.
    for (const x of [6.86, 8.63]) {
      box(side * x, 1.73, 7, 0.39, 3.54, 1.35, oak, S.oak)
      box(side * x, 0.34, 7, 0.68, 0.68, 1.65, iron, S.metal, 1)
      part('tube', side * x, 3.5, 7, 2.03, 0.21, 2.03, iron, S.metal, 1, 0, PI / 2)
      part('tube', side * (x - 0.15), 3.5, 7, 0.56, 0.51, 0.56, bronze, S.metal, 1, 0, PI / 2)
    }
    for (let j = 0; j < 8; j++)
      part(
        'tube',
        side * (7.08 + j * 0.18),
        3.5,
        7,
        1.71,
        0.137,
        1.71,
        j % 2 ? 0x986941 : 0x825736,
        S.oak,
        1,
        0,
        PI / 2,
      )
    beam(side * 6, 27.6, 5.55, side * 7, 27.6, 7, 0.33, iron, S.metal)
    for (let j = 0; j < 43; j++)
      part(
        'wheel',
        side * 7,
        4.47 + j * 0.538,
        7,
        0.41,
        0.736,
        1.21,
        iron,
        S.metal,
        1,
        0,
        0,
        j % 2 ? PI / 2 : 0,
      )
  }
  for (const z of [-4.6, -1.79, 1.79, 4.6]) {
    for (let j = 0; j < 24; j++) {
      const a = (PI * (j + 0.5)) / 24
      box(
        9.02 * cos(a),
        16 + 9.02 * sin(a),
        z,
        1.19,
        0.54,
        0.42,
        j % 2 ? 0x837668 : 0xab9b83,
        S.foundation,
        1,
        0,
        a - PI / 2,
      )
    }
    for (const side of [-1, 1]) box(side * 8.96, 8, z, 0.37, 16, 0.54, 0xb6a289, S.foundation, 1)
  }
}

// Scars and broken timbers belong to the breached state, including skips.
export function damagedGate(batch) {
  const { box, part, beam } = batch.frame(0, south, PI)
  const r = seeded(371)
  for (const s of [-1, 1]) {
    for (const face of [-1, 1]) {
      for (let j = 0; j < 5; j++) {
        let x = s * 8.97,
          y = 2.1 + 3.09 * j
        for (let k = 0; k < 6; k++) {
          const b = x + s * r(0.11, 0.38),
            h = y + r(-0.39, 0.64)
          beam(x, y, face * 6.994, b, h, face * 6.994, 0.093 - 0.01 * k, 0x45362e, S.plain, 0, 'box', 0.048)
          x = b
          y = h
        }
      }
      for (let j = 0; j < 12; j++) {
        const x = r(6.24, 8.84) * s,
          z = r(0.85, 10.8) * face
        const l = r(0.33, 1.46)
        box(
          x,
          r(0.09, 0.33),
          z,
          0.14,
          0.17,
          l,
          r() > 0.5 ? oak : 0x382620,
          S.oak,
          0,
          r(-0.29, 0.29),
          r(-0.3, 0.3),
          r(-1, 1),
        )
      }
    }
    for (let i = 0; i < 14; i++) {
      const y = 1 + i * 1.45
      const x = s * (8.78 - Math.max(0, y - 16) * 0.23)
      box(x, y, 0, r(0.26, 0.56), r(0.86, 1.54), 1.07, 0x442a21, S.oak, 0, r(-0.12, 0.12), r(-0.23, 0.23))
      for (let j = 0; j < 3; j++)
        beam(
          x,
          y,
          0,
          x - s * r(0.28, 1.13),
          y + r(-0.67, 0.64),
          r(-0.49, 0.49),
          r(0.055, 0.18),
          j ? oak : 0xac7946,
          S.oak,
          0,
        )
      if (i % 3 === 0) part('rock', x, y, 0.58, 0.23, 0.23, 0.33, iron, S.metal)
    }
  }
}
