import assert from 'node:assert/strict'
import test from 'node:test'
import { rings } from '../src/world/valley.js'
import { grove } from '../src/world/groves.js'
import { gravity, spout, waveHeight } from '../src/world/hydraulics.js'
import { Collision } from '../src/player/collision.js'
import { fieldHeight, trailX } from '../src/world/layout.js'
import { vec } from '../src/core/math.js'

test('Nested terrain covers all quadrants without overlaps, even after crossing tile boundaries', () => {
  for (const x of [-9913, -0.01, 0, 191.99, 192, 4999.98]) {
    for (const z of [-3013, 0, 2, 3167]) {
      const tiles = rings(x, z)
      assert.equal(tiles.length, 144)
      assert.equal(
        tiles.reduce((sum, c) => sum + c.span ** 2, 0),
        (6 * 1536) ** 2,
      )
      for (const [idx, t] of tiles.entries()) {
        for (let k = idx + 1; k < tiles.length; k++) {
          const u = tiles[k]
          assert.ok(u.x >= t.x + t.span || u.z >= t.z + t.span || t.x >= u.x + u.span || t.z >= u.z + u.span)
        }
      }
      for (let a = -2200; a <= 2200; a += 145)
        for (let b = -2200; b <= 2200; b += 145)
          assert.ok(
            tiles.some((t) => x + a >= t.x && x + a < t.x + t.span && z + b >= t.z && z + b < t.z + t.span),
          )
    }
  }
})
test('A return trip regenerates identical trees and solid trunk collisions', () => {
  const ph = new Collision()
  const stand = grove(29, -49)
  assert.ok(stand.length > 0)
  const tree = stand[0]
  assert.ok(ph.nearby(tree.x, tree.z).some((t) => t.x === tree.x && t.z === tree.z))
  for (let i = 0; i < 40; i++) ph.nearby(i * 138, 2468)
  assert.ok(ph.wild.size <= 12)
  assert.deepEqual(ph.nearby(tree.x, tree.z), stand)
  const p = vec(tree.x - 1.3, tree.y, tree.z)
  ph.move(p, 3, 0, 0)
  assert.ok(p.x < tree.x)
})
test('The road remains traversable several kilometres past the old clamp', () => {
  const ph = new Collision()
  let p = vec(trailX(2380), fieldHeight(trailX(2380), 2380), 2380)
  for (let i = 1; i <= 2800; i++) {
    const z = 2380 + i * 0.18
    ph.move(p, trailX(z) - p.x, -0.38, 0.18)
    assert.ok(Math.abs(fieldHeight(p.x, p.z) - p.y) < 0.00001)
  }
  assert.ok(p.z > 2883)
})
test('Both fountain tiers hit the receiving pool and accelerate under gravity', () => {
  for (const [start, level, source, impact] of [
    [4.337, 2.662, 0.879, 1.24],
    [2.676, 0.852, 1.436, 2.063],
  ]) {
    const jet = spout(start, level, source, impact)
    assert.deepEqual(jet.at(0), [source, start])
    const [r, y] = jet.at(jet.duration)
    assert.ok(Math.abs(r - impact) < 1e-8 && Math.abs(y - level) < 1e-8)
    assert.ok(Math.abs((jet.at(0.2)[1] - 2 * jet.at(0.1)[1] + start) / 0.01 + gravity) < 1e-8)
  }
  for (let t = 0; t < 60; t += 0.02) assert.ok(Math.abs(waveHeight(-32, -58, t)) < 0.043)
})
