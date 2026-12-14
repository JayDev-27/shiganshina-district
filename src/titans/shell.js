import { Matrix4, Quaternion } from 'three'
import { vec, clamp } from '../core/math.js'

// Each pool slot keeps its ten grapple groups. The Colossus additionally
// resolves the individual muscle masses in each joint's moving local frame.
export function fitShell(t) {
  const { torso, head, limbs } = t.rig
  const add = (index, bone, y, z, xr, yr, zr, x = 0) => {
    const group = t.boxes[index]
    ;(group.parts ??= []).push({
      bone,
      owner: t,
      group,
      center: vec(x, y, z),
      size: vec(xr, yr, zr),
      inv: new Matrix4(),
      pos: vec(),
      r: vec(),
      get on() {
        return group.on
      },
    })
  }
  add(0, torso, 0.025, 0.008, 0.199, 0.185, 0.161)
  add(0, torso, 0.228, 0, 0.192, 0.205, 0.183)
  add(0, torso, 0.453, -0.012, 0.279, 0.17, 0.203)
  add(0, torso, 0.576, 0.01, 0.173, 0.103, 0.146)
  add(0, torso, 0.655, -0.002, 0.104, 0.122, 0.103)
  add(1, head, 0.02, -0.004, 0.143, 0.173, 0.153)
  add(1, head, -0.066, -0.038, 0.126, 0.112, 0.124)
  limbs.forEach(({ foot, leg, calf, arm, fore, wrist, fingers, side }, i) => {
    add(2 + i, foot, -0.017, -0.057, 0.077, 0.052, 0.133)
    add(2 + i, foot, -0.03, -0.157, 0.076, 0.034, 0.056)
    add(2 + i, foot, 0.013, -0.007, 0.061, 0.077, 0.08)
    add(2 + i, foot, -0.031, -0.169, 0.023, 0.029, 0.044, -side * 0.054)
    add(4 + i, leg, -0.129, 0.009, 0.137, 0.235, 0.15)
    add(4 + i, leg, -0.321, 0, 0.111, 0.169, 0.127)
    add(4 + i, calf, -0.136, 0.012, 0.099, 0.205, 0.113)
    add(4 + i, calf, -0.309, 0.006, 0.069, 0.154, 0.077)
    add(6 + i, arm, -0.053, 0, 0.132, 0.155, 0.125, side * 0.01)
    add(6 + i, arm, -0.213, 0, 0.094, 0.174, 0.106)
    add(8 + i, fore, -0.096, 0, 0.087, 0.155, 0.084)
    add(8 + i, fore, -0.224, 0, 0.062, 0.124, 0.059)
    add(8 + i, wrist, -0.061, 0, 0.065, 0.098, 0.046)
    add(8 + i, fingers, -0.047, -0.016, 0.065, 0.072, 0.042)
  })
}
const point = vec(),
  outward = vec(),
  direction = vec(),
  correction = new Quaternion()
// Resolve the palm, knuckles and lower forearm against the torso ellipsoids
// in shoulder space. Rotate the chain as a unit to preserve the elbow bend.
export function clearHands(t) {
  for (let i = 0; i < 2; i++) {
    const { arm, fore, wrist, fingers, side } = t.rig.limbs[i]
    fore.updateMatrix()
    wrist.updateMatrix()
    fingers.updateMatrix()
    for (let step = 0; step < 5; step++) {
      arm.updateMatrix()
      let depth = 0
      for (const probe of t.boxes[8 + i].parts) {
        point.copy(probe.center)
        if (probe.bone === fingers) point.applyMatrix4(fingers.matrix)
        if (probe.bone !== fore) point.applyMatrix4(wrist.matrix)
        point.applyMatrix4(fore.matrix).applyMatrix4(arm.matrix)
        for (const { center, size } of t.boxes[0].parts) {
          const pad = probe.bone === fore ? 0.075 : 0.081
          const x = (point.x - center.x) / (size.x + pad)
          const y = (point.y - center.y) / (size.y + pad)
          const z = (point.z - center.z) / (size.z + pad)
          const d = x * x + y * y + z * z
          if (d >= 1 || depth >= 1 - d) continue
          depth = 1 - d
          direction.copy(point).sub(arm.position)
          outward.set(side * Math.max(0.6, x * side), y * 0.45, z).normalize()
        }
      }
      if (!depth) break
      outward
        .multiplyScalar(depth * 0.26)
        .add(direction)
        .normalize()
      correction.setFromUnitVectors(direction.normalize(), outward)
      arm.quaternion.premultiply(correction)
    }
  }
  t.rig.limbs[0].fore.localToWorld(t.hand.set(0, t.attack === 'cast' && t.wind ? -0.452 : -0.34, 0))
}

