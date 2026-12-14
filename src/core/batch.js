import * as T from 'three'
import { vec, cos, sin, hypot, floor } from './math.js'
import { period } from '../materials/surfaces.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

function gable() {
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [-0.5, 0, 0.5, 0.5, 0, 0.5, 0, 1, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5, 0, 1, -0.5],
      3,
    ),
  )
  g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1, 0, 0, 1, 0, 0.5, 1], 2))
  g.computeVertexNormals()
  return g
}
const shapes = {
  box: new T.BoxGeometry(),
  round: new RoundedBoxGeometry(1, 1, 1, 1, 0.07),
  tube: new T.CylinderGeometry(0.5, 0.5, 1, 12),
  rod: new T.CylinderGeometry(0.5, 0.5, 1, 6),
  sphere: mergeVertices(new T.IcosahedronGeometry(0.5, 1), 1e-6),
  rock: new T.DodecahedronGeometry(0.5, 0),
  cone: new T.ConeGeometry(0.5, 1, 8),
  taper: new T.CylinderGeometry(0.38, 0.5, 1, 10),
  gable: gable(),
  wheel: new T.TorusGeometry(0.465, 0.035, 6, 20),
}
const mat = new T.Matrix4(),
  q = new T.Quaternion(),
  euler = new T.Euler(),
  p = vec(),
  scale = vec(),
  col = new T.Color()
const up = vec(0, 1, 0),
  dv = vec()
const strides = 21

