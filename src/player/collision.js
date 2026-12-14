import { canalBed, inCanal } from '../world/hydraulics.js'
import { intercept, separate } from '../titans/shell.js'
import { grove } from '../world/groves.js'
import { abs, min, max, cos, sin, floor, hypot, clamp, vec } from '../core/math.js'
import { stairs as st, lift, fieldHeight, north, radius, R } from '../world/layout.js'
const H = 1.79,
  rad = 0.32,
  unit = 10
const key = (x, z) => floor(x / unit) * 10000 + floor(z / unit)
const bank = (x, z) =>
  (abs(z - north) <= 5.12 && abs(x) < R + 5) || (z >= north && abs(radius(x, z) - R) <= 5.15)
// Roof coordinates use the same local X (across the ridge) as Batch.frame.
// top remains a conservative bound for spatial queries and tall obstacles.
export function surfaceY(b, x) {
  return b.pitch ? b.top - b.pitch * max(0, abs(x) - b.flat) : b.top
}

export class Collision {
  dynamic = []
  wild = new Map()
  nearby(x, z) {
    const local = this.grid.get(key(x, z)) || []
    if (abs(x) < 714 && z > -679 && z < 697) return local
    const i = floor(x / 96),
      j = floor(z / 96),
      id = i + '/' + j
    if (!this.wild.has(id)) {
      if (this.wild.size >= 12) this.wild.clear()
      this.wild.set(id, grove(i, j))
    }
    return local.length ? local.concat(this.wild.get(id)) : this.wild.get(id)
  }
  grid = new Map()
  list = []
  liftY = 0
  add(x, z, w, d, top, angle = 0, base = -1, tag = '') {
    const c = cos(angle),
      s = sin(angle),
      a = w / 2,
      b = d / 2
    const obj = { x, z, a, b, top, base, c, s, tag, on: true }
    const u = abs(a * c) + abs(b * s) + 1,
      v = abs(a * s) + abs(b * c) + 1
    for (let i = floor((x - u) / unit); i <= floor((x + u) / unit); i++)
      for (let j = floor((z - v) / unit); j <= floor((z + v) / unit); j++) {
        const id = i * 10000 + j
        if (!this.grid.has(id)) this.grid.set(id, [])
        this.grid.get(id).push(obj)
      }
    this.list.push(obj)
    return obj
  }
  addRoof(x, z, width, depth, peak, pitch, angle, base, flat = 0) {
    const b = this.add(x, z, width, depth, peak, angle, base, 'roof')
    b.pitch = pitch
    b.flat = flat
    return b
  }
  ground(x, z, y, support) {
    if (support) support.object = null
    let v = inCanal(x, z) ? canalBed : fieldHeight(x, z)
    if (y >= 49.5 && bank(x, z)) v = 50
    if (abs(z - st.z) < 2.12 && x >= st.start - 0.4 && x < st.end + 2.2) {
      const h = clamp(Math.ceil((x - st.start) / 0.344) * 0.2, 0, 50)
      if (y >= h - 0.48) v = h
    }
    if (abs(z - lift.z) < 2.08 && abs(x - lift.x) < 2.06 && y >= this.liftY - 0.5) v = this.liftY
    for (const b of this.grid.get(key(x, z)) || []) {
      if (!b.on || b.top <= v || b.base > y + 0.36) continue
      const dx = x - b.x,
        dz = z - b.z,
        u = dx * b.c - dz * b.s
      if (abs(u) >= b.a + 0.045 || abs(dx * b.s + dz * b.c) >= b.b + 0.045) continue
      const top = surfaceY(b, u)
      if (top > v && top <= y + 0.36) {
        v = top
        if (support) support.object = b
      }
    }
    return v
  }
  // Integrate in substeps. Reject overhead surfaces and slide along the
  // closest edge in each box's local frame, including rotated street fronts.
  move(p, dx, dy, dz) {
    const n = max(1, Math.ceil(hypot(dx, dy, dz) / 0.13))
    const giant = this.dynamic.find((b) => b.parts && b.on)?.owner
    const support = {}
    // Keep downhill strides attached at substep scale, even on low frame rates.
    let onRoof = dy <= 0 && abs(p.y - this.ground(p.x, p.z, p.y, support)) < 0.001 && support.object?.pitch
    let hit = false,
      ceiling = false
    for (let k = 0; k < n; k++) {
      p.x += dx / n
      p.z += dz / n
      const prev = p.y
      p.y += dy / n
      const local = this.nearby(p.x, p.z),
        nearby = this.dynamic.length ? local.concat(this.dynamic) : local
      const massive = giant && Math.abs(giant.pos.x - p.x) < 54 && Math.abs(giant.pos.z - p.z) < 54
      const floorY = massive ? fieldHeight(p.x, p.z) : 0
      for (let pass = 0; pass < (massive ? 5 : 2); pass++)
        for (const b of nearby) {
          if (b.parts) {
            if (b.on && massive)
              for (const part of b.parts) {
                const support = separate(part, p, rad, H, floorY)
                if (support > 0) hit = true
                if (support < 0) ceiling = true
              }
            continue
          }
          if (!b.on || b.base >= p.y + H || b.top <= prev + (b.owner ? 0.04 : 0.36)) continue
          const x = (p.x - b.x) * b.c - (p.z - b.z) * b.s,
            z = (p.x - b.x) * b.s + (p.z - b.z) * b.c
          if (abs(x) > b.a + rad || abs(z) > b.b + rad) continue
          if (b.pitch && surfaceY(b, x) <= prev + 0.36) continue
          let u = x - clamp(x, -b.a, b.a),
            v = z - clamp(z, -b.b, b.b),
            r = hypot(u, v)
          if (r >= rad) continue
          if (prev + H <= b.base + 0.001 && dy > 0) {
            p.y = b.base - H
            ceiling = true
            continue
          }
          if (!r) {
            if (b.a - abs(x) < b.b - abs(z)) u = (x < 0 ? -1 : 1) * (b.a - abs(x) + rad)
            else v = (z < 0 ? -1 : 1) * (b.b - abs(z) + rad)
          } else {
            const m = rad / r - 1
            u *= m
            v *= m
          }
          p.x += u * b.c + v * b.s
          p.z += v * b.c - u * b.s
        }
      let g = this.ground(p.x, p.z, prev, support)
      for (const b of this.dynamic) {
        if (
          b.on &&
          !b.parts &&
          prev >= b.top - 0.04 &&
          abs((p.x - b.x) * b.c - (p.z - b.z) * b.s) < b.a + rad &&
          abs((p.x - b.x) * b.s + (p.z - b.z) * b.c) < b.b + rad
        )
          g = max(g, b.top)
      }
      if (p.y <= g + 0.0001 || (onRoof && support.object?.pitch && prev - g < 0.36)) {
        p.y = g
        hit = true
        onRoof = dy <= 0 && support.object?.pitch
      } else onRoof = false
    }
    return { hit, ceiling }
  }
  // Finite segment / expanded OBB, for camera, cable and interaction queries.
  ray(start, end, r = 0.13, result = null, ignore = null) {
    const d = vec().subVectors(end, start),
      len = d.length()
    if (!len) return 0
    d.divideScalar(len)
    let best = len
    const seen = new Set()
    for (let t = 0; t < best + 1.8; t += 1.8) {
      const u = min(t, best)
      const local = this.nearby(start.x + d.x * u, start.z + d.z * u)
      for (const b of !t && this.dynamic.length ? local.concat(this.dynamic) : local) {
        if (ignore && (ignore === b.owner || ignore === b || (ignore === true && b.owner))) continue
        if (!b.on || seen.has(b)) continue
        seen.add(b)
        if (b.parts) {
          for (const part of b.parts) {
            const near = intercept(part, start, d, r)
            if (near < best) {
              best = near
              if (result) result.object = part
            }
          }
          continue
        }
        const X = start.x - b.x,
          Z = start.z - b.z
        const x = X * b.c - Z * b.s,
          z = X * b.s + Z * b.c
        const vx = d.x * b.c - d.z * b.s || 1e-9,
          vz = d.x * b.s + d.z * b.c || 1e-9,
          vy = d.y || 1e-9
        const a = (-b.a - r - x) / vx,
          A = (b.a + r - x) / vx,
          l = (-b.b - r - z) / vz,
          L = (b.b + r - z) / vz
        const h = (b.base - r - start.y) / vy,
          H = (b.top + r - start.y) / vy
        let near = max(min(a, A), min(l, L), min(h, H)),
          far = min(max(a, A), max(l, L), max(h, H))
        if (near > far || far < 0 || near >= best) continue
        if (b.pitch) {
          // Clip the box interval against both roof planes. Expand along
          // each plane normal for a camera boom or a swept boulder.
          const limit = b.top + b.pitch * b.flat + r * Math.sqrt(1 + b.pitch ** 2)
          for (let side = -1; side <= 1; side += 2) {
            const slope = side * b.pitch
            const distance = limit - start.y - slope * x
            const speed = d.y + slope * (d.x * b.c - d.z * b.s)
            if (speed > 1e-10) far = min(far, distance / speed)
            else if (speed < -1e-10) near = max(near, distance / speed)
            else if (distance < 0) far = -Infinity
          }
        }
        if (near >= 0 && near <= far && near < best) {
          best = near
          if (result) result.object = b
        }
      }
    }
    return best
  }
}
