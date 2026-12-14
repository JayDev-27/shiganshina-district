import * as T from 'three'
import { loft } from '../player/sculpt.js'
import { sin, cos, lerp, clamp, smoothstep } from '../core/math.js'

export const hill = (x) => Math.exp(-x * x)
export const oval = (x, y, u, v, w, h) => hill((x - u) / w) * hill((y - v) / h)
// Hermite interpolation between anatomical landmarks. Evenly spaced rings make
// muscle insertions independent of the density of the landmark measurements.
export function section(points, y) {
  let j = 0
  while (j < points.length - 2 && points[j + 1][0] < y) j++
  const a = points[Math.max(0, j - 1)],
    b = points[j],
    c = points[j + 1],
    d = points[Math.min(j + 2, points.length - 1)]
  const span = c[0] - b[0],
    t = clamp((y - b[0]) / span, 0, 1)
  const out = [y]
  for (let k = 1; k < b.length; k++) {
    const m = ((c[k] - a[k]) * span) / (c[0] - a[0]),
      n = ((d[k] - b[k]) * span) / (d[0] - b[0])
    out.push(lerp(b[k], c[k], t * t * (3 - 2 * t)) + t * (1 - t) * ((1 - t) * m - t * n))
  }
  return out
}
function rings(points, n) {
  return Array.from({ length: n + 1 }, (_, i) => section(points, lerp(points[0][0], points.at(-1)[0], i / n)))
}
export function trunk(gut, build, heavy) {
  const shape = [
    [-0.1, 0.128, 0.106, 0.01],
    [0.05, 0.179, 0.13, 0.008],
    [0.14, 0.17, gut, 0],
    [0.217, 0.165, gut, -0.008],
    [0.28, 0.175, 0.13, -0.006],
    [0.35, 0.2, 0.143, 0],
    [0.408, 0.226, 0.151, 0.004],
    [0.46, 0.244, 0.144, 0.003],
    [0.508, 0.25, 0.127, 0.004],
    [0.539, 0.235, 0.114, 0.009],
    [0.574, 0.167, 0.102, 0.012],
    [0.611, 0.098, 0.088, 0.008],
    [0.66, 0.081, 0.081, -0.007],
    [0.728, 0.076, 0.08, -0.019],
  ]
  if (heavy) {
    // Continue the paired obliques down into a closed, smooth pelvic volume.
    shape.splice(
      0,
      2,
      [-0.155, 0.008, 0.01, 0.018],
      [-0.132, 0.089, 0.086, 0.018],
      [-0.08, 0.15, 0.127, 0.013],
      [-0.007, 0.186, 0.141, 0.007],
      [0.067, 0.184, 0.138, 0.003],
    )
    shape.splice(
      10,
      7,
      [0.46, 0.249, 0.163, 0.005],
      [0.512, 0.271, 0.147, 0.008],
      [0.55, 0.24, 0.141, 0.014],
      [0.595, 0.173, 0.132, 0.016],
      [0.638, 0.121, 0.114, 0.012],
      [0.69, 0.083, 0.094, -0.012],
      [0.754, 0.064, 0.071, -0.019],
    )
  }
  const m = build * (heavy ? 1.24 : 1)
  return loft(rings(shape, heavy ? 132 : 79), heavy ? 112 : 76, 0, (v, a) => {
    const x = Math.abs(v.x),
      y = v.y + 0.003 * sin(12 * v.x),
      front = cos(a) > 0,
      fx = sin(a)
    const bell = (u, b, w, h) => oval(x, y, u, b, w, h)
    let ao = 1
    if (front) {
      const border = 0.381 + 0.039 * (x / 0.22) ** 3 + 0.007 * hill(x / 0.035)
      const center = bell(0.0, 0.43, 0.011, 0.091)
      const pec = hill(((x - 0.101) / 0.108) ** 2) * hill(((y - 0.454) / 0.072) ** 2)
      const under = hill((y - border) / 0.009) * hill(((x - 0.107) / 0.108) ** 2)
      const collar = hill((y - 0.531 - 0.015 * sin(x * 13)) / 0.009) * hill(((x - 0.106) / 0.105) ** 2)
      let raised =
        0.033 * pec -
        0.012 * center -
        0.006 * under +
        0.007 * collar +
        0.013 * bell(0.214, 0.484, 0.058, 0.072)
      const seam = bell(0.004, 0.254, 0.008, 0.117)
      raised -= 0.005 * seam
      ao -= 0.19 * seam + 0.24 * under + 0.17 * center
      for (let i = 0; i < 3; i++) {
        const line = 0.345 - 0.064 * i - 0.009 * (x / 0.09) ** 2
        const pad = bell(0.045, line, 0.043, 0.033)
        const fold = bell(0.038, line - 0.034, 0.046, 0.005)
        raised += 0.016 * pad - 0.003 * fold
        ao -= 0.18 * fold
      }
      const groove = hill((x - 0.087 - 0.027 * (y - 0.27)) / 0.012) * hill((y - 0.247) / 0.117)
      raised -= 0.004 * groove
      ao -= 0.12 * groove
      for (let i = 0; i < 4; i++)
        raised += 0.007 * bell(0.148 - 0.008 * i, 0.38 - 0.035 * i - 0.6 * (x - 0.15), 0.047, 0.019)
      raised += 0.012 * bell(0.13, 0.217 + (x - 0.13) * 0.75, 0.052, 0.092)
      const neck = hill((x - 0.02 - (y - 0.56) * 0.285) / 0.014) * hill((y - 0.635) / 0.074)
      raised += 0.01 * neck + 0.007 * bell(0.0, 0.61, 0.022, 0.035)
      raised -= 0.008 * bell(0.003, 0.167, 0.008, 0.012)
      ao -= 0.35 * bell(0.003, 0.167, 0.009, 0.013)
      const clavicle = hill((y - 0.53 - 0.019 * hill((x - 0.153) / 0.097)) / 0.012)
      const tendon = hill((x - 0.167 - 0.69 * (y - 0.41)) / 0.021) * hill((y - 0.458) / 0.065)
      ao -= 0.12 * clavicle + 0.13 * tendon + 0.086 * hill((y - 0.397) / 0.021) * hill((x - 0.097) / 0.092)
      raised += 0.004 * clavicle - 0.005 * tendon
      if (heavy) {
        const crest = bell(0.111, 0.017 + 0.84 * x, 0.059, 0.019)
        const tendon = bell(0.084, -0.025 + 0.84 * x, 0.072, 0.009)
        raised += 0.012 * crest - 0.006 * tendon + 0.008 * bell(0.055, 0.143, 0.045, 0.032)
        ao -= 0.32 * tendon
      }
      v.z -= raised * m
    } else {
      const spine = bell(0, 0.372, 0.011, 0.247)
      const back = bell(0.092, 0.474, 0.096, 0.096) + 0.62 * bell(0.081, 0.33, 0.075, 0.19)
      const blades = bell(0.134, 0.409 + 0.47 * (x - 0.134), 0.063, 0.072)
      v.z += m * (0.023 * back + 0.017 * blades + 0.012 * bell(0.045, 0.54, 0.039, 0.125) - 0.018 * spine)
      ao -= 0.39 * spine + 0.11 * bell(0.118, 0.325, 0.061, 0.045)
    }
    v.x += Math.sign(fx) * 0.009 * hill((y - 0.376) / 0.081) * m * Math.abs(fx) ** 3
    return Math.max(0.54, ao - 0.14 * hill((y - 0.144) / 0.022) - 0.2 * hill((y - 0.672) / 0.065))
  })
}
// A single connected surface over the joints avoids detached ellipsoid muscles.
export function longBone(kind, L, side, mass) {
  const profiles = {
    arm: [
      [-1.095, 0.022, 0.024, 0],
      [-1, 0.052, 0.052, 0.012],
      [-0.84, 0.055, 0.057, 0.006],
      [-0.61, 0.067, 0.073, -0.002],
      [-0.39, 0.072, 0.08, 0],
      [-0.25, 0.079, 0.082, 0],
      [-0.087, 0.094, 0.094, 0.002],
      [0.093, 0.087, 0.083, 0.002],
      [0.211, 0.059, 0.056, 0.005],
      [0.26, 0.005, 0.005, 0.005],
    ],
    fore: [
      [-1.12, 0.03, 0.025, 0],
      [-1, 0.041, 0.034, 0],
      [-0.83, 0.042, 0.038, 0],
      [-0.62, 0.049, 0.049, 0],
      [-0.36, 0.064, 0.061, -0.004],
      [-0.19, 0.066, 0.062, 0.001],
      [-0.03, 0.054, 0.054, 0.004],
      [0.099, 0.037, 0.033, 0],
      [0.14, 0.001, 0.002, 0],
    ],
    leg: [
      [-1.088, 0.04, 0.034, 0],
      [-1, 0.064, 0.072, 0],
      [-0.91, 0.071, 0.074, 0],
      [-0.74, 0.078, 0.083, -0.003],
      [-0.51, 0.096, 0.105, 0.001],
      [-0.27, 0.105, 0.115, 0.008],
      [0, 0.104, 0.108, 0.009],
      [0.14, 0.059, 0.062, 0],
    ],
    calf: [
      [-1.07, 0.035, 0.044, 0],
      [-1, 0.045, 0.052, 0],
      [-0.85, 0.046, 0.047, 0.003],
      [-0.66, 0.052, 0.056, 0.008],
      [-0.43, 0.067, 0.078, 0.016],
      [-0.3, 0.076, 0.083, 0.013],
      [-0.19, 0.069, 0.075, 0.009],
      [-0.05, 0.061, 0.065, 0.004],
      [0.048, 0.06, 0.065, -0.002],
      [0.13, 0.004, 0.006, 0],
    ],
  }
  const dense = mass > 1.16
  const rows = rings(profiles[kind], dense ? 64 : 32).map(([u, x, z, b]) => [L * u, x * mass, z * mass, b])
  return loft(rows, dense ? 56 : 28, 0, (v, a) => {
    const t = -v.y / L,
      x = side * sin(a),
      f = cos(a),
      bell = (u, s) => hill((t - u) / s)
    let width = 1
    if (kind === 'arm') {
      width +=
        0.11 * bell(0.045 + 0.23 * x, 0.183) +
        0.127 * bell(0.55, 0.25) * Math.max(0, f) ** 3 +
        0.1 * bell(0.44, 0.36) * Math.max(0, -f) ** 3
      v.x += side * (0.013 * bell(0.068, 0.259) - 0.009 * bell(0.96, 0.23))
    } else if (kind === 'fore') {
      width += 0.092 * bell(0.28 + x * 0.12, 0.25) + 0.078 * bell(0.58, 0.37) * Math.cos(3 * a + 0.68 * t)
      v.x += side * 0.007 * bell(0.24, 0.22)
    } else if (kind === 'leg') {
      width +=
        0.113 * bell(0.64 + 0.13 * x, 0.29) * Math.max(0, f) + 0.15 * bell(0.976, 0.083) * Math.max(0, f) ** 4
      if (dense) {
        // Separate the broad heads of the quadriceps and the outer tendon.
        width += 0.088 * bell(0.39, 0.36) * hill((x - 0.48 + 0.37 * t) / 0.33) * Math.max(0, f)
        width -= 0.049 * bell(0.51, 0.37) * hill((x - 0.06 + 0.42 * t) / 0.117) * Math.max(0, f)
        width += 0.083 * bell(0.76, 0.15) * hill((x + 0.5) / 0.35)
        width += 0.08 * bell(0.02, 0.24)
      }
      v.x += side * 0.009 * bell(0.49, 0.33)
    } else {
      v.x -= side * 0.009 * bell(0.41, 0.155)
      width +=
        0.11 * bell(0.38 - 0.05 * x, 0.206) * Math.max(-f, 0) + 0.07 * bell(0.49, 0.4) * Math.max(f, 0) ** 6
    }
    v.x *= width
    v.z *= width
    return 0.98 - 0.14 * bell(0.976, 0.048) - 0.085 * bell(0.036, 0.044) - 0.05 * hill((x + 0.45) / 0.15)
  })
}
export function hand(side) {
  const rows = [
    [-0.122, 0.033, 0.015, -0.02],
    [-0.112, 0.049, 0.021, -0.014],
    [-0.089, 0.053, 0.028, -0.007],
    [-0.051, 0.049, 0.029, 0],
    [-0.014, 0.04, 0.029, 0],
    [0.01, 0.038, 0.03, 0],
  ]
  return loft(rings(rows, 14), 20, 0, (v, a) => {
    v.x += side * 0.006 * sin(-v.y * 26)
    if (cos(a) < 0) v.z += 0.0025 * cos(v.x * 244) * hill((v.y + 0.074) / 0.04)
    return 1
  })
}
export function finger(L, x, index, side) {
  const r = index === 0 ? 0.015 : 0.0125 - index * 0.00048
  const g = loft(
    rings(
      [
        [-1.01, 0.002, 0.002, 0],
        [-0.95, r * 0.81, r * 0.82, 0],
        [-0.7, r * 0.89, r * 0.9, 0],
        [-0.51, r * 0.85, r * 0.9, 0],
        [-0.4, r, r * 1.05, 0],
        [0, r * 1.08, r, 0],
        [0.09, r * 0.55, r * 0.57, 0],
      ],
      16,
    ),
    12,
    0,
    (v, a) => {
      const t = -v.y
      v.y *= L
      v.x += side * x * (1 + 0.19 * t)
      v.z -= 0.012 * t + 0.037 * t * t
      return 1 - 0.29 * hill((t - 0.45) / 0.035) - 0.2 * hill((t - 0.75) / 0.04)
    },
  )
  return g
}

