import { behindWall } from '../core/occlusion.js'
import { grove } from './groves.js'
import * as T from 'three'
import { sin, cos, PI, TAU, vec, clamp, seeded, canvas, texture, lerp } from '../core/math.js'
import { time } from '../materials/surfaces.js'
import { fieldHeight } from './layout.js'
import { geometry } from '../player/sculpt.js'

// One translucent spray is painted from smaller paired leaves and midribs.
// Dark undergrowth and warm tip colours also remain legible in the mip chain.
export function leafSpray(conifer = false) {
  const c = canvas(512),
    r = seeded(conifer ? 17 : 77)
  const stroke = (x, y, u, v, w, col) => {
    c.strokeStyle = col
    c.lineWidth = w
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(u, v)
    c.stroke()
  }
  for (let j = 0; j < (conifer ? 43 : 34); j++) {
    const angle = j * 2.4,
      dist = Math.sqrt((j + 1) / (conifer ? 43 : 34)) * r(145, 208)
    const dx = dist * cos(angle),
      dy = dist * sin(angle),
      shade = r(0.75, 1.24)
    const x = 256 + dx,
      y = 256 + dy
    stroke(256, 276, x, y, 2.2, '#53442d')
    for (let i = 0; i < (conifer ? 42 : 19); i++) {
      const f = 0.2 + (0.8 * i) / (conifer ? 42 : 19),
        size = r(11, 23)
      const a = angle + (i % 2 ? 1 : -1) * r(0.43, 1.37)
      c.save()
      c.translate(256 + f * dx, 268 + f * dy)
      c.rotate(a)
      const lum = Math.min(255, Math.floor((125 + 80 * f + r(-35, 24) - dy * 0.192) * shade))
      c.scale(size / 17, ((conifer ? 0.21 : 1) * size) / 17)
      c.fillStyle = 'rgb(' + lum + ',' + Math.min(255, lum + 7) + ',' + Math.floor(lum * 0.81) + ')'
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(9, -15, 23, -14, 38, -1)
      c.bezierCurveTo(21, 9, 14, 17, 0, 0)
      c.fill()
      c.fillStyle = '#f8ffd32b'
      c.beginPath()
      c.moveTo(2, 0)
      c.quadraticCurveTo(15, -19, 36, -1)
      c.fill()
      stroke(0, 0, 33, -1, 1.44, '#ffffff54')
      for (let k = 0; k < 3; k++) stroke(7 + k * 6, 0, 12 + k * 6, 6, 1, '#4a713330')
      c.restore()
    }
  }
  return c
}

