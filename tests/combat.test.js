import test from 'node:test'
import assert from 'node:assert/strict'
import { vec } from '../src/core/math.js'
import { Collision } from '../src/player/collision.js'
import { timers, reset } from '../src/scouts/squad.js'
import { Gear } from '../src/odm/gear.js'
import { contact, damage, openNape, collapse } from '../src/combat/rules.js'
import { path } from '../src/titans/path.js'
import { types } from '../src/titans/pack.js'
import * as T from 'three'
function rig() {
  const root = new T.Group(),
    camera = new T.PerspectiveCamera()
  camera.position.y = 1.1
  const w = { physics: new Collision(), scene: new T.Scene(), camera, hunt: { effects: { emit() {} } } }
  const actor = {
    root,
    pos: root.position,
    vel: vec(),
    grounded: false,
    style: { gas: 110, regen: 10, mass: 1, speed: 1 },
  }
  const gear = new Gear(w, actor)
  gear.reset()
  return { w, actor, gear }
}
test('Two cables have independent lengths, tension and line-of-sight breaks', () => {
  const { w, actor: a, gear: g } = rig(),
    ph = w.physics
  const left = ph.add(-6, -17, 2, 1, 22),
    right = ph.add(7, -12, 2, 1, 22)
  assert.ok(g.attach(0, vec(-6, 17, -16.5), left))
  assert.ok(g.attach(1, vec(7, 9, -11.5), right))
  g.pull(0.02)
  assert.ok(a.vel.y > 0 && a.vel.z < 0)
  assert.notEqual(g.hooks[0].rest, g.hooks[1].rest)
  ph.add(-3, -8, 2, 0.1, 20)
  g.pull(0.02)
  assert.deepEqual(
    g.hooks.map((h) => h.on),
    [false, true],
  )
  const speed = a.vel.length()
  g.release()
  g.pull(0.02)
  assert.equal(a.vel.length(), speed)
  assert.ok(g.gas < 104)
})
test('Camera cast enforces range from the gear and a broken anchor releases', () => {
  const { w, gear } = rig()
  w.physics.add(0, -62, 2, 1, 4)
  assert.ok(!gear.fire(0))
  const wall = w.physics.add(0, -59, 3, 1, 8)
  assert.ok(gear.fire(0))
  wall.on = false
  gear.pull(0.05)
  assert.equal(gear.active, false)
})
test('Replacement is unlimited but needs the full draw interval', () => {
  const { gear } = rig()
  for (let i = 0; i < 50; i++) {
    gear.wear = [0, 10]
    assert.ok(gear.replace())
    gear.pull(0.4)
    assert.deepEqual(gear.wear, [0, 10])
    assert.ok(!gear.replace())
    gear.pull(0.4)
    assert.deepEqual(gear.wear, [100, 100])
  }
})
for (const hz of [30, 60, 120])
  test('Gas cools before charging and damage delays recovery at ' + hz + ' Hz', () => {
    const { actor: a, gear } = rig()
    a.gear = gear
    a.trails = { reset() {} }
    reset(a)
    gear.gas = 0
    a.recovery = 6
    a.hp = 43
    const tick = (seconds, boost = false) => {
      for (let i = 0; i < seconds * hz; i++) {
        gear.pull(1 / hz, false, boost)
        timers(a, 1 / hz)
      }
    }
    tick(1, true)
    assert.equal(gear.gas, 0)
    a.grounded = false
    tick(1)
    assert.ok(Math.abs(gear.gas - 0.65 * 33 * 0.42) < 1e-6)
    a.grounded = true
    tick(4)
    assert.equal(gear.gas, 110)
    assert.ok(Math.abs(a.hp - 43) < 1e-6)
    tick(3)
    assert.ok(Math.abs(a.hp - 52) < 1e-6)
    a.held = true
    tick(2)
    assert.ok(Math.abs(a.hp - 52) < 1e-6)
    a.held = null
    tick(30)
    assert.equal(a.hp, 100)
  })
