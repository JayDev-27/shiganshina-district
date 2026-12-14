import { streetRig } from '../core/street.js'
import { Cape, footfall, hipDrop, solveLeg, strideLength } from './motion.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as T from 'three'
import { portrait, headGeometry } from './portrait.js'
import { loft } from './sculpt.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mesh, PI, cos, sin, vec, lerp, clamp, smoothstep, damp, canvas, texture } from '../core/math.js'
import { crest } from '../materials/heraldry.js'
const coat = 0xa36937,
  pants = 0xdcd2bc,
  hide = 0x452b23,
  strap = 0x35231c,
  steel = 0x737c7c,
  brass = 0xd2a36a,
  skin = 0xe9ad85,
  green = 0x254a38
const round = new RoundedBoxGeometry(1, 1, 1, 2, 0.14),
  ball = new T.SphereGeometry(0.5, 16, 12),
  tube = new T.CylinderGeometry(0.46, 0.5, 1, 14)
const mats = new Map()
function cloth() {
  const c = canvas(256),
    img = c.createImageData(256, 256)
  for (let i = 0; i < 256 * 256; i++) {
    const x = i % 256,
      y = i >> 8,
      v = 219 + Math.random() * 26 + ((x + y) % 3 === 0 ? 10 : 0)
    img.data.set([v, v, v, 255], i * 4)
  }
  c.putImageData(img, 0, 0)
  const t = texture(c)
  t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}
const weave = cloth()
function collarCloth() {
  const c = canvas(1024, 96),
    data = c.createImageData(1024, 96)
  for (let y = 0; y < 96; y++)
    for (let x = 0; x < 1024; x++) {
      const fiber = 6 * sin(x * 1.45 + y * 1.71) + 5 * cos(y * 2.31 - x * 1.04)
      const thread = 202 + fiber + Math.random() * 18 + sin(x * 0.091 + y * 0.041) * 5 + 15 * sin(y * 0.044)
      data.data.set([thread, thread, thread, 255], 4 * (x + 1024 * y))
    }
  c.putImageData(data, 0, 0)
  const occlusion = c.createLinearGradient(0, 0, 0, 96)
  for (const [p, shade] of [
    [0, '#070e1a00'],
    [0.15, '#e5ffc312'],
    [0.37, '#04181869'],
    [0.45, '#e0ffc315'],
    [0.56, '#09192135'],
    [0.74, '#e7fbc300'],
    [1, '#10151669'],
  ])
    occlusion.addColorStop(p, shade)
  c.fillStyle = occlusion
  c.fillRect(0, 0, 1024, 96)
  c.setLineDash([1.9, 2.5])
  c.strokeStyle = '#fff1c76e'
  c.strokeRect(0, 72, 1024, 1)
  for (const y of [72, 75]) {
    c.strokeStyle = y === 72 ? '#162817ad' : '#d4c693ac'
    c.lineWidth = 1.6
    c.beginPath()
    c.moveTo(0, y)
    c.lineTo(1024, y)
    c.stroke()
  }
  return texture(c)
}
const woolMap = collarCloth()
const wool = 0x315c42

function add(g, shape, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
  if (!mats.has(color))
    mats.set(
      color,
      new T.MeshStandardMaterial({
        color,
        map: color === wool ? woolMap : [hide, coat, strap, green, pants].includes(color) ? weave : null,
        roughness: color === steel ? 0.32 : color === hide ? 0.52 : 0.8,
        metalness: [steel, brass].includes(color) ? 0.63 : 0,
      }),
    )
  const m = mesh(g, shape, mats.get(color), x, y, z)
  if (m.material.onBeforeCompile !== ink) m.material.onBeforeCompile = ink
  m.scale.set(w, h, d)
  m.rotation.set(rx, ry, rz)
  m.castShadow = true
  m.receiveShadow = true
  return m
}
// Merge only rigid parts attached to the same joint with compatible textile
// and surface properties. Cloth, faces and badges keep their own geometry.
function tailorBatches(root) {
  const materials = new Map()
  function combine(bone) {
    const buckets = new Map()
    for (const o of [...bone.children]) {
      if (o.isGroup) {
        combine(o)
        continue
      }
      if (!o.isMesh || o.material.onBeforeCompile !== ink) continue
      const mat = o.material
      const key = [mat.map?.id, mat.roughness, mat.metalness].join('/')
      if (!materials.has(key)) {
        const surface = mat.clone()
        surface.vertexColors = true
        surface.color.set(0xffffff)
        surface.onBeforeCompile = ink
        materials.set(key, surface)
      }
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
      o.updateMatrix()
      g.applyMatrix4(o.matrix)
      const rgb = new Float32Array(g.attributes.position.count * 3)
      for (let j = 0; j < rgb.length; j += 3) mat.color.toArray(rgb, j)
      g.setAttribute('color', new T.BufferAttribute(rgb, 3))
      if (!buckets.has(key)) buckets.set(key, [])
      buckets.get(key).push(g)
      bone.remove(o)
    }
    for (const [key, pieces] of buckets) {
      const part = mesh(bone, mergeGeometries(pieces), materials.get(key))
      part.castShadow = part.receiveShadow = true
    }
  }
  combine(root)
}
function ink(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `
    float edge=smoothstep(.04,.24,abs(dot(normalize(vViewPosition),normal)));
    outgoingLight*=.58+.42*edge;
    #include <opaque_fragment>
  `,
  )
}
function joint(parent, x, y, z) {
  const g = new T.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}