// Each record is a component transform, linear tint and surface descriptor.
// Cell-sorted records stay in CPU memory. Only the visible LOD ranges upload.
export class Batch {
  constructor(parent, material, spatial = false) {
    this.spatial = spatial
    this.frustum = new T.Frustum()
    this.parent = parent
    this.material = material
    this.packs = new Map()
    this.flowers = []
    this.count = 0
  }
  add(shape, x, y, z, w, h, d, color, s = 0, yaw = 0, rx = 0, rz = 0, level = 0, rotation = null) {
    if (!rotation) q.setFromEuler(euler.set(rx, yaw, rz, 'YXZ'))
    mat.compose(p.set(x, y, z), rotation || q, scale.set(w, h, d))
    const key = shape + level
    this.order?.push(key)
    if (!this.packs.has(key)) this.packs.set(key, { shape, level, cells: new Map(), size: 0 })
    const pack = this.packs.get(key)
    const cx = floor(x / 18),
      cz = floor(z / 18),
      id = level || this.spatial ? cx * 10000 + cz : 0
    let cell = pack.cells.get(id)
    if (!cell) pack.cells.set(id, (cell = { x: cx * 18 + 9, z: cz * 18 + 9, values: [] }))
    // Include the full extent of long roads, cables and wall segments.
    if (!cell.bounds) cell.bounds = new T.Box3()
    const ext = hypot(w, h, d) * 0.5
    cell.bounds.expandByPoint(p.set(x - ext, y - ext, z - ext))
    cell.bounds.expandByPoint(p.set(x + ext, y + ext, z + ext))
    const a = cell.values
    // A house contributes contiguous runs to each spatial cell and detail level.
    if (this.building) {
      let span = this.building.get(cell)
      if (!span) this.building.set(cell, (span = { offset: (a.length / strides) * 16, length: 0 }))
      span.length += 16
    }
    mat.toArray(a, a.length)
    col.set(color).toArray(a, a.length)
    a.push(s, period(s))
    pack.size++
    this.count++
  }
  frame(x = 0, z = 0, yaw = 0, y = 0) {
    const batch = this,
      c = cos(yaw),
      s = sin(yaw),
      rot = new T.Quaternion().setFromAxisAngle(up, yaw)
    const point = (a, b) => [x + a * c + b * s, z - a * s + b * c]
    const part = (shape, a, b, f, w, h, d, color, kind = 0, level = 0, rx = 0, rz = 0, ry = 0) => {
      batch.add(
        shape,
        x + a * c + f * s,
        y + b,
        z - a * s + f * c,
        w,
        h,
        d,
        color,
        kind,
        yaw + ry,
        rx,
        rz,
        level,
      )
    }
    const box = (...a) => part('box', ...a)
    const beam = (a, b, f, A, B, F, width, color, kind = 1, level = 1, shape = 'box', depth = width) => {
      dv.set(A - a, B - b, F - f)
      const h = dv.length(),
        xx = (a + A) / 2,
        zz = (f + F) / 2
      q.setFromUnitVectors(up, dv.normalize()).premultiply(rot)
      batch.add(
        shape,
        x + xx * c + zz * s,
        y + (b + B) / 2,
        z - xx * s + zz * c,
        width,
        h,
        depth,
        color,
        kind,
        0,
        0,
        0,
        level,
        q,
      )
    }
    const flower = (u, h, v, size, color, kind = 0) => {
      const [px, pz] = point(u, v)
      batch.flowers.push([px, y + h, pz, size, color, kind])
    }
    return { point, part, box, beam, yaw, x, z, flower }
  }
  finish() {
    for (const pack of this.packs.values()) {
      const { shape, size, level, cells } = pack
      const geo = shapes[shape].clone(),
        m = new T.InstancedMesh(geo, this.material, size)
      m.name = shape + ' • LOD ' + level
      m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(size * 3), 3)
      const finish = new T.InstancedBufferAttribute(new Float32Array(size * 2), 2)
      geo.setAttribute('finish', finish)
      m.castShadow = level < 3
      m.receiveShadow = true
      m.frustumCulled = false
      this.parent.add(m)
      pack.mesh = m
      for (const cell of cells.values()) {
        const n = cell.values.length / strides
        cell.matrices = new Float32Array(n * 16)
        cell.colors = new Float32Array(n * 3)
        cell.finishes = new Float32Array(n * 2)
        for (let j = 0; j < n; j++) {
          const start = j * strides
          for (let k = 0; k < 16; k++) cell.matrices[j * 16 + k] = cell.values[start + k]
          for (let k = 0; k < 3; k++) cell.colors[j * 3 + k] = cell.values[start + k + 16]
          for (let k = 0; k < 2; k++) cell.finishes[j * 2 + k] = cell.values[start + k + 19]
        }
        cell.bounds.expandByScalar(10)
        cell.values = null
      }
    }
    this.update(0, 0, 0, 1, true)
    for (const p of this.packs.values())
      if (!p.level && !this.spatial) {
        p.cells.clear()
        p.mesh.computeBoundingSphere()
        p.mesh.frustumCulled = true
      }
  }
  update(x, y, z, quality, force = false, camera = null) {
    // Keep a guard band around the actual frustum. Between rebuilds the
    // eye can travel eight metres and turn up to seven degrees.
    const sameFrustum = camera
      ? this.last?.rotation &&
        this.last.rotation.angleTo(camera.quaternion) < 0.12 &&
        Math.abs(camera.fov - this.last.fov) < 2 &&
        this.last.aspect === camera.aspect
      : !this.last?.rotation
    if (
      !force &&
      this.last &&
      quality === this.last.q &&
      sameFrustum &&
      hypot(x - this.last.x, z - this.last.z, y - this.last.y) < 8
    )
      return
    const invalidate = force || !this.last
    this.last = {
      x,
      y,
      z,
      q: quality,
      rotation: camera?.quaternion.clone(),
      fov: camera?.fov,
      aspect: camera?.aspect,
    }
    // Keep the reflected view in the batch when the main camera looks
    // down into the canal and buildings leave the direct field of view.
    const mirror = camera && this.mirror?.active(x, y, z, quality) ? this.mirror : null
    if (camera) {
      camera.updateMatrixWorld()
      mat.copy(camera.projectionMatrix)
      for (const i of [0, 5]) {
        const theta = Math.atan(1 / mat.elements[i])
        mat.elements[i] = 1 / Math.tan(Math.min(1.566, theta + 0.17))
      }
      this.frustum.setFromProjectionMatrix(mat.multiply(camera.matrixWorldInverse))
      if (mirror) mirror.frustum.setFromProjectionMatrix(mat.multiply(mirror.flip))
    }
    // Distance to a cell includes a 14 m guard band. Avoid sending the
    // smallest pins and stitches several blocks past their visible scale.
    const ranges = quality === 2 ? [Infinity, 196, 53, 23] : [Infinity, 215, 61, 34],
      factor = [0.62, 0.83, 1, 1.36, 1.68][quality]
    for (const { mesh: m, level, cells } of this.packs.values()) {
      if (!force && !level && !this.spatial) continue
      const { instanceMatrix: matrix, instanceColor: color } = m,
        finish = m.geometry.attributes.finish
      let n = 0,
        first = Infinity,
        end = 0
      for (const cell of cells.values()) {
        const previous = cell.offset
        cell.offset = -1
        if (hypot(cell.x - x, cell.z - z, Math.max(0, y - 18)) > ranges[level] * factor + 14) continue
        if (camera && !this.frustum.intersectsBox(cell.bounds) && !mirror?.frustum.intersectsBox(cell.bounds))
          continue
        // Retained runs already occupy the right GPU and CPU slots. A
        // collapse or rebuild invalidates the whole cache via batch.last.
        cell.offset = n
        if (!invalidate && previous === n) {
          n += cell.matrices.length / 16
          continue
        }
        first = Math.min(first, n)
        matrix.array.set(cell.matrices, n * 16)
        color.array.set(cell.colors, n * 3)
        finish.array.set(cell.finishes, n * 2)
        n += cell.matrices.length / 16
        end = n
      }
      m.count = n
      m.visible = n > 0
      if (!end) continue
      for (const attr of [matrix, color, finish]) {
        // Unconsumed ranges can survive a skipped draw or multiple camera
        // updates before rendering. Merge them instead of discarding them.
        let start = first * attr.itemSize,
          stop = end * attr.itemSize
        for (const range of attr.updateRanges) {
          start = Math.min(start, range.start)
          stop = Math.max(stop, range.start + range.count)
        }
        attr.clearUpdateRanges()
        attr.addUpdateRange(start, stop - start)
        attr.needsUpdate = true
      }
    }
  }
}
