import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { support } from '../src/titans/footing.js'
import { fieldHeight } from '../src/world/layout.js'
import { arc } from '../src/combat/barrage.js'
import { vec } from '../src/core/math.js'

for (const hz of [30, 60, 120])
  test('Colossus keeps a planted foot through a slope, turn and throw at ' + hz + ' Hz', () => {
    const joint = (parent) => {
      const node = new T.Group()
      parent.add(node)
      return node
    }
    const root = new T.Group()
    root.scale.setScalar(60 / 1.8)
    const torso = joint(root)
    const limbs = [-1, 1].map((side) => {
      const leg = joint(root),
        calf = joint(leg),
        foot = joint(calf)
      calf.position.y = -0.424
      foot.position.y = -0.42
      return { side, leg, calf, foot }
    })
    const t = { h: 60, root, pos: root.position, vel: vec() }
    const prev = [vec(), vec()]
    let steps = 0
    for (let j = 0; j < hz * 14; j++) {
      const time = j / hz
      const z = 213 - Math.min(time, 9) * 3.5
      root.position.set(1, fieldHeight(1, z), z)
      root.rotation.y = Math.min(0.83, Math.max(0, time - 8) * 0.42)
      t.vel.z = time < 9 ? -3.5 : 0
      t.wind = time > 12 ? 0.33 : 0
      torso.position.set(0.023 * Math.sin(time), 0.88, 0.034 * Math.sin(time * 0.7))
      support({ torso, limbs }, t, 1 / hz, 0, false)
      if (t.footfall >= 0) steps++
      const slip = limbs.map(({ foot }, i) => {
        const ankle = foot.getWorldPosition(vec())
        assert.ok(ankle.distanceTo(t.pins[i].p) < 0.0001)
        const delta = prev[i].distanceTo(ankle)
        prev[i].copy(ankle)
        if (t.transfer?.i !== i) {
          let nearest = Infinity
          for (let k = 0; k < 32; k++) {
            const a = (k * Math.PI) / 16
            const p = foot.localToWorld(
              vec(0.074 * Math.sin(a), -0.061, 1.14 * (-0.058 - 0.104 * Math.cos(a))),
            )
            nearest = Math.min(nearest, p.y - fieldHeight(p.x, p.z))
          }
          assert.ok(Math.abs(nearest) < 0.16, 'sole height ' + nearest)
        }
        return delta
      })
      if (j) assert.ok(Math.min(...slip) < 0.0001)
    }
    assert.ok(steps >= 5)
  })
test('Arc arrives at the predicted point and clears the parapet', () => {
  const start = vec(-22, 57, 178),
    end = vec(4, 1.5, 92)
  assert.ok(arc(start, end, 5.6, 5.6).distanceTo(end) < 0.001)
  for (let i = 0; i < 330; i++) {
    const p = arc(start, end, i / 60, 5.6)
    if (Math.abs(p.z - 154) < 10) assert.ok(p.y > 54)
  }
})
test('South-wall visibility keeps the opening, the skyline and the outside view', async () => {
  const { behindWall } = await import('../src/core/occlusion.js')
  const eye = vec(0, 2, 95)
  assert.equal(behindWall(eye, vec(-4, 0, 190), vec(4, 8, 197)), false)
  assert.equal(behindWall(eye, vec(32, 3, 183), vec(37, 11, 195)), true)
  assert.equal(behindWall(eye, vec(-15, 43, 165), vec(15, 66, 176)), false)
  assert.equal(behindWall(eye, vec(-3, 36, 161), vec(3, 40, 163)), true)
  assert.equal(behindWall(vec(1, 2, 170), vec(32, 3, 183), vec(37, 11, 195)), false)
})