function mantle(body, tone) {
  const c = canvas(512, 768)
  const wool = c.createLinearGradient(0, 0, 0, 768)
  wool.addColorStop(0, '#112d23')
  wool.addColorStop(0.4, tone)
  wool.addColorStop(1, '#193326')
  c.fillStyle = wool
  c.fillRect(0, 0, 512, 768)
  c.drawImage(crest(3).image, 117, 156, 278, 357)
  for (let i = 0; i < 768; i++) {
    c.fillStyle = i % 2 ? '#0000000c' : '#ffedb008'
    c.fillRect(0, i, 512, 1)
  }
  for (const y of [739, 745]) {
    c.fillStyle = '#c4ac7255'
    c.fillRect(0, y, 512, 2)
  }
  for (let j = 0; j < 32000; j++) {
    c.fillStyle = Math.random() < 0.5 ? '#fcf7d91c' : '#0d140c35'
    c.fillRect(Math.random() * 512, Math.random() * 768, 1, 2.5)
  }
  c.lineWidth = 2
  c.setLineDash([4, 5])
  c.strokeStyle = '#ddc59380'
  c.strokeRect(8, 0, 496, 749)
  const nx = 54,
    ny = 42,
    g = new T.PlaneGeometry(1, 1, nx, ny)
  const m = mesh(
    body,
    g,
    new T.MeshStandardMaterial({ map: texture(c), side: T.DoubleSide, roughness: 0.96 }),
  )
  m.castShadow = true
  m.receiveShadow = true
  m.frustumCulled = false
  const point = g.attributes.position
  const cape = new Cape(ny)
  return (t, stride, turn, dt) => {
    const drape = cape.update(t, stride, turn, dt)
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const u = (i / nx) * 2 - 1,
          v = j / ny,
          r = Math.sin(u * 14 + v * 1.09 + 0.13 * v * sin(t * 1.5 - 2 * v))
        const flutter = sin(t * 3.3 + u * 3.2 - v * 5.1) * (0.004 + 0.024 * stride)
        const fold = drape[j]
        const x = u * (0.302 + v * 0.186) + fold.x + v * v * (0.016 * r - 0.029)
        const y = 0.595 + fold.y - 0.042 * u * u + v * v * (0.014 * r + 0.051 * u * u + flutter * 0.52)
        const z =
          0.158 +
          fold.z +
          v * v * (flutter * 0.7 + (0.003 + 0.017 * stride) * sin(t * 2.4 + u * 4.7)) +
          0.03 * r * (0.44 + v) +
          0.008 * sin(u * 32 + v * 4 + v * 0.21 * sin(t * 1.4)) -
          u * u * (0.16 - 0.19 * v)
        point.setXYZ(j * (nx + 1) + i, x, y, z)
      }
    point.needsUpdate = true
    g.computeVertexNormals()
  }
}
function tailoring(g, color, rows, folds = 8, fit) {
  return add(g, loft(rows, 40, folds, fit), color, 0, 0, 0, 1, 1, 1)
}
function seam(g, color, r, ...coords) {
  const path = new T.CatmullRomCurve3(coords.map((p) => vec(...p)))
  return add(g, new T.TubeGeometry(path, 16, r, 7), color, 0, 0, 0, 1, 1, 1)
}
export function scout(scene, style) {
  const { coat, skin, id } = style,
    pants = [0xdcd2bc, 0x9fa2ac, 0x887c65, 0xe7cb89, 0x747a75, 0xb8a286][id]
  const root = joint(scene, 0, 0, 0),
    hips = joint(root, 0, 0.895, 0),
    body = joint(hips, 0, 0, 0)
  tailoring(hips, pants, [
    [-0.078, 0.145, 0.104],
    [-0.025, 0.194, 0.139],
    [0.048, 0.183, 0.144],
    [0.103, 0.175, 0.104],
  ])
  tailoring(body, coat, [
    [0.081, 0.174, 0.117],
    [0.155, 0.19, 0.14, 0, 0.03],
    [0.192, 0.181, 0.139, 0, 0.05, 0.52],
    [0.211, 0.17, 0.122],
    [0.246, 0.188, 0.125, 0, 0.019, -0.4],
    [0.29, 0.184, 0.128],
    [0.385, 0.201, 0.146, -0.006, 0.014],
    [0.436, 0.223, 0.151, -0.009],
    [0.513, 0.243, 0.14],
    [0.548, 0.234, 0.124, 0.001, 0.016],
    [0.578, 0.139, 0.091],
    [0.593, 0.071, 0.078],
  ])
  tailoring(body, skin, [
    [0.53, 0.089, 0.079],
    [0.59, 0.068, 0.069],
    [0.676, 0.065, 0.073, -0.003],
    [0.701, 0.077, 0.078],
  ])
  const head = joint(body, 0, 0.747, -0.022)
  head.scale.setScalar(1.065)
  const face = portrait(head, style),
    closeFace = face.geometry
  root.scale.x = style.mass ** 0.55
  if (id === 4 || id === 5) {
    for (const side of [-1, 1]) {
      const rim = add(
        head,
        new T.TorusGeometry(0.041, 0.0035, 6, 32),
        brass,
        side * 0.048,
        id === 4 ? 0.006 : 0.079,
        id === 4 ? -0.113 : -0.126,
        1,
        0.86,
        1,
        0,
        -side * 0.23,
      )
      seam(
        head,
        brass,
        0.0026,
        [side * 0.088, rim.position.y, -0.101],
        [side * 0.101, 0.006, -0.058],
        [side * 0.105, 0, 0.008],
      )
    }
    add(head, round, brass, 0, id === 4 ? 0.006 : 0.079, id === 4 ? -0.113 : -0.126, 0.024, 0.005, 0.008)
  }
  if (id === 1 || id === 3) {
    for (let i = 0; i < 6; i++)
      add(
        head,
        ball,
        style.hair,
        Math.sin(i) * 0.015,
        0.098 - 0.056 * i,
        0.114 + 0.022 * i,
        0.114 - i * 0.009,
        0.126,
        0.111 - i * 0.008,
      )
    add(head, tube, brass, 0, 0.055, 0.138, 0.122, 0.021, 0.117)
  }
  if (id === 2)
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++)
        add(body, round, brass, side * 0.193, 0.524, 0.034 * i - 0.024, 0.1, 0.029, 0.018, 0, 0, -side * 0.16)
  seam(body, 0x5f3522, 0.006, [0, 0.18, -0.146], [0, 0.326, -0.139], [0, 0.434, -0.16], [0, 0.556, -0.14])
  for (let i = 0; i < 5; i++)
    add(body, ball, brass, 0.016, 0.23 + 0.052 * i, -0.133 - 0.007 * i, 0.014, 0.014, 0.009)
  const limbs = []
  for (const s of [-1, 1]) {
    seam(
      body,
      0xab764b,
      0.026,
      [s * 0.106, 0.523, -0.091],
      [s * 0.089, 0.48, -0.134],
      [s * 0.042, 0.414, -0.155],
      [s * 0.014, 0.387, -0.154],
    )
    seam(
      body,
      0x60321e,
      0.003,
      [s * 0.129, 0.531, -0.092],
      [s * 0.111, 0.475, -0.127],
      [s * 0.073, 0.424, -0.159],
      [s * 0.02, 0.369, -0.15],
    )
    seam(
      body,
      strap,
      0.019,
      [s * 0.144, 0.52, -0.083],
      [s * 0.154, 0.468, -0.123],
      [s * 0.116, 0.374, -0.132],
      [s * 0.059, 0.25, -0.13],
      [s * 0.042, 0.191, -0.145],
    )
    seam(
      body,
      0x90624b,
      0.002,
      [s * 0.144, 0.52, -0.086],
      [s * 0.154, 0.468, -0.142],
      [s * 0.116, 0.374, -0.152],
      [s * 0.059, 0.25, -0.15],
      [s * 0.042, 0.191, -0.164],
    )
    add(body, round, brass, s * 0.074, 0.282, -0.145, 0.052, 0.035, 0.014, 0.1, 0.17 * s, -0.469 * s)
    add(body, round, hide, s * 0.074, 0.282, -0.152, 0.031, 0.021, 0.01, 0.1, 0.17 * s, -0.469 * s)
    add(body, round, 0x89562f, s * 0.146, 0.335, -0.102, 0.097, 0.119, 0.017, -0.07, 0.53 * s)
    add(body, round, 0xbd8852, s * 0.146, 0.374, -0.113, 0.098, 0.039, 0.012, -0.07, 0.53 * s)
    add(body, ball, brass, s * 0.15, 0.364, -0.122, 0.015, 0.015, 0.015)
    const arm = joint(body, s * 0.236, 0.504, 0.005),
      fore = joint(arm, 0, -0.309, 0)
    tailoring(arm, coat, [
      [-0.341, 0.043, 0.06],
      [-0.303, 0.074, 0.078, 0, 0.037],
      [-0.27, 0.069, 0.079, 0.006],
      [-0.251, 0.075, 0.081, 0.002, 0.031, 0.5],
      [-0.225, 0.069, 0.073],
      [-0.187, 0.081, 0.084],
      [-0.075, 0.079, 0.094],
      [-0.022, 0.084, 0.097],
      [0.024, 0.069, 0.087],
      [0.061, 0.036, 0.052],
      [0.068, 0.003, 0.003],
    ])
    add(arm, round, hide, s * 0.077, -0.093, 0, 0.02, 0.131, 0.124)
    const patch = new T.Mesh(
      new T.PlaneGeometry(0.114, 0.123),
      new T.MeshStandardMaterial({ map: crest(3), alphaTest: 0.28 }),
    )
    patch.position.set(s * 0.09, -0.093, 0)
    patch.rotation.y = (s * PI) / 2
    arm.add(patch)
    add(arm, tube, 0x825131, 0, -0.217, 0, 0.154, 0.029, 0.171)
    add(arm, round, 0x532e23, 0, -0.105, 0.1, 0.012, 0.23, 0.007)
    for (const z of [-0.078, 0.078]) add(arm, ball, brass, s * 0.061, -0.048, z * 0.745, 0.024, 0.023, 0.021)
    tailoring(fore, coat, [
      [-0.23, 0.052, 0.062],
      [-0.164, 0.063, 0.069],
      [-0.116, 0.063, 0.071, 0.003, 0.03],
      [-0.09, 0.068, 0.075, 0, 0.039, 0.27],
      [-0.034, 0.073, 0.077],
      [-0.008, 0.069, 0.068],
      [0.035, 0.042, 0.051],
    ])
    add(fore, tube, hide, 0, -0.207, 0, 0.139, 0.113, 0.141)
    tailoring(fore, strap, [
      [-0.365, 0.028, 0.042, -0.012],
      [-0.339, 0.039, 0.051, -0.009],
      [-0.289, 0.037, 0.052],
      [-0.257, 0.042, 0.045],
      [-0.22, 0.044, 0.047],
    ])
    add(fore, ball, hide, -s * 0.031, -0.332, -0.054, 0.043, 0.087, 0.047, -0.57, 0, -s * 0.38)
    for (let k = 0; k < 4; k++) {
      const z = 0.026 - 0.025 * k,
        y = -0.383 + 0.009 * cos(k * 1.7)
      seam(
        fore,
        hide,
        0.0125,
        [0, -0.331, z],
        [s * 0.015, y + 0.014, z],
        [0, y - 0.01, z - 0.005],
        [-s * 0.027, y - 0.012, z - 0.008],
        [-s * 0.034, y + 0.009, z - 0.008],
      )
      add(fore, ball, 0x6b4531, s * 0.029, -0.347, z, 0.017, 0.024, 0.021)
    }
    add(fore, tube, 0x563527, 0, -0.181, 0, 0.148, 0.026, 0.147)
    add(fore, round, brass, s * 0.072, -0.181, 0, 0.018, 0.032, 0.052)
    seam(
      arm,
      0x6d4027,
      0.003,
      [s * 0.035, 0.038, -0.05],
      [s * 0.058, -0.086, -0.066],
      [s * 0.05, -0.178, -0.064],
      [s * 0.046, -0.267, -0.055],
    )
    seam(
      fore,
      0x683921,
      0.003,
      [s * 0.05, -0.006, -0.049],
      [s * 0.054, -0.088, -0.045],
      [s * 0.044, -0.158, -0.055],
    )
    const leg = joint(hips, s * 0.1, 0, 0),
      calf = joint(leg, 0, -0.421, 0),
      foot = joint(calf, 0, -0.421, 0)
    tailoring(leg, pants, [
      [-0.465, 0.042, 0.05],
      [-0.423, 0.067, 0.075, -0.007],
      [-0.39, 0.071, 0.078, -0.008, 0.036],
      [-0.362, 0.073, 0.088],
      [-0.34, 0.074, 0.084, 0.003, 0.028],
      [-0.292, 0.086, 0.097],
      [-0.233, 0.093, 0.112],
      [-0.142, 0.097, 0.122, 0.008],
      [-0.051, 0.105, 0.126, 0.005, 0.025],
      [0.032, 0.089, 0.109],
      [0.055, 0.066, 0.081],
    ])
    add(leg, round, strap, s * 0.092, -0.199, 0, 0.022, 0.412, 0.043)
    for (const y of [-0.184, -0.261, -0.37])
      add(
        leg,
        tube,
        hide,
        0,
        y,
        0,
        y < -0.3 ? 0.165 : y < -0.22 ? 0.2 : 0.217,
        0.035,
        y < -0.3 ? 0.209 : y < -0.22 ? 0.248 : 0.278,
        0,
        0,
        s * 0.081,
      )
    tailoring(calf, hide, [
      [-0.438, 0.054, 0.067],
      [-0.392, 0.062, 0.077, -0.009],
      [-0.363, 0.069, 0.079, 0, 0.033],
      [-0.345, 0.062, 0.072],
      [-0.329, 0.068, 0.075, 0.003, 0.027],
      [-0.264, 0.064, 0.077, 0.005],
      [-0.152, 0.079, 0.088, 0.013],
      [-0.092, 0.081, 0.09, 0.009],
      [-0.021, 0.072, 0.076],
      [0.025, 0.062, 0.063],
    ])
    add(calf, tube, strap, 0, -0.043, 0, 0.181, 0.084, 0.19)
    add(foot, ball, hide, 0, 0.032, -0.064, 0.158, 0.134, 0.325)
    add(foot, ball, hide, 0, 0.062, -0.007, 0.149, 0.16, 0.19, 0.22)
    add(foot, round, 0x211d1b, 0, -0.02, 0.036, 0.136, 0.053, 0.122)
    add(calf, tube, 0x78472a, 0, -0.082, 0, 0.18, 0.011, 0.193)
    add(calf, tube, 0x764228, 0, -0.297, 0, 0.156, 0.019, 0.164, 0, 0, 0.085 * s)
    for (const h of [-0.063, -0.31]) {
      add(calf, round, brass, s * 0.077, h, 0.034, 0.022, 0.036, 0.03)
      add(calf, round, 0x503126, 0, h, 0.09, 0.04, 0.043, 0.017)
      add(calf, ball, brass, 0, h, 0.101, 0.013, 0.013, 0.008)
    }
    add(calf, round, 0x643b28, 0, -0.186, 0.085, 0.017, 0.216, 0.014, -0.05)
    add(foot, ball, strap, 0, 0.012, -0.155, 0.164, 0.084, 0.156)
    add(foot, round, 0x251e1c, 0, -0.018, -0.061, 0.153, 0.036, 0.308)
    add(calf, tube, strap, 0, -0.317, 0, 0.156, 0.044, 0.165)
    // Hip rig, fluted steel cases, canisters, buckles and recessed spools.
    const gear = joint(hips, s * 0.251, -0.153, 0.046)
    gear.rotation.x = -0.25
    add(gear, round, strap, 0, 0, 0, 0.149, 0.201, 0.648)
    add(gear, round, steel, s * 0.031, 0, 0, 0.137, 0.181, 0.613)
    for (let k = -2; k <= 2; k++) add(gear, round, 0x30373c, s * 0.101, 0.031 * k, 0.002, 0.011, 0.013, 0.542)
    add(gear, tube, 0xa4a9a4, 0, 0.157, 0.018, 0.106, 0.583, 0.106, PI / 2)
    for (const z of [-0.223, 0.19]) {
      add(gear, round, hide, 0, 0, z, 0.173, 0.218, 0.036)
      add(gear, tube, strap, 0, 0.157, z, 0.113, 0.044, 0.117, PI / 2)
      add(gear, round, brass, s * 0.107, 0, z, 0.021, 0.064, 0.041)
    }
    add(gear, tube, 0x454444, 0, 0.241, 0.025, 0.202, 0.117, 0.199, 0, 0, PI / 2)
    add(gear, tube, brass, s * 0.071, 0.241, 0.025, 0.086, 0.048, 0.086, 0, 0, PI / 2)
    for (const end of [-1, 1]) {
      add(gear, tube, steel, 0, 0.157, end * 0.291 + 0.018, 0.109, 0.023, 0.11, PI * 0.5)
      add(gear, tube, 0x52545a, 0, 0.157, end * 0.305 + 0.018, 0.084, 0.011, 0.085, PI * 0.5)
      add(gear, tube, brass, 0, 0.157, end * 0.311 + 0.018, 0.034, 0.012, 0.035, PI * 0.5)
      add(gear, round, 0x675246, 0, -0.002, end * 0.324, 0.134, 0.18, 0.012)
      for (let k = -1; k <= 1; k++) add(gear, round, steel, k * 0.035, 0, end * 0.33, 0.021, 0.138, 0.012)
    }
    const blade = joint(fore, 0, -0.334, -0.019)
    add(blade, round, strap, 0, 0, 0, 0.033, 0.166, 0.039)
    add(blade, round, brass, 0, 0, -0.083, 0.052, 0.163, 0.032)
    add(blade, round, steel, 0, 0, -0.48, 0.012, 0.062, 0.798)
    add(blade, round, 0xe6ffff, 0, -0.029, -0.493, 0.014, 0.009, 0.79)
    for (let i = 0; i < 6; i++)
      add(blade, round, 0x4f5862, 0, 0, -0.199 - 0.109 * i, 0.014, 0.05, 0.004, 0.35)
    limbs.push({ s, arm, fore, leg, calf, foot, gear, blade })
  }
  for (let i = 0; i < 3; i++)
    add(hips, tube, i === 1 ? strap : hide, 0, 0.049 + i * 0.059, 0, 0.442, 0.056, 0.335)
  add(hips, round, brass, 0, 0.107, -0.166, 0.093, 0.071, 0.018)
  add(hips, round, hide, 0, 0.107, -0.174, 0.073, 0.053, 0.011)
  add(hips, round, brass, 0.017, 0.107, -0.182, 0.05, 0.009, 0.008)
  for (const s of [-1, 1])
    for (let j = 0; j < 3; j++) {
      const a = s * (0.39 + 0.21 * j)
      add(hips, ball, 0x180e0b, 0.206 * sin(a), 0.107, -0.161 * cos(a), 0.009, 0.009, 0.009)
      if (!j) add(hips, round, 0x653f28, s * 0.125, 0.109, -0.131, 0.023, 0.171, 0.018, 0, 0.55 * s)
    }
  const cape = mantle(body, style.cloak)
  tailoring(
    body,
    green,
    [
      [0.389, 0.022, 0.033, 0.231],
      [0.419, 0.101, 0.068, 0.201, 0.061],
      [0.477, 0.186, 0.088, 0.176, 0.042],
      [0.564, 0.241, 0.11, 0.116],
      [0.59, 0.218, 0.092, 0.112],
      [0.61, 0.081, 0.056, 0.111],
    ],
    9,
  )
  // A continuous cowl from the shoulder seam to the rolled neck.
  // Looser folds at the back bunch toward a single clasp in front.
  const cowlRows = [
    [0.494, 0.293, 0.162, 0.027],
    [0.501, 0.327, 0.184, 0.018],
    [0.511, 0.342, 0.201, 0.014],
    [0.518, 0.343, 0.207, 0.01],
    [0.528, 0.336, 0.209, 0.009],
    [0.547, 0.309, 0.199, 0.014],
    [0.561, 0.278, 0.182, 0.019],
    [0.573, 0.251, 0.17, 0.022],
    [0.582, 0.242, 0.168, 0.022],
    [0.59, 0.23, 0.165, 0.018],
    [0.597, 0.194, 0.144, 0.02],
    [0.601, 0.186, 0.142, 0.017],
    [0.61, 0.186, 0.146, 0.016],
    [0.618, 0.178, 0.141, 0.014],
    [0.63, 0.151, 0.127, 0.011],
    [0.637, 0.119, 0.106, 0.009],
    [0.642, 0.093, 0.093, 0.003],
    [0.631, 0.076, 0.082, 0],
  ]
  const cowl = loft(cowlRows, 112, 0, (v, a, i) => {
    const u = i / (cowlRows.length - 1)
    const crease = sin(4 * a + u * 3.62) + 0.56 * sin(7 * a - 2 * u) + 0.32 * sin(12 * a + 3.7 * u)
    const side = Math.abs(sin(a))
    const back = (1 - cos(a)) * 0.5
    v.y +=
      0.013 * sin(a * 2 + u * 2.62) +
      0.011 * crease * (0.33 + side) +
      0.02 * back +
      0.028 * side ** 3 * (1 - u) -
      0.017 * (1 - side) * u
    v.x += sin(a) * (0.009 * crease + 0.008 * sin(a * 2 - u * 4)) + 0.004 * cos(a * 3 + u * 5)
    v.z += sin(a) * (0.018 * sin(3 * a + 4 * u) + 0.004 * crease) + 0.006 * (1 - u) * sin(a * 5)
    // Clearance for the rotating sleeve head, including the top of a stride.
    const radius = ((Math.abs(v.x) - 0.233) / 0.127) ** 2 + ((v.z - 0.005) / 0.149) ** 2
    const shoulder = 0.596 - 0.093 * radius
    const gap = shoulder - v.y
    v.y += 0.5 * (gap + Math.sqrt(gap * gap + 0.00009))
  })
  add(body, cowl, wool, 0, 0, 0, 1, 1, 1)
  add(body, round, hide, 0, 0.516, -0.209, 0.079, 0.042, 0.02)
  add(body, round, brass, 0, 0.516, -0.218, 0.066, 0.037, 0.014)
  add(body, round, 0x1e3931, 0, 0.516, -0.225, 0.058, 0.029, 0.009)
  for (const side of [-1, 1]) {
    add(body, ball, brass, side * 0.033, 0.516, -0.225, 0.006, 0.006, 0.004)
    for (let i = 0; i < 4; i++) {
      const h = 0.508 + i * 0.004
      seam(
        body,
        0xe7c98c,
        0.0011,
        [side * 0.003, h, -0.231],
        [side * 0.013, h + 0.002, -0.231],
        [side * (0.02 + 0.002 * i), h + 0.004 + i * 0.001, -0.231],
      )
    }
  }
  add(body, ball, brass, 0, 0.516, -0.232, 0.007, 0.022, 0.004)
  let phase = 0,
    clock = 0,
    angle = 0,
    prevY = 0,
    wasAir = false
  function spring(k, friction) {
    let x = 0,
      v = 0
    return (target, dt, kick = 0) => {
      v += kick
      for (let i = 0; i < 4; i++) {
        v += ((target - x) * k - v * friction) * dt * 0.25
        x += v * dt * 0.25
      }
      return x
    }
  }
  tailorBatches(root)
  for (const l of limbs) {
    l.cable = 0
    l.arm.rotation.order = 'YXZ'
  }
  const foothold = {}
  let distantFace, shell
  let flying = 0,
    climb = 0,
    paceAir = 0
  const balance = spring(108, 17),
    compression = spring(196, 19),
    wind = spring(39, 8),
    twist = spring(65, 11),
    pace = spring(145, 22)
  return {
    root,
    limbs,
    update(dt, speed = 0, jump = false, terrain = null, pose = {}, root) {
      clock += dt
      const delta = clock === dt ? 0 : root.rotation.y - angle,
        turn = clamp(Math.atan2(sin(delta), cos(delta)) / Math.max(0.01, dt), -5, 5)
      angle = root.rotation.y
      const vy = clamp((root.position.y - prevY) / Math.max(0.01, dt), -7, 7)
      prevY = root.position.y
      flying = damp(flying, +jump, jump ? 17 : 21, dt)
      climb = damp(climb, clamp((pose.velocity?.y ?? vy) / 13, -1, 1), 9, dt)
      paceAir = damp(paceAir, smoothstep(pose.velocity?.length() ?? speed, 3, 23), 11, dt)
      const stride = clamp(pace(speed / 1.42, dt), 0, 1) * (1 - flying),
        run = clamp((speed - 2) / 5.2, 0, 1) * (1 - flying)
      phase = (phase + (dt * Math.min(speed, 7.2)) / strideLength(run)) % 1
      const cycle = phase * 2 * PI
      const lean = balance(turn * 0.034 * stride, dt),
        squat = compression(0, dt, wasAir && !jump ? 3.4 : 0)
      wasAir = jump
      const lift = wind(stride * (0.32 + 0.48 * run) + flying * (0.61 + 0.5 * paceAir - 0.2 * climb), dt)
      hips.position.y = 0.907 - hipDrop(phase, run) * stride - squat + 0.002 * sin(clock * 2.52)
      hips.position.x = 0.026 * sin(cycle) * stride + 0.009 * sin(clock * 1.14) * (1 - stride)
      const tilt = pose.bank || 0,
        pull = pose.tension || 0
      const lead = pose.side || 1
      hips.rotation.z = lean * 0.33 + 0.022 * sin(cycle) * stride + tilt * 0.89
      const dive = flying * (0.19 + 0.72 * paceAir - 0.32 * climb)
      hips.rotation.x = -dive * 0.52
      body.rotation.x = -0.021 - run * 0.25 - stride * 0.065 - squat * 0.71 - dive * 0.48
      body.rotation.z = lean * 0.71
      body.rotation.y =
        0.137 * stride * cos(cycle - 0.18) + 0.028 * sin(clock * 1.24) + flying * (0.26 * lead - 0.39 * tilt)
      head.rotation.y = -body.rotation.y + lean * 1.55 + 0.143 * sin(clock * 0.67) * (1 - stride)
      head.rotation.x =
        -body.rotation.x * 0.79 - 0.025 + 0.024 * sin(clock * 1.43) + dive * 0.29 + flying * climb * 0.14
      head.rotation.z = -tilt * 0.54
      const cut = pose.cut || 0,
        t = 1 - cut,
        swingArc = smoothstep(t, 0, 0.21) * (1 - smoothstep(t, 0.59, 1)),
        sweep = smoothstep(t, 0.15, 0.66),
        follow = lead * (0.72 - 1.58 * sweep) * swingArc,
        draw = sin(PI * (pose.draw || 0)),
        roll = pose.roll || 0
      hips.rotation.x -= 2 * PI * roll
      hips.rotation.y = (pose.spin || 0) * PI * 2 + 0.57 * follow
      hips.position.y -= 0.47 * sin(roll * PI)
      body.rotation.x += 0.38 * (pose.hit || 0) - 0.22 * swingArc - 0.25 * draw - 0.43 * sin(roll * PI)
      body.rotation.y += 0.83 * follow
      body.rotation.z += 0.38 * tilt - 0.27 * lead * swingArc
      head.rotation.y -= 0.49 * follow
      for (const limb of limbs) {
        const { s, arm, fore, leg, calf, foot, gear, blade } = limb
        const swing = s * cos(cycle - 0.21)
        const step = footfall(phase, s, run, stride),
          dz = step.z
        const x = s * 0.1,
          yaw = root.rotation.y
        const bx = root.position.x + x * cos(yaw) + dz * sin(yaw)
        const bz = root.position.z + dz * cos(yaw) - x * sin(yaw)
        const groundAtBoot =
          terrain && !jump ? terrain.ground(bx, bz, root.position.y, foothold) : root.position.y
        const roof = terrain && !jump && foothold.object
        let pitch = 0,
          bank = 0
        if (roof?.pitch && !roof.flat) {
          const gradient = -Math.sign((bx - roof.x) * roof.c - (bz - roof.z) * roof.s) * roof.pitch
          pitch = Math.atan(gradient * (cos(yaw) * roof.s - sin(yaw) * roof.c))
          bank = Math.atan(gradient * (cos(yaw) * roof.c + sin(yaw) * roof.s) * cos(pitch))
        }
        const carry = clamp(groundAtBoot - root.position.y, -0.15, roof?.pitch ? 0.36 : 0.225)
        const [hip, knee, ankle] = solveLeg(step, hips.position.y - 0.069 - carry)
        const pulling = pose.hooks?.[s === -1 ? 0 : 1]?.on
        const reel = (limb.cable = damp(limb.cable, +!!pulling, 15, dt))
        const leading = s === lead
        const tuck = (leading ? 0.69 : -0.31) + 0.31 * climb + 0.26 * s * tilt
        leg.rotation.x =
          lerp(hip, 0.32 + tuck + 0.21 * pull + 0.11 * sin(clock * 3.6 + s), flying) + 0.24 * swingArc
        leg.rotation.z = flying * s * (0.137 + 0.13 * paceAir)
        calf.rotation.x =
          lerp(knee, -0.75 - 0.62 * tuck - 0.21 * pull + 0.14 * cos(clock * 3.6 + s), flying) -
          0.32 * swingArc
        foot.rotation.x = lerp(ankle + pitch, -0.43 + 0.14 * climb, flying)
        foot.rotation.z = bank * (1 - flying)
        const hang = -swing * stride * (0.4 + 0.46 * run) - 0.082 + 0.027 * sin(clock * 1.87 + s)
        const brace = lerp(-0.57 - 0.38 * paceAir, 1.19 + 0.27 * climb + 0.14 * s * tilt, reel)
        const normal = lerp(hang, brace, flying)
        const slice = leading ? 1.23 + 0.44 * cos(PI * sweep) : -0.48 + 0.65 * sweep
        arm.rotation.x = lerp(normal, slice, swingArc) - 0.6 * draw
        arm.rotation.z =
          s *
          (lerp(0.167 + 0.053 * stride, 1.09 - 0.82 * reel + 0.12 * climb, flying) +
            0.4 * draw +
            0.32 * swingArc)
        arm.rotation.y =
          -s * (0.21 * reel + flying * (1 - reel) * 0.36) +
          (leading ? -1.09 + sweep * 2.14 : 0.57 - sweep * 0.96) * swingArc * s
        const elbow = lerp(
          0.16 + stride * (0.23 + 0.75 * run) + 0.116 * stride * swing,
          0.31 + 0.29 * reel + 0.16 * pull,
          flying,
        )
        fore.rotation.x = lerp(elbow, leading ? 0.26 + 0.21 * cos(sweep * PI) : 0.56, swingArc) + 0.85 * draw
        gear.rotation.x = -0.25 - 0.123 * stride * swing - 0.137 * lift
        gear.rotation.z = lean * 0.87 - tilt * 0.29
        if (pose.work) {
          const haul = sin(clock * 5.6 + s * 1.2)
          arm.rotation.set(1.03 + 0.41 * haul, -s * 0.12, s * 0.18)
          fore.rotation.x = 0.78 - 0.58 * haul
        }
        blade.visible = !!pose.armed && (pose.wear?.[s === -1 ? 0 : 1] ?? 100) > 0 && draw < 0.8
        blade.rotation.set(
          -0.36 + flying * (0.27 - 1.04 * reel) - swingArc * (leading ? 0.96 - 0.81 * reel : 0.37),
          -s * (0.33 + 0.46 * flying * (1 - reel) + 0.37 * swingArc),
          s * (0.24 + 0.77 * swingArc),
        )
        if (roll) {
          leg.rotation.x += 1.16 * sin(PI * roll)
          calf.rotation.x -= 1.43 * sin(PI * roll)
        }
        if (pose.fall) {
          const f = pose.fall
          arm.rotation.set(f[0] * s, 0, s * (0.55 + f[1]))
          fore.rotation.x = Math.abs(f[2])
          leg.rotation.x = s * f[3]
          calf.rotation.x = -Math.abs(f[4])
        }
      }
      if (pose.fall) {
        hips.rotation.x = pose.fall[5]
        hips.position.y = 0.22 + 0.69 * Math.abs(cos(pose.fall[5]))
        body.rotation.x = 0.05
      }
      cape(clock, lift, twist(-turn * 0.103 - 0.38 * tilt + 0.27 * follow, dt), dt)
      if (pose.distant && !shell) {
        shell = streetRig(
          root,
          null,
          (m) => m.material.onBeforeCompile === ink && !limbs.some((l) => l.blade === m.parent),
        )
        distantFace = headGeometry({ ...style, distant: true })
      }
      if (shell) {
        shell(!!pose.distant)
        face.geometry = pose.distant ? distantFace : closeFace
      }
    },
  }
}
