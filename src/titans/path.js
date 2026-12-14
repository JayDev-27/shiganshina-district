import { abs, clamp, hypot, vec } from '../core/math.js'
import { fieldHeight } from '../world/layout.js'
export function blocked(ph, x, z, r, height, breakable) {
  const y = fieldHeight(x, z)
  for (const b of ph.nearby(x, z)) {
    if (!b.on || b.top < y + 0.42 || b.base >= y + height || (breakable && b.tag === 'fragile')) continue
    const dx = x - b.x,
      dz = z - b.z
    const u = Math.max(0, abs(dx * b.c - dz * b.s) - b.a),
      v = Math.max(0, abs(dx * b.s + dz * b.c) - b.b)
    if (u * u + v * v < r * r) return true
  }
  return false
}
// Budgeted A* with an admissible Euclidean heuristic and a best-effort frontier
// for moving targets, rooftops and places too narrow for this size class.
export function path(ph, t, to) {
  const stride = 2,
    origin = t.pos,
    seen = new Map(),
    open = [],
    route = []
  const test = (x, z) => blocked(ph, x, z, t.radius, t.h, t.type >= 2 && t.type !== 3)
  function visit(i, j, g, parent) {
    const x = origin.x + i * stride,
      z = origin.z + j * stride,
      k = i * 10000 + j
    if (seen.has(k) && seen.get(k) <= g) return
    seen.set(k, g)
    if (g && test(x, z)) return
    const h = hypot(to.x - x, to.z - z) / stride
    open.push({ i, j, g, h, f: g + h, parent, x, z })
  }
  visit(0, 0, 0, null)
  let best = open[0]
  for (let n = 0; n < 500 && open.length; n++) {
    let k = 0
    for (let i = 1; i < open.length; i++) if (open[i].f < open[k].f) k = i
    const node = open[k]
    open[k] = open.at(-1)
    open.pop()
    if (node.h < best.h) best = node
    if (node.h < 1.1) break
    for (const [i, j] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ]) {
      if (i * j && test(node.x + i, node.z + j)) continue
      visit(node.i + i, node.j + j, node.g + (i * j ? Math.SQRT2 : 1), node)
    }
  }
  while (best.parent) {
    route.push(vec(best.x, 0, best.z))
    best = best.parent
  }
  return route.reverse()
}
