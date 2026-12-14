import test from 'node:test'
import assert from 'node:assert/strict'
import { Collision } from '../src/player/collision.js'
import { vec, PI } from '../src/core/math.js'

test('Fast sprint against a thin façade cannot tunnel through it', () => {
  const ph = new Collision(),
    p = vec(0, 0, 6)
  ph.add(0, 0, 24, 0.11, 8)
  ph.move(p, 3, -0.5, -16)
  assert.ok(p.z >= 0.375 - 1e-6 && p.x > 2.99)
})
test('Rotated fronts slide in local space and block the camera', () => {
  const ph = new Collision(),
    p = vec(4, 0, 4)
  ph.add(0, 0, 8, 0.18, 4, PI / 4)
  ph.move(p, -7, -0.5, -7)
  assert.ok(p.x + p.z > 0.57)
  const t = ph.ray(vec(4, 2, 4), vec(-4, 2, -4))
  assert.ok(t > 5.4 && t < 5.45)
})
test('Only an open doorway lets the player pass', () => {
  const ph = new Collision(),
    p = vec(0, 0, 3)
  const d = ph.add(0, 0, 1.6, 0.14, 2.6)
  ph.move(p, 0, 0, -5)
  assert.ok(p.z > 0.38)
  d.on = false
  ph.move(p, 0, 0, -4)
  assert.ok(p.z < 0)
})
test('Rising capsule stops at a roof or an interior ceiling', () => {
  const ph = new Collision(),
    p = vec()
  ph.add(0, 0, 12, 10, 7, 0, 3)
  const hit = ph.move(p, 0, 3.2, 0)
  assert.ok(hit.ceiling && p.y < 1.22)
})
test('Ground follows stair treads and the moving lift', () => {
  const ph = new Collision(),
    p = vec(-142, 0, -120)
  for (let i = 0; i < 880; i++) ph.move(p, 0.1, -0.015, 0)
  assert.equal(p.y, 50)
  for (let i = 0; i < 880; i++) ph.move(p, -0.1, -0.16, 0)
  assert.equal(p.y, 0)
  ph.liftY = 36
  assert.equal(ph.ground(24, -120, 36), 36)
})

test('A capsule crosses the rolling south road without tunnelling below the terrain', async () => {
  const { fieldHeight, trailX } = await import('../src/world/layout.js')
  const ph = new Collision(),
    p = vec(0, 0, 155)
  let lowest = 0,
    highest = 0
  for (let i = 1; i < 2100; i++) {
    const z = 155 + i * 0.2
    ph.move(p, trailX(z) - p.x, -0.21, 0.2)
    const expected = fieldHeight(p.x, p.z)
    assert.ok(Math.abs(p.y - expected) < 1e-5)
    lowest = Math.min(lowest, p.y)
    highest = Math.max(highest, p.y)
  }
  assert.ok(highest - lowest > 20)
})

test('Pitched tile and ridge intersections agree with ground and release after collapse', () => {
  const ph = new Collision()
  const yaw = PI * 0.37,
    c = Math.cos(yaw),
    s = Math.sin(yaw)
  const roof = ph.addRoof(5, 7, 10, 12, 9, 1.1, yaw, 3)
  const ridge = ph.addRoof(5, 7, 0.64, 12, 9.24, 2.24, yaw, 8.6, 0.082)
  const point = (x, y) => vec(5 + c * x, y, 7 - s * x)
  for (const x of [-4, -1, 0, 1, 4]) {
    const p = point(x, 15)
    const y = x === 0 ? 9.24 : 9 - Math.abs(x) * 1.1
    assert.ok(Math.abs(ph.ray(p, point(x, 0), 0) - (15 - y)) < 1e-6)
    ph.move(p, 0, -24, 0)
    assert.ok(Math.abs(p.y - y) < 1e-6)
  }
  const p = point(-4, 4.6)
  ph.move(p, 8 * c, -0.001, -8 * s)
  assert.ok(p.distanceTo(point(4, 4.6)) < 1e-6)
  assert.ok(Math.abs(ph.ray(point(-6, 6.8), point(6, 6.8), 0) - 4) < 1e-6)
  roof.on = ridge.on = false
  assert.equal(ph.ground(5, 7, 11), 0)
  assert.equal(ph.ray(point(0, 15), point(0, 0), 0), 15)
})

test('Canal water sits above the solid bed and below a separate bridge deck', async () => {
  const { canalBed, immersion } = await import('../src/world/hydraulics.js')
  const ph = new Collision()
  ph.add(-32, 0, 13, 8, 0.07, 0, -1.3, 'bridge')
  for (const z of [0, 12]) {
    const p = vec(-32, 9, z)
    ph.move(p, 0, -15, 0)
    assert.equal(p.y, z === 0 ? 0.07 : canalBed)
    assert.equal(immersion(p, 2) > 0.9, z !== 0)
  }
  assert.equal(ph.ground(-40, 12, 0), 0)
})
