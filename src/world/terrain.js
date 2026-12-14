import { canalBed } from './hydraulics.js'
import { valley } from './valley.js'
import { pick, abs, max, seeded } from '../core/math.js'
import { bridges, R } from './layout.js'
export function terrain(w) {
  const { box, part } = w.batch.frame(),
    { physics: ph } = w
  const sand = 0xc5a67a,
    pave = 0xb6a899,
    rock = 0x938575
  valley(w)
  // Laid-out blocks leave a recessed canal bed between the quays.
  for (let z = -130; z < 154; z += 2) {
    const half = Math.sqrt(R * R - max(0, z + 21) ** 2)
    if (z < 78) {
      box((-half - 37) / 2, -0.134, z + 1, half - 37, 0.2, 2, sand, 6)
      box((half - 27) / 2, -0.134, z + 1, half + 27, 0.2, 2, sand, 6)
    } else box(0, -0.134, z + 1, half * 2, 0.2, 2, sand, 6)
  }
  box(-32, canalBed - 0.07, -26, 10, 0.14, 208, 0x756f56, 7)
  const stones = seeded(701)
  for (let i = 0; i < 3350; i++) {
    const x = -32 + stones(-4.72, 4.72),
      z = stones(-124, 77.8),
      size = stones(0.035, 0.21)
    part(
      'rock',
      x,
      canalBed + size * 0.06,
      z,
      size * 1.42,
      size * 0.63,
      size,
      [0x686651, 0x59654c, 0x938667, 0x53554d, 0x756252][i % 5],
      7,
      2,
      stones(-0.31, 0.31),
      0,
      stones(0, 6.28),
    )
  }
  box(-32, -0.57, 77.93, 10, 1.1, 0.23, rock, 7)
  for (const x of [-37, -27]) {
    box(x, -0.54, -26, 0.55, 1.27, 208, rock, 7)
    ph.add(x, -25, 0.55, 206, 0.095, 0, -1.4, 'canal')
    // Stained waterline on the inner masonry, with irregular wet courses.
    for (let i = -124; i < 78; i++) {
      const side = x < -32 ? 1 : -1
      const damp = stones(0.12, 0.24)
      box(
        x + side * 0.279,
        -0.21 + damp * 0.5,
        i + 0.5,
        0.018,
        damp,
        0.99,
        stones() < 0.48 ? 0x615940 : 0x54503c,
        7,
        1,
      )
      for (let j = 0; j < 3; j++) {
        const size = stones(0.03, 0.25)
        part(
          'rock',
          x + side * stones(0.36, 0.82),
          canalBed + 0.04,
          i + stones(0, 1),
          size,
          size * 0.83,
          size * 1.37,
          0x64654b,
          7,
          2,
        )
      }
    }
    for (let z = -124; z < 78; z += 2) {
      if (bridges.some((b) => abs(b - z) < 5)) continue
      box(x, 0.18, z, 0.67, 0.28, 1.99, 0xc6b093, 7)
      ph.add(x, z, 0.67, 2, 0.32, 0, -1.4, 'canal')
    }
  }
  ph.add(-32, 78, 10, 0.3, 0.02, 0, -1.4)
  for (const z of bridges) {
    box(-32, -0.07, z, 13, 0.28, 8, pave, 5)
    ph.add(-32, z, 13, 8, 0.07, 0, -1.3, 'bridge')
    for (const s of [-1, 1]) {
      box(-32, 0.39, z + s * 3.9, 11, 0.83, 0.35, rock, 7)
      box(-32, 0.88, z + s * 3.9, 11, 0.15, 0.5, 0xd1bc99, 7)
      ph.add(-32, z + s * 3.9, 11, 0.4, 1.05)
      for (const x of [-37, -27]) part('round', x, 0.6, z + s * 3.9, 0.77, 1.26, 0.77, rock, 7, 1)
    }
    const half = Math.sqrt(R * R - max(0, z + 22) ** 2) - 5
    for (const [l, r] of [
      [-half, -37],
      [-27, half],
    ])
      box((l + r) / 2, -0.11, z, r - l, 0.2, 5.7, pave, 5)
  }
  box(0, -0.09, 12, 12, 0.2, 288, pave, 5)
  box(0, -0.07, 0, 37, 0.2, 43, 0xc4b09b, 5)
  for (const s of [-1, 1]) {
    for (let z = -122; z < 148; z += 1.6) {
      if (bridges.some((b) => abs(z - b) < 3.7) || abs(z) < 22) continue
      box(s * 6, 0.065, z, 0.38, 0.23, 1.58, pick([0xc3ae94, 0xac9782, 0x968576]), 7, 1)
      box(s * 5.61, 0.011, z, 0.4, 0.02, 1.6, 0x695e55, 5, 1)
    }
  }
}
