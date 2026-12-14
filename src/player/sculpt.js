import * as T from 'three'
import { vec, TAU, sin, cos } from '../core/math.js'

// Horizontal sections specify elevation, half width, half depth, forward offset.
// Extra coordinates shape the garment pleats and asymmetric fabric creases.
export function loft(rows, n = 28, pleats = 0, modifier = null) {
  const pos = [],
    uv = [],
    indices = [],
    tints = []
  for (let j = 0; j < rows.length; j++) {
    const [y, w, d, z = 0, fold = 0, bias = 0] = rows[j]
    for (let i = 0; i <= n; i++) {
      const f = i / n,
        a = TAU * (f - 0.5),
        pleat = sin(a * pleats + bias) + 0.38 * sin(a * pleats * 2 + 0.5 + bias)
      const r = 1 + fold * pleat
      const v = vec(sin(a) * w * r, y, z - cos(a) * d * r)
      const ao = modifier?.(v, a, j, f) ?? 1
      pos.push(v.x, v.y, v.z)
      uv.push(f, j / (rows.length - 1))
      tints.push(ao, ao, ao)
      const k = j * (n + 1) + i
      if (i * j) indices.push(k - n - 2, k - 1, k, k - n - 2, k, k - n - 1)
    }
  }
  const g = geometry(pos, indices, uv)
  g.setAttribute('color', new T.Float32BufferAttribute(tints, 3))
  const norm = g.attributes.normal
  for (let j = 0; j < rows.length; j++) {
    const l = j * (n + 1),
      r = l + n
    const v = vec().fromBufferAttribute(norm, l).add(vec().fromBufferAttribute(norm, r)).normalize()
    norm.setXYZ(l, v.x, v.y, v.z)
    norm.setXYZ(r, v.x, v.y, v.z)
  }
  return g
}
export function geometry(pos, indices, uv) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
const sphere = new T.SphereGeometry(1, 12, 8)
const smallSphere = new T.SphereGeometry(1, 6, 4)
export class Sculpt {
  constructor(distant = false) {
    this.distant = distant
  }
  pos = []
  idx = []
  uv = []
  colors = []
  joints = []
  joint = 0
  add(g, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, face = false) {
    const v = vec(),
      off = this.pos.length / 3
    const rot = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz))
    const c = new T.Color(color)
    const { position: p, uv, color: t } = g.attributes
    for (let j = 0; j < p.count; j++) {
      v.fromBufferAttribute(p, j)
      v.x *= sx
      v.y *= sy
      v.z *= sz
      v.applyQuaternion(rot)
      this.pos.push(v.x + x, v.y + y, v.z + z)
      if (face) this.uv.push(uv.getX(j), uv.getY(j))
      else this.uv.push(-1, -1)
      this.colors.push(c.r * (t?.getX(j) ?? 1), c.g * (t?.getY(j) ?? 1), c.b * (t?.getZ(j) ?? 1))
      this.joints.push(this.joint)
    }
    for (const k of g.index.array) this.idx.push(off + k)
  }
  oval(c, ...args) {
    if (this.distant && Math.max(...args.slice(3, 6)) < 0.014) return
    this.add(this.distant ? smallSphere : sphere, c, ...args)
  }
  line(c, r, points, segments = 9) {
    if (this.distant) {
      if (r < 0.008) return
      segments = 3
    }
    this.add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => vec(...p))), segments, r, 5), c)
  }
  build() {
    const g = geometry(this.pos, this.idx, this.uv)
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('joint', new T.Float32BufferAttribute(this.joints, 1))
    return g
  }
}
