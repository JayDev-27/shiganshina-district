import * as T from 'three'
import { vec, seeded, cos, sin } from '../core/math.js'
import { fieldHeight } from '../world/layout.js'

// Keep the spatial batches intact. Only save the ranges belonging to a
// destroyed house, including small fittings which may be out of LOD range.
function detach(w, h) {
  const { spans, colliders, nodes, doors, smoke } = h.structure
  const saved = []
  for (const [cell, { offset, length }] of spans) {
    const range = cell.matrices.subarray(offset, offset + length)
    saved.push([range, range.slice()])
    for (let i = 13; i < length; i += 16) range[i] = -2000
  }
  const hidden = []
  for (const [items, key, value] of [
    [nodes, 'visible', false],
    [colliders, 'on', false],
    [doors, 'destroyed', true],
    [smoke, 'y', -2000],
  ]) {
    for (const item of items) {
      hidden.push([item, key, item[key]])
      item[key] = value
    }
  }
  h.destroyed = true
  w.batch.last = null
  w.fx.renderer.shadowMap.needsUpdate = true
  return () => {
    for (const [range, original] of saved) range.set(original)
    for (const [item, key, value] of hidden) item[key] = value
    h.destroyed = false
    w.batch.last = null
    w.fx.renderer.shadowMap.needsUpdate = true
  }
}

