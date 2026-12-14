import * as T from 'three'
export const PI = Math.PI,
  TAU = PI * 2,
  { sin, cos, hypot, abs, min, max, floor, atan2 } = Math
export const { clamp, lerp, smoothstep, damp } = T.MathUtils
export const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
let seed = 845
export function rnd(a = 0, b = 1) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return a + ((b - a) * seed) / 4294967296
}
export const pick = (a) => a[floor(rnd(0, a.length))]
export const tint = (c, s) => new T.Color(c).multiplyScalar(s).getHex()
export function canvas(w, h = w) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return el.getContext('2d')
}
export function texture(ctx, srgb = true) {
  const t = new T.CanvasTexture(ctx.canvas)
  if (srgb) t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export function mesh(parent, g, m, x = 0, y = 0, z = 0) {
  const a = new T.Mesh(g, m)
  a.position.set(x, y, z)
  parent.add(a)
  return a
}
// Local streams keep procedural assets independent of district placement.
export function seeded(seed) {
  return (a = 0, b = 1) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return a + ((b - a) * seed) / 4294967296
  }
}
