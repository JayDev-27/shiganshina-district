import * as T from 'three'
import { vec, seeded, clamp } from '../core/math.js'
import { fieldHeight } from '../world/layout.js'
import { intercept } from '../titans/shell.js'
import { Collapse } from './collapse.js'

const probe = vec(),
  up = vec(0, 1, 0)
// Test an upright slice through the nearest part of the obstacle against
// the live joint ellipsoid. A raised foot can clear the roof completely.
function contact(t, b) {
  for (const group of t.boxes) {
    for (const part of group.parts) {
      const { pos, span } = part
      if (
        pos.y - span > b.top ||
        pos.y + span < b.base ||
        Math.abs(pos.x - b.x) > span + b.a ||
        Math.abs(pos.z - b.z) > span + b.b
      )
        continue
      probe.set(clamp(pos.x, b.x - b.a, b.x + b.a), b.base, clamp(pos.z, b.z - b.b, b.z + b.b))
      const distance = intercept(part, probe, up, 0.28)
      if (distance <= b.top - b.base) return probe.clone().addScaledVector(up, distance)
    }
  }
}

export class Footfalls {
  falls = []
  broken = []
  last = [null, null]
  constructor(g) {
    this.game = g
    const w = g.w
    this.wood = [
      ...w.rails,
      ...w.physics.list.filter((b) => b.tag === 'tree' && Math.abs(b.x) < 64 && b.z > 159 && b.z < 254),
    ]
    this.timber = new T.InstancedMesh(
      new T.BoxGeometry(),
      new T.MeshStandardMaterial({ roughness: 1 }),
      this.wood.length * 12,
    )
    this.timber.count = 0
    this.timber.visible = false
    this.timber.receiveShadow = true
    w.scene.add(this.timber)
  }
  clear() {
    for (const fall of this.falls) fall.dispose()
    this.falls.length = 0
    this.last.fill(null)
    for (const { b, saved } of this.broken) {
      b.on = true
      for (const [range, original] of saved) range.set(original)
    }
    const { w } = this.game
    if (this.broken.length) {
      w.batch.last = null
      w.tracks.version++
      w.fx.renderer.shadowMap.needsUpdate = true
    }
    this.timber.count = this.broken.length = 0
    this.timber.visible = false
    w.tracks.clear()
  }
  shatter(b, hit) {
    const g = this.game,
      w = g.w,
      saved = []
    for (const [cell, { offset, length }] of b.spans || []) {
      const range = cell.matrices.subarray(offset, offset + length)
      saved.push([range, range.slice()])
      for (let i = 13; i < length; i += 16) range[i] = -2000
    }
    this.broken.push({ b, saved })
    b.on = false
    w.batch.last = null
    w.tracks.version++
    w.fx.renderer.shadowMap.needsUpdate = true
    const tree = b.tag === 'tree',
      m = this.timber
    const r = seeded(Math.floor(b.x * 198 + b.z * 7)),
      piece = new T.Object3D()
    for (let i = 0; i < (tree ? 12 : 5); i++) {
      const x = b.x + r(-1.25, 1.25),
        z = b.z + r(-1.75, 1.75)
      const d = tree && i < 3 ? b.a * 1.6 : r(0.06, 0.14)
      piece.position.set(x, fieldHeight(x, z) + d * 0.44, z)
      piece.rotation.set(r(-0.11, 0.11), r(0, 3.14), r(-0.12, 0.12))
      piece.scale.set(d, d, tree && i < 3 ? 1.9 : r(0.28, 1.46))
      piece.updateMatrix()
      m.setMatrixAt(m.count, piece.matrix)
      m.setColorAt(m.count++, new T.Color(i % 3 ? 0x60432d : 0xa17a4d))
    }
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true
    m.computeBoundingSphere()
    m.visible = true
    g.effects.emit(hit, 'dust', tree ? 12 : 4, tree ? 3 : 1.4)
    g.effects.emit(hit, 'stone', tree ? 14 : 5, 0.54)
  }
  collapse(prop, point) {
    const { x, y, z } = prop.pos
    const g = this.game
    const h = {
      x,
      y,
      z,
      W: 4.4,
      D: 4,
      H: 3.1,
      rise: 1.55,
      yaw: 0,
      crushed: true,
      structure: {
        tile: 0x994e36,
        face: 0xdcc695,
        oak: 0x65442d,
        spans: [],
        nodes: [prop.root],
        colliders: [prop.col],
        doors: [],
        smoke: [],
      },
    }
    this.falls.push(new Collapse(g, h, point))
    g.w.tracks.stamp(x, z, 0, 2.8, 2.8)
    g.effects.emit(prop.pos, 'dust', 28, 3.7)
    g.audio.voice(94, 30, 0.17, 0.86)
  }
  update(dt) {
    for (const fall of this.falls) fall.update(dt)
  }
  sweep(t) {
    const g = this.game
    for (const prop of g.props) {
      if (!prop.col.on || Math.abs(t.pos.z - prop.pos.z) > t.h * 0.7) continue
      const hit = contact(t, prop.col)
      if (hit) g.smash(prop, hit)
    }
    for (const b of this.wood) {
      if (!b.on || Math.abs(b.x - t.pos.x) > t.h * 0.65 || Math.abs(b.z - t.pos.z) > t.h * 0.65) continue
      const hit = contact(t, b)
      if (hit) this.shatter(b, hit)
    }
    for (let i = 0; i < 2; i++) {
      const foot = t.rig.limbs[i].foot
      const p = probe.set(0, -0.061, -0.065).applyMatrix4(foot.matrixWorld)
      const y = fieldHeight(p.x, p.z)
      if (p.y > y + 0.44 || p.y < y - 0.8) continue
      const yaw = Math.atan2(foot.matrixWorld.elements[8], foot.matrixWorld.elements[10])
      const prev = this.last[i]
      if (prev && p.distanceToSquared(prev.p) < 0.8 && Math.cos(yaw - prev.yaw) > 0.94) continue
      this.last[i] = { p: p.clone(), yaw }
      g.w.tracks.stamp(p.x, p.z, yaw, 0.048 * t.h, 0.081 * t.h)
      p.y = y + 0.06
      g.effects.emit(p, 'dust', 16, 3.4)
      g.effects.emit(p, 'stone', 10, 0.68)
    }
  }
}
