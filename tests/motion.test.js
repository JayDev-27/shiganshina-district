import test from 'node:test'
import assert from 'node:assert/strict'
import { Cape, footfall, evacuate, promenade, solveLeg, strideLength } from '../src/player/motion.js'
import { vec } from '../src/core/math.js'

for (const fps of [30, 60, 120])
  test('Cape settles at ' + fps + ' Hz', () => {
    const cape = new Cape(),
      prev = vec(),
      delta = vec()
    let max = 0,
      change = 0
    for (let i = 0; i < 10 * fps; i++) {
      const rows = cape.update(i / fps, 0, 0, 1 / fps)
      const p = rows.at(-1),
        step = p.clone().sub(prev)
      if (i > fps) {
        max = Math.max(max, step.length())
        change = Math.max(change, delta.distanceTo(step))
      }
      delta.copy(step)
      prev.copy(p)
    }
    console.log({ fps, max, change })
    assert.ok(max * fps < 0.06 && change * fps * fps < 0.16)
    const before = prev.clone()
    for (let i = 0; i < fps; i++) cape.update(i / fps, 0.8, 0.5, 1 / fps)
    assert.ok(cape.rows.at(-1).z > before.z + 0.21 && cape.rows.at(-1).x > 0.1)
    for (let j = 1; j < cape.rows.length; j++)
      assert.ok(Math.abs(cape.rows[j].distanceTo(cape.rows[j - 1]) - 0.901 / 42) < 1e-9)
  })
test('Contact foot is stationary while the pelvis advances', () => {
  for (const run of [0, 0.5, 1]) {
    const origin = footfall(0, 1, run, 1).z
    for (let j = 0; j <= 20; j++) {
      const step = footfall(j / 100, 1, run, 1)
      assert.ok(Math.abs(step.z - (j / 100) * strideLength(run) - origin) < 1e-8)
      assert.ok(solveLeg(step, 0.8).every(Number.isFinite))
    }
  }
})
test('Residents decelerate, pause and turn without reversing step phase', () => {
  const a = { route: 7, h: 1.02, step: 1.38, phase: 3.4 }
  let prev = promenade(a, 0),
    rest = 0
  for (let j = 1; j < 2400; j++) {
    const next = promenade(a, j / 60)
    assert.ok(Math.abs(next.dist - prev.dist) < 0.026)
    assert.ok(next.steps >= prev.steps - 1e-7)
    if (next.speed === 0) rest++
    prev = next
  }
  assert.ok(rest > 90)
})

test('South Gate alarm clears both charge lanes and turns onto the cross street', () => {
  for (const z of [83, 111, 133])
    for (const x of [-3, 3]) {
      const a = { x, z, phase: x, h: 1, yaw: 0 }
      let p = evacuate(a, 0)
      for (let j = 1; j <= 1500; j++) {
        const next = evacuate(a, j / 60)
        assert.ok(next.z <= p.z + 1e-6 && next.z >= 70 - 1e-6)
        assert.ok(Math.hypot(next.x - p.x, next.z - p.z) < 0.09)
        assert.ok(next.steps >= p.steps)
        if (j === 576) assert.ok(next.z < 96)
        p = next
      }
      assert.ok(Math.abs(p.x) >= 18 && Math.sign(p.x) === Math.sign(x))
      assert.equal(p.speed, 0)
      assert.equal(p.z, 70)
    }
})