export function syncShell(t) {
  let lastBone
  for (const b of t.boxes) {
    b.on = t.live
    for (const p of b.parts) {
      // Several adjacent contact volumes share one moving bone.
      if (lastBone !== p.bone) p.bone.updateWorldMatrix(true, false)
      lastBone = p.bone
      const m = p.bone.matrixWorld
      p.pos.copy(p.center).applyMatrix4(m)
      p.r.setFromMatrixScale(m).multiply(p.size)
      p.inv.copy(m).invert()
      const a = p.inv.elements
      for (let j = 0; j < 12; j += 4) {
        a[j] /= p.size.x
        a[j + 1] /= p.size.y
        a[j + 2] /= p.size.z
      }
      p.span = Math.max(p.r.x, p.r.y, p.r.z) * 1.28
    }
  }
}
const u = vec(),
  v = vec(),
  n = vec()
function local(p, from, pad) {
  const a = p.inv.elements
  const x = from.x - p.pos.x,
    y = from.y - p.pos.y,
    z = from.z - p.pos.z
  const sx = p.r.x / (p.r.x + pad),
    sy = p.r.y / (p.r.y + pad),
    sz = p.r.z / (p.r.z + pad)
  u.set(
    (a[0] * x + a[4] * y + a[8] * z) * sx,
    (a[1] * x + a[5] * y + a[9] * z) * sy,
    (a[2] * x + a[6] * y + a[10] * z) * sz,
  )
  v.set(a[4] * sx, a[5] * sy, a[6] * sz)
}
// Closest point on the vertical capsule axis in unit ellipsoid space.
// Project along the surface normal, with a sideways exit under a planted foot.
export function separate(p, feet, r, h, floor) {
  if (feet.distanceToSquared(p.pos) > (p.span + h) ** 2) return 0
  local(p, feet, r + 0.13)
  const y = clamp(-u.dot(v) / v.lengthSq(), r, h - r)
  u.addScaledVector(v, y)
  const length = u.length()
  if (length >= 0.99999) return 0
  const a = p.inv.elements
  const x = (u.x * p.r.x) / (p.r.x + r + 0.13),
    b = (u.y * p.r.y) / (p.r.y + r + 0.13),
    z = (u.z * p.r.z) / (p.r.z + r + 0.13)
  n.set(a[0] * x + a[1] * b + a[2] * z, a[4] * x + a[5] * b + a[6] * z, a[8] * x + a[9] * b + a[10] * z)
  if (n.y < 0 && feet.y < floor + 0.4) n.y = 0
  const slope = n.length()
  if (slope < 1e-6) n.set(1, 0, 0)
  else n.divideScalar(slope)
  feet.addScaledVector(
    n,
    slope < 1e-6 ? p.r.x + 0.46 : Math.min(p.span, ((1 - length) * length) / slope + 0.001),
  )
  return n.y > 0.62 ? 1 : n.y < -0.62 ? -1 : 0
}
export function intercept(p, start, d, pad) {
  local(p, start, pad)
  const a = p.inv.elements
  v.set(
    ((a[0] * d.x + a[4] * d.y + a[8] * d.z) * p.r.x) / (p.r.x + pad),
    ((a[1] * d.x + a[5] * d.y + a[9] * d.z) * p.r.y) / (p.r.y + pad),
    ((a[2] * d.x + a[6] * d.y + a[10] * d.z) * p.r.z) / (p.r.z + pad),
  )
  const b = u.dot(v),
    c = u.lengthSq() - 1,
    k = v.lengthSq()
  if (c <= 0) return 0
  if (b >= 0 || b * b < k * c) return Infinity
  return (-b - Math.sqrt(b * b - k * c)) / k
}