// Follow the chest anatomy with paired cooling plates. Rifts change direction
// across each rib. Recompute the normals after beveling the crust.
export function basalt(g, skin, arm = false) {
  const { position: p, normal: n, color: c } = g.attributes
  const base = new T.Color(skin),
    ash = new T.Color(0xbd3029),
    edge = new T.Color(0x4c1220),
    heat = new T.Color().setRGB(2.33, 0.41, 0.046),
    tint = new T.Color()
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i)),
      y = p.getY(i),
      z = p.getZ(i)
    const weight = arm ? 0.98 : 1 - 0.6 * smoothstep(y, 0.627 + 0.15 * x, 0.745 + 0.15 * x)
    // Irregular fracture paths leave the muscle volumes readable at distance.
    const field = arm ? x + 0.4 * z + 0.08 * y : y - 0.51 * x + 0.17 * Math.abs(z)
    const bend = 0.007 * sin(92 * x + 26 * y) + 0.006 * cos(47 * y + 84 * z) + 0.003 * sin(y * 128 + x * 191)
    const seam = Math.abs(sin((field + bend) * (arm ? 34 : 32) + 0.51 * sin(53 * z + 12 * y)))
    const spine = arm ? 1 : smoothstep(x, 0.003, 0.03)
    const bevel = smoothstep(seam, 0.03, 0.39) * spine
    const d = weight * ((arm ? 0.004 : 0.006) * bevel - 0.003 * hill(seam / 0.11))
    const cracked =
      hill(seam / (arm ? 0.104 : 0.12)) * (0.025 + 0.21 * cos(47 * x + 53 * y) + 0.15 * sin(y * 83))
    const ember = weight * (cracked + (!arm ? 0.28 * hill((x - 0.01 - 0.004 * cos(y * 67)) / 0.005) : 0))
    const grain = 0.067 * sin((arm ? x + z * 0.5 : y + 0.22 * x) * 436 + y * 12)
    tint
      .copy(edge)
      .lerp(ash, bevel * 0.94)
      .multiplyScalar(0.98 + grain + 0.11 * sin(151 * x + 70 * z - y * 41))
    tint
      .lerp(base, 1 - weight)
      .multiplyScalar(c.getX(i))
      .lerp(heat, clamp(ember, 0, 1))
    c.setXYZ(i, tint.r, tint.g, tint.b)
    p.setXYZ(i, p.getX(i) + d * n.getX(i), y + d * 0.28 * n.getY(i), z + d * n.getZ(i))
  }
  g.computeVertexNormals()
  return g
}