// Fracture in building space so pitch, ridge, timbers and courses match
// even on rotated plots. Fragments share the district surface shader.
export class Collapse {
  constructor(g, h, point) {
    this.game = g
    this.house = h
    this.restore = detach(g.w, h)
    const {
      W,
      D,
      H,
      yaw,
      x,
      z,
      rise,
      structure: { tile, face, oak },
    } = h
    const r = seeded(765 + Math.floor(x * 71 + z * 19))
    const pieces = (this.pieces = [])
    this.age = 0
    const part = (u, y, v, w, d, thickness, color, finish, angle = 0, pitch = 0) => {
      const p = vec(x + u * cos(yaw) + v * sin(yaw), y + (h.y || 0), z - u * sin(yaw) + v * cos(yaw))
      const dir = p.clone().sub(point)
      const delay = Math.max(0, dir.length() * 0.041 + r(-0.09, 0.13))
      dir.y = 0
      dir.normalize().multiplyScalar(r(-1.7, 3.3))
      dir.y = r(-3, 1.3)
      if (h.crushed) {
        dir.x += (p.x - x) * 0.94
        dir.z += (p.z - z) * 0.94
        dir.y = r(-10, -5)
      }
      const o = new T.Object3D()
      o.position.copy(p)
      o.scale.set(w, thickness, d)
      o.rotation.set(0, yaw + angle, pitch, 'YXZ')
      const spin = vec(r(-3, 3), r(-2, 2), r(-3, 3))
      pieces.push({
        o,
        dir,
        spin,
        delay: h.crushed ? delay * 0.26 : delay,
        color,
        finish,
        landed: false,
        bed: h.crushed
          ? r(0.02, 0.17)
          : r(0.04, 0.56) + r(0.1, 0.76) * Math.max(0, 1 - Math.hypot(u / W, v / D) * 1.45),
        tilt: r(-0.43, 0.43),
      })
    }
    const slope = Math.atan2(rise, W / 2),
      length = Math.hypot(W / 2, rise) + 0.46
    for (const s of [-1, 1]) {
      const rows = Math.ceil(length / 1.08),
        cols = Math.ceil(D / 1.19)
      for (let j = 0; j < rows; j++)
        for (let k = 0; k < cols; k++) {
          const along = ((j + 0.5) * length) / rows
          part(
            s * along * cos(slope),
            H + rise - along * sin(slope),
            ((k + 0.5) / cols - 0.5) * (D + 0.7),
            length / rows,
            (D + 0.7) / cols,
            0.17,
            tile,
            4,
            0,
            -s * slope,
          )
        }
      for (const side of [true, false]) {
        const width = side ? W : D,
          n = Math.ceil(width / 1.8),
          m = Math.ceil(H / 1.32)
        const place = (u, y, w, d, t, color, f) =>
          part(side ? u : (s * W) / 2, y, side ? (s * D) / 2 : u, w, d, t, color, f, side ? 0 : Math.PI / 2)
        for (let j = 0; j < m; j++)
          for (let k = 0; k < n; k++) {
            const u = ((k + 0.5) / n - 0.5) * width
            place(u, ((j + 0.5) * H) / m, width / n, 0.32, H / m, j ? face : 0x877e6a, j ? 2 : 7)
            if (j % 2 === 0) place(u, ((j + 1) * H) / m, width / n, 0.45, 0.17, oak, 1)
          }
        for (let k = 0; k <= n; k++)
          for (let j = 0; j < 3; j++)
            place((k / n - 0.5) * width, ((j + 0.5) * H) / 3, 0.18, 0.48, H / 3, oak, 1)
      }
      for (let j = 0; j < 8; j++)
        part(s * W * 0.25, H - 0.24, D * (j / 8 - 0.44), W * 0.5, 0.22, 0.21, oak, 1)
    }
    // Clay shards, chimney masonry and the snapped ends of rafters.
    for (let j = 0; j < 130; j++) {
      const u = r(-0.49, 0.49) * W,
        v = r(-0.48, 0.48) * D
      const y = H + rise * (1 - 2 * Math.abs(u / W))
      if (j % 4 === 0) part(u, y - 0.6, v, r(0.65, 2.2), 0.09, 0.13, oak, 1, r(-1, 1))
      else if (j % 3 === 0) part(u, y, v, r(0.23, 0.58), 0.24, 0.18, 0x8c6146, 7, r(-1, 1))
      else part(u, y + 0.08, v, 0.31, 0.37, 0.069, tile, 4, r(-1, 1))
    }
    const geo = new T.BoxGeometry()
    if (h.crushed) {
      // Chip the same corner on all three faces so fractured tiles stay closed.
      const v = geo.attributes.position
      for (let i = 0; i < v.count; i++) {
        const x = v.getX(i),
          y = v.getY(i),
          z = v.getZ(i)
        v.setXYZ(i, x * (0.92 + 0.17 * z + 0.09 * y), y * (0.83 + 0.22 * x), z * (0.86 - 0.23 * x + 0.13 * y))
      }
      geo.computeVertexNormals()
    }
    const finish = new T.InstancedBufferAttribute(new Float32Array(pieces.length * 2), 2)
    geo.setAttribute('finish', finish)
    const mesh = (this.mesh = new T.InstancedMesh(geo, g.w.mat, pieces.length))
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    g.w.scene.add(mesh)
    for (const [i, p] of pieces.entries()) {
      mesh.setColorAt(i, new T.Color(p.color).multiplyScalar(r(0.69, 1.04)))
      finish.setXY(i, p.finish, 1)
      p.o.updateMatrix()
      mesh.setMatrixAt(i, p.o.matrix)
    }
  }
  update(dt) {
    if (this.settled) return
    this.age += dt
    let active = 0
    for (const [i, b] of this.pieces.entries()) {
      if (b.landed) continue
      active++
      if (this.age < b.delay) continue
      if (!b.started) {
        b.started = true
        if (i % 14 === 0) this.game.effects.emit(b.o.position, 'dust', 2, 4.15, vec(b.dir.x, 0.36, b.dir.z))
      }
      const { o, dir, spin } = b,
        p = o.position
      dir.y -= 20 * dt
      p.addScaledVector(dir, dt)
      o.rotation.x += spin.x * dt
      o.rotation.y += spin.y * dt
      o.rotation.z += spin.z * dt
      const ground = fieldHeight(p.x, p.z) + b.bed + o.scale.y * 0.39
      if (p.y <= ground && dir.y < 0) {
        p.y = ground
        if (dir.y < -6 && i % 8 === 0) this.game.effects.emit(p, 'dust', 3, 3.4, vec(dir.x, 1, dir.z))
        dir.multiplyScalar(0.38)
        dir.y *= -0.54
        spin.multiplyScalar(0.35)
        if (dir.y < 1.25) {
          // Lay broad panels on their thin side and topple tall posts.
          const upright = o.scale.y > o.scale.x && o.scale.y > o.scale.z
          o.rotation.x = b.tilt + (o.scale.z < o.scale.y && !upright ? Math.PI / 2 : 0)
          o.rotation.z = -b.tilt * 0.8 + (upright ? Math.PI / 2 : 0)
          p.y = ground - 0.39 * o.scale.y + 0.42 * Math.min(o.scale.x, o.scale.y, o.scale.z)
          if (this.house.crushed) {
            // Flatten broad fragments into the tread and keep the centre path walkable.
            const thin = Math.min(o.scale.x, o.scale.y, o.scale.z)
            p.y = fieldHeight(p.x, p.z) + 0.34 * thin + b.bed * 0.5
            o.rotation.y += b.tilt * 1.6
          }
          b.landed = true
        }
      }
      o.updateMatrix()
      this.mesh.setMatrixAt(i, o.matrix)
    }
    this.mesh.instanceMatrix.needsUpdate = true
    if (!active) {
      this.settled = true
      this.mesh.computeBoundingSphere()
      this.mesh.frustumCulled = true
      this.pieces.length = 0
    }
  }
  dispose() {
    this.restore()
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.dispose()
  }
}