test('Weak spot rotates with the giant and boss protection needs both legs down', () => {
  const t = {
    h: 8,
    nape: vec(0, 7, 0.5),
    pos: vec(),
    eyes: vec(0, 7, -0.5),
    ankles: [vec(-1, 0, 0), vec(1, 0, 0)],
    root: { rotation: { y: 0 } },
    legs: [0, 0],
    boss: true,
  }
  const a = { pos: vec(0, 6, 1.4) }
  assert.equal(contact(a, t), 'nape')
  t.root.rotation.y = Math.PI
  assert.notEqual(contact(a, t), 'nape')
  t.legs[0] = 10
  assert.equal(openNape(t), false)
  t.legs[1] = 10
  assert.equal(openNape(t), true)
  a.pos.set(1, 0, 1)
  assert.equal(contact(a, t), 'right')
  assert.ok(damage(20, 1, 100, 1) > damage(5, 1, 100, 1))
  assert.ok(damage(20, 1, 100, 1) > damage(20, 0.2, 100, 1))
  assert.ok(damage(20, 1, 100, 1) > damage(20, 1, 22, 1))
})
test('Moving hit volumes collide and can be disabled on death', () => {
  const ph = new Collision(),
    p = vec(0, 0, 10),
    owner = {}
  ph.dynamic.push({ x: 0, z: 0, c: 1, s: 0, a: 1, b: 1, top: 5, base: -1, on: true, owner })
  ph.move(p, 0, 0, -25)
  assert.ok(p.z >= 1.319)
  assert.equal(ph.ray(vec(0, 2, 6), vec(0, 2, -6), 0), 5)
  ph.dynamic[0].on = false
  ph.move(p, 0, 0, -10)
  assert.ok(p.z < 0)
})
test('Street search routes around a house and respects size', () => {
  const ph = new Collision()
  ph.add(0, 0, 6, 4, 10)
  const route = path(ph, { pos: vec(0, 0, 8), radius: 0.7, h: 4, type: 0 }, vec(0, 0, -8))
  assert.ok(route.some((p) => Math.abs(p.x) > 3.5))
  assert.ok(route.at(-1).z <= -6)
})
test('Wave composition escalates and the pool limit is twelve', () => {
  assert.deepEqual(types(1), [0, 0, 0, 1, 0, 1, 0, 1])
  assert.ok(types(5).includes(3))
  assert.ok(types(10).includes(4))
  assert.equal(types(10).length, 12)
  assert.equal(new Set(types(10)).size, 5)
})
test('Damped ragdoll joints settle without divergence', () => {
  const a = { vel: vec(1, 2, 3) }
  for (let i = 0; i < 180; i++) collapse(a, 1 / 60)
  assert.ok(a.fall.every(Number.isFinite))
  assert.ok(a.fall[5] > 1.49)
})

test('An anchor follows a rotating limb and releases when the body fades', () => {
  const { w, gear } = rig()
  const bone = new T.Group()
  bone.position.set(0, 1, -7)
  const b = { bone, owner: { root: bone, radius: 1 }, on: true }
  gear.attach(0, vec(1, 1, -7), b)
  bone.rotation.y = Math.PI / 2
  gear.pull(0.02)
  assert.ok(gear.hooks[0].at.distanceTo(vec(0, 1, -8)) < 0.0001)
  b.on = false
  gear.pull(0.02)
  assert.ok(!gear.active)
})
test('Full-speed lateral traversal stops at the solid trunk under a canopy', () => {
  const { w, actor } = rig()
  const tree = w.physics.add(0, 0, 0.41, 0.41, 3.8, 0, -1, 'tree')
  actor.pos.set(-6, 0, 0)
  w.physics.move(actor.pos, 15, 0, 0)
  assert.ok(actor.pos.x <= -tree.a - 0.319)
})
