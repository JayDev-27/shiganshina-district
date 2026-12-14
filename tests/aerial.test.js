import { crossing, samplePass } from '../src/combat/rules.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { vec } from '../src/core/math.js'
import { stepCurve, effort } from '../src/titans/motion.js'
import { steer, pursuit } from '../src/odm/flight.js'
import { trails } from '../src/combat/trails.js'
import { section } from '../src/titans/anatomy.js'

test('Giant stride matches ground speed, joins smoothly and clears the street', () => {
  for (const [len, stance] of [
    [1.06, 0.57],
    [1.63, 0.386],
    [0.73, 0.66],
  ]) {
    const f = (u) => stepCurve(u, len, stance)
    for (let i = 1; i <= 50; i++) {
      const u = (i / 50) * stance
      assert.ok(Math.abs(f(u).z - f(0).z - u * len) < 1e-8)
      assert.equal(f(u).lift, 0)
    }
    for (const x of [stance, 1]) {
      const d = 0.00001
      assert.ok(Math.abs((f(x + d).z - f(x - d).z) / 2 / d - len) < 0.0004)
    }
    assert.ok(f((1 + stance) / 2).lift > 0.99)
  }
})
test('Attack poses load before contact, plant a stomp at impact, and settle after recovery', () => {
  assert.ok(effort(0.31).load > 0.97)
  assert.ok(effort(0.33).stamp > 0.99)
  assert.equal(effort(0.54).stamp, 0)
  assert.equal(effort(0.54).hit, 1)
  assert.ok(effort(0.71).drag > 0.96)
  assert.deepEqual(effort(0), effort(1))
})
test('Sculpted body sections meet specified anatomical landmarks and interpolate continuously', () => {
  const marks = [
    [-0.2, 0.14, 0.12],
    [0, 0.13, 0.17],
    [0.4, 0.21, 0.14],
    [0.55, 0.085, 0.073],
  ]
  for (const [y, x, z] of marks) {
    const [, w, d] = section(marks, y)
    assert.ok(Math.abs(w - x) < 1e-9 && Math.abs(d - z) < 1e-9)
  }
  for (let i = 1; i < marks.length - 1; i++) {
    const y = marks[i][0]
    const a = section(marks, y - 0.001),
      b = section(marks, y),
      c = section(marks, y + 0.001)
    assert.ok(Math.abs(a[1] - 2 * b[1] + c[1]) < 0.00003)
  }
})
test('Swing steering adds tangent speed without injecting radial velocity', () => {
  const v = vec(-4, 1, 5),
    axis = vec(0, 1, 1).normalize()
  const before = v.dot(axis),
    mag = v.length()
  steer(v, axis, axis, 0.03, 28)
  assert.ok(Math.abs(v.dot(axis) - before) < 1e-6)
  assert.ok(v.length() > mag)
})
test('Assisted entry mirrors the arc and preserves speed at the shoulder', () => {
  const t = { root: new T.Group(), nape: vec(0, 3.2, 0.1), pos: vec(), h: 4, radius: 0.53, vel: vec() }
  for (const hz of [30, 60, 120])
    for (const side of [-1, 1]) {
      const a = { pos: vec(0, 1, -6.6), vel: vec(0, 1, 21) }
      for (let k = 0; k < hz; k++) {
        pursuit(a, t, { side }, 0, 1 / hz)
        a.pos.addScaledVector(a.vel, 1 / hz)
        if (a.pos.z >= 0) break
      }
      assert.ok(a.pos.x * side > 1)
      assert.ok(a.vel.length() > 10)
    }
})
test('Swept trail stays in world space during movement and clears after the swing', () => {
  const scene = new T.Scene(),
    pair = trails(scene),
    blade = new T.Group()
  const a = { model: { suit: { limbs: [{ blade }, { blade }] } }, cut: 0.3 }
  pair.update(a, 0.02)
  blade.position.x += 0.5
  pair.update(a, 0.02)
  const strip = scene.children[0]
  assert.ok(strip.visible)
  assert.equal(strip.geometry.attributes.position.getX(2), 0)
  assert.equal(strip.geometry.attributes.position.getX(0), 0.5)
  a.cut = 0
  pair.update(a, 0.15)
  assert.ok(!strip.visible)
})

test('A moving weak spot cannot tunnel through the active swing between frames', () => {
  assert.ok(crossing(vec(-1, 0, -0.5), vec(0.9, 0.4, 2.25), 1.8, 1.3))
  assert.ok(!crossing(vec(2, 0, -0.5), vec(2, 0.4, 2.25), 1.8, 1.3))
  assert.ok(!crossing(vec(-2, 1.7, 0), vec(1, 1.7, 0.9), 1.8, 1.3))
  const t = { root: new T.Group(), h: 4, nape: vec(0, 3, 0), vel: vec() }
  const a = { pos: vec(1.93, 2, -0.85), vel: vec(0, 0, 22), gear: { reload: 0 } }
  samplePass(a, t, 0.03)
  assert.equal(t.window, 0)
  a.pos.z = 0.22
  samplePass(a, t, 0.05)
  assert.ok(t.window > 0 && t.passSpeed === 22)
  a.pos.z = 2.57
  for (let k = 0; k < 4; k++) samplePass(a, t, 0.04)
  assert.equal(t.window, 0)
})