function treeModel(type, leaf) {
  const fir = type === 3,
    poplar = type === 1,
    r = seeded(3127 + type * 571)
  const trunk = [],
    skin = [],
    grain = [],
    trunkIdx = [],
    p = [],
    uv = [],
    tint = [],
    idx = []
  const stamps = [],
    c = canvas(512)
  const branch = (start, end, bottom, top, steps = 4, n = 6) => {
    const run = end.clone().sub(start),
      len = run.length()
    const axis = run.normalize()
    const localX = vec()
      .crossVectors(axis, vec(0.15, 0, 0.98))
      .normalize()
    const localZ = vec().crossVectors(axis, localX).normalize()
    const frequency = r(1.8, 3.4),
      colour = new T.Color(type === 2 ? 0xb49d76 : 0x6d4930)
    let last
    const path = []
    for (let j = 0; j <= steps; j++) {
      const f = j / steps,
        centre = start.clone().lerp(end, f)
      const radius = lerp(bottom, top, f) * (j === 0 ? 1.16 : 1)
      centre.addScaledVector(localX, sin(f * PI) * sin(f * frequency * PI) * len * 0.058)
      centre.addScaledVector(localZ, sin(f * PI) * len * 0.054)
      for (let i = 0; i <= n; i++) {
        const a = (i * TAU) / n,
          k = trunk.length / 3
        const q = radius * (1 + 0.12 * sin(a * 5 + f * 2) + r(-0.06, 0.06))
        const pt = centre
          .clone()
          .addScaledVector(localX, cos(a) * q)
          .addScaledVector(localZ, sin(a) * q)
        trunk.push(pt.x, pt.y, pt.z)
        skin.push((i / n) * bottom * 31, f * len * 2)
        const ao = (0.69 + 0.29 * sin(a * 7 + f)) * (0.52 + 0.53 * clamp(centre.y * 9, 0, 1))
        grain.push(colour.r * ao, colour.g * ao, colour.b * ao)
        if (i * j) trunkIdx.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1)
      }
      if (last) {
        c.strokeStyle = '#5c412b'
        c.lineWidth = Math.max(0.64, radius * 796)
        c.lineCap = 'round'
        c.beginPath()
        c.moveTo(256 + last.x * 408, 508 - last.y * 408)
        c.lineTo(256 + centre.x * 408, 508 - centre.y * 408)
        c.stroke()
      }
      last = centre
      path.push(centre)
    }
    return (t) => {
      const j = Math.min(steps - 1, Math.floor(t * steps))
      return path[j].clone().lerp(path[j + 1], t * steps - j)
    }
  }
  function spray(tip, size, a, tilt) {
    const x = vec(cos(a), 0, -sin(a)),
      y = vec(sin(a) * sin(tilt), cos(tilt), cos(a) * sin(tilt))
    const start = p.length / 3
    const brightness = (fir ? 0.76 : 1) * (0.42 + 0.86 * tip.y) * r(0.72, 1.26)
    for (const [s, t] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const v = tip
        .clone()
        .addScaledVector(x, s * size * 0.56)
        .addScaledVector(y, t * size * (fir ? 0.29 : 0.49))
      p.push(v.x, v.y, v.z)
      uv.push(s * 0.5 + 0.5, t * 0.5 + 0.5)
      const light = brightness * (1 + 0.31 * t)
      tint.push(light * (0.78 + tip.y * 0.34), light, light * (1.36 - tip.y * 0.48))
    }
    idx.push(start, start + 1, start + 2, start, start + 2, start + 3)
    stamps.push([tip, size, brightness])
  }
  for (let j = 0; j < 8; j++) {
    const a = j * 2.4
    branch(vec(0, r(0.044, 0.096), 0), vec(0.133 * cos(a), -0.022, 0.133 * sin(a)), 0.019, 0.003, 3, 7)
  }
  const apex = vec(r(-0.039, 0.046), 0.937, r(-0.053, 0.041))
  const bole = branch(vec(0, -0.064, 0), apex, fir ? 0.024 : 0.034, 0.005, 15, 17)
  const count = fir ? 61 : 13
  for (let i = 0; i < count; i++) {
    const f = i / count,
      a = i * 2.399 + r(-0.24, 0.23)
    const height = fir ? 0.19 + 0.8 * f : 0.278 + f * 0.55
    const length = fir
      ? 0.255 * (1 - f * 0.84)
      : poplar
        ? r(0.084, 0.159) * (1 - 0.55 * f)
        : r(0.264, 0.429) * (1 - 0.51 * f)
    const from = bole((height + 0.064) / 1.001)
    const tip = vec(
      sin(a) * length,
      height + (fir ? r(-0.03, 0.071) : r(0.185, 0.34) * (1 - 0.44 * f)),
      cos(a) * length,
    )
    const knuckle = from.clone().lerp(tip, 0.51)
    knuckle.y += fir ? 0.004 : -0.047
    branch(from, knuckle, 0.012 * (1 - f * 0.49), 0.008, 3)
    const twigAt = branch(knuckle, tip, 0.008, 0.002, 3)
    for (let k = 0; k < (fir ? 3 : 6); k++) {
      const b = a + (k % 2 ? 1 : -1) * r(0.65, 1.7)
      const twig = twigAt(r(0, 1))
      const dist = (poplar ? 0.052 : fir ? 0.046 : 0.113) * r(0.65, 1.24)
      const end = twig
        .clone()
        .add(vec(sin(b) * dist, fir ? r(-0.02, 0.037) : r(-0.022, 0.122), cos(b) * dist))
      if (!fir) branch(twig, end, 0.004, 0.001, 2, 4)
      const size = (fir ? 0.188 * (1 - 0.47 * f) : poplar ? 0.218 : 0.267) * r(0.73, 1.36)
      spray(end, size, b, r(-0.35, 0.77))
      if (!fir || k === 0) spray(end, size * 0.92, b + PI * 0.5, r(0.72, 1.79))
    }
  }
  for (let j = 0; j < 13; j++)
    spray(
      apex.clone().add(vec(0.039 * cos(j * 2.4), j * 0.008, 0.039 * sin(j * 2.4))),
      fir ? 0.102 : 0.245,
      j * 2.4,
      r(0, 1.46),
    )
  const bark = geometry(trunk, trunkIdx, skin),
    leaves = geometry(p, idx, uv)
  bark.setAttribute('color', new T.Float32BufferAttribute(grain, 3))
  leaves.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  // Bake a matching projected silhouette for the far LOD, including the
  // actual branch lattice. Several shaded swatches avoid per-frame baking.
  const swatches = Array.from({ length: 7 }, (_, i) => {
    const tint = canvas(256)
    tint.drawImage(leaf.canvas, 0, 0, 256, 256)
    tint.globalCompositeOperation = 'multiply'
    const v = 0.32 + i * 0.17
    tint.fillStyle =
      'rgb(' + Math.round(v * v * 117) + ',' + Math.round(v * 176) + ',' + Math.round(65 + 19 * v) + ')'
    tint.fillRect(0, 0, 256, 256)
    tint.globalCompositeOperation = 'destination-in'
    tint.drawImage(leaf.canvas, 0, 0, 256, 256)
    return tint.canvas
  })
  for (const [v, s, b] of stamps.sort((a, b) => a[0].z - b[0].z)) {
    const size = s * 433
    c.drawImage(
      swatches[clamp(Math.floor(b * 4.06 - 1), 0, 6)],
      256 + v.x * 408 - size * 0.5,
      508 - v.y * 408 - size * (fir ? 0.33 : 0.5),
      size,
      size * (fir ? 0.66 : 1),
    )
  }
  return { bark, leaves, silhouette: texture(c) }
}
function barkMaterial() {
  const c = canvas(256),
    r = seeded(1447)
  c.fillStyle = '#dddad3'
  c.fillRect(0, 0, 256, 256)
  for (let j = 0; j < 4300; j++) {
    const x = r(0, 256),
      y = r(-44, 281)
    c.strokeStyle = r() < 0.58 ? '#3d32264a' : '#fff0cf5e'
    c.lineWidth = r(0.36, 3)
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(x + 4, y + 11, x + r(-4, 4), y + r(12, 59))
    c.stroke()
  }
  const tex = texture(c)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  return new T.MeshStandardMaterial({
    map: tex,
    bumpMap: tex,
    bumpScale: 0.023,
    vertexColors: true,
    roughness: 0.96,
  })
}
function foliageMaterial(map, far) {
  const mat = new T.MeshStandardMaterial({
    map,
    vertexColors: !far,
    alphaTest: far ? 0.25 : 0.43,
    side: T.DoubleSide,
    roughness: 0.97,
  })
  mat.onBeforeCompile = (s) => {
    s.uniforms.clock = time
    s.vertexShader =
      'uniform float clock;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       vec3 root=instanceMatrix[3].xyz;
       float gust=sin(clock*1.57+root.x*.271+root.z*.061);
       transformed.x+=position.y*position.y*(.011*gust+.004*sin(clock*3.1+position.x*26.+root.z));
       ` +
          (far
            ? `
       vec3 eye=normalize(cameraPosition-root);
       vec3 right=normalize(cross(vec3(0.,1.,0.),eye+vec3(.0001,0.,0.)));
       vec3 up=cross(eye,right);
       transformed=right*transformed.x+mix(vec3(0.,1.,0.),up,smoothstep(.32,.96,eye.y))*(position.y-.51)+vec3(0.,.51,0.);
       `
            : ''),
      )
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `
       #include <normal_fragment_begin>
       normal=normalize(mat3(viewMatrix)*vec3(0.,1.,0.)+normal*${far ? '.03' : '.34'});
    `,
    )
  }
  mat.customProgramCacheKey = () => (far ? 'distant stand' : 'canopy')
  return mat
}
export function woodland(w) {
  const sprays = [leafSpray(), leafSpray(true)],
    wood = barkMaterial(),
    random = seeded(59172)
  const groups = [],
    items = []
  const plane = new T.PlaneGeometry(1.255, 1.255).translate(0, 0.62, 0)
  function instances(g, mat, limit) {
    const inst = new T.InstancedMesh(g, mat, limit)
    inst.frustumCulled = false
    inst.receiveShadow = true
    w.scene.add(inst)
    groups.push(inst)
    return inst
  }
  const trees = Array.from({ length: 4 }, (_, i) => {
    const leaf = sprays[+(i === 3)]
    const model = treeModel(i, leaf)
    const branches = instances(model.bark, wood, 512)
    const near = instances(model.leaves, foliageMaterial(texture(leaf), false), 512)
    const far = instances(plane, foliageMaterial(model.silhouette, true), w.trees.length)
    return { branches, near, far }
  })
  // Static shadow-only billboards sit on a layer seen by the sunlight.
  const shadows = trees.map((t) => {
    const m = new T.InstancedMesh(
      plane,
      new T.MeshBasicMaterial({ alphaTest: 0.45, map: t.far.material.map, side: T.DoubleSide }),
      w.trees.length,
    )
    m.count = 0
    m.castShadow = true
    m.layers.set(2)
    w.scene.add(m)
    return m
  })
  w.sun.shadow.camera.layers.enable(2)
  const base = new T.Matrix4(),
    v = vec()
  for (const [x, z, h, hue, outside, trunk] of w.trees) {
    const type = outside && random() < 0.43 ? 3 : Math.floor(random(0, 3))
    const t = trees[type],
      y = fieldHeight(x, z)
    if (!outside) {
      for (let j = 0; j < 2; j++)
        shadows[type].setMatrixAt(
          shadows[type].count++,
          base
            .makeRotationY((j * PI) / 2)
            .scale(v.set(h, h, h))
            .setPosition(x, y, z),
        )
    }
    const m = base
      .makeRotationY(random(0, TAU))
      .scale(v.set(h, h, h))
      .setPosition(x, y, z)
      .clone()
    const color = new T.Color(hue)
    if (type === 3) color.set(0x52794c).multiplyScalar(random(0.72, 1.17))
    items.push({
      trunk,
      x,
      z,
      h,
      y,
      t,
      m,
      color,
      tone: color.clone().multiplyScalar(1.22).lerp(new T.Color(0xffffff), 0.72),
    })
  }
  const outer = new Map()
  const green = [0x819942, 0xa5ad53, 0x66873a, 0x52794c]
  const white = new T.Color(0xffffff)
  let center = ''
  function stream(eye) {
    const a = Math.floor(eye.x / 96),
      b = Math.floor(eye.z / 96)
    const id = a + '/' + b
    if (id === center) return
    center = id
    const keep = new Set()
    for (let i = a - 10; i <= a + 10; i++)
      for (let j = b - 10; j <= b + 10; j++) {
        if (i >= -7 && i < 7 && j >= -7 && j < 7) continue
        const key = i + '/' + j
        keep.add(key)
        if (outer.has(key)) continue
        const stand = grove(i, j).map(({ x, y, z, h, rotation, type, tone }) => {
          const m = new T.Matrix4()
            .makeRotationY(rotation)
            .scale(v.set(h, h, h))
            .setPosition(x, y - 0.08, z)
          const color = new T.Color(green[type]).multiplyScalar(tone)
          return {
            x,
            z,
            h,
            y,
            t: trees[type],
            m,
            color,
            tone: color.clone().multiplyScalar(1.22).lerp(white, 0.72),
          }
        })
        outer.set(key, {
          stand,
          bounds: new T.Sphere(vec(96 * i + 48, fieldHeight(96 * i + 48, 96 * j + 48), 96 * j + 48), 130),
        })
      }
    for (const key of outer.keys()) if (!keep.has(key)) outer.delete(key)
    w.wildStands = outer
  }
  const sphere = new T.Sphere(),
    vp = new T.Matrix4(),
    frustum = new T.Frustum()
  const boundsBox = new T.Box3(),
    treeSize = vec()
  const last = vec(Infinity, Infinity, Infinity),
    direction = vec(),
    look = vec()
  let revision = -1,
    level = -1
  return (quality) => {
    const cam = w.camera,
      eye = cam.position
    cam.getWorldDirection(look)
    if (
      eye.distanceToSquared(last) < 0.96 &&
      direction.dot(look) > 0.9994 &&
      quality === level &&
      revision === w.tracks.version
    )
      return
    revision = w.tracks.version
    last.copy(eye)
    direction.copy(look)
    level = quality
    const radius = [30, 39, 51, 69, 89][quality]
    for (const g of groups) g.count = 0
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    function place(group) {
      for (const { x, y, z, h, t, m, color, tone, trunk } of group) {
        if (trunk && !trunk.on) continue
        sphere.center.set(x, y + h * 0.59, z)
        sphere.radius = h * 0.76 + 4
        const d = eye.distanceToSquared(sphere.center)
        if (d > 956 * 956 || !frustum.intersectsSphere(sphere)) continue
        if (z - sphere.radius > 159) {
          boundsBox.setFromCenterAndSize(sphere.center, treeSize.setScalar(sphere.radius * 2))
          if (behindWall(eye, boundsBox.min, boundsBox.max, 2)) continue
        }
        const { near, branches, far } = t
        if (d < radius * radius && near.count < 512) {
          branches.setMatrixAt(branches.count++, m)
          near.setMatrixAt(near.count, m)
          near.setColorAt(near.count++, color)
        } else {
          if (far.count >= far.instanceMatrix.count) continue
          base.makeScale(h, h, h).setPosition(x, y, z)
          far.setMatrixAt(far.count, base)
          far.setColorAt(far.count++, tone)
        }
      }
    }
    place(items)
    if (w.groundPatches.visible) {
      stream(eye)
      for (const { stand, bounds } of outer.values()) if (frustum.intersectsSphere(bounds)) place(stand)
    }
    for (const g of groups)
      if (g.count) {
        g.instanceMatrix.needsUpdate = true
        if (g.instanceColor) g.instanceColor.needsUpdate = true
      }
  }
}
