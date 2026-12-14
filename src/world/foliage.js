import { botany } from './botany.js'
import { woodland, leafSpray } from './woodland.js'
import * as T from 'three'
import { PI, rnd, sin, cos, canvas, texture, pick } from '../core/math.js'
import { time } from '../materials/surfaces.js'
import { fieldHeight } from './layout.js'

// Leaf clusters are organic cutouts of small hand-shaped blades. Layering them
// on several axes preserves the outline when the drone flies overhead.
function leafMap(blades = false) {
  const c = canvas(256)
  if (!blades) return texture(leafSpray())
  else {
    for (let i = 0; i < 125; i++) {
      const x = rnd(12, 244),
        h = rnd(55, 245),
        d = rnd(-65, 65)
      const g = c.createLinearGradient(x, 256, x, h)
      g.addColorStop(0, '#494735')
      g.addColorStop(1, pick(['#ffffff', '#eceddc', '#d0cea8']))
      c.fillStyle = g
      c.beginPath()
      c.moveTo(x - 2.3, 258)
      c.quadraticCurveTo(x, 256 - h * 0.7, x + d, 256 - h)
      c.quadraticCurveTo(x + 5, 256 - h * 0.65, x + 3, 258)
      c.fill()
    }
  }
  return texture(c)
}
function canopy(w, items, grass = false) {
  const mat = new T.MeshStandardMaterial({
    map: leafMap(grass),
    side: T.DoubleSide,
    alphaTest: 0.45,
    roughness: 0.94,
  })
  mat.onBeforeCompile = (s) => {
    s.uniforms.clock = time
    s.vertexShader =
      'uniform float clock;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 o=instanceMatrix[3].xyz;
      transformed.x+=uv.y*(.058*sin(clock*1.9+o.z+o.x*.22)+.04*sin(clock*2.6+uv.x*3.+o.x));
      transformed.z+=.18*cos(position.x*4.)*sin(position.y*3.);
    `,
      )
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `
      #include <normal_fragment_begin>
      normal=normalize(normal*.42+mat3(viewMatrix)*vec3(0.,.85,0.));
    `,
    )
  }
  const leaves = new T.InstancedMesh(new T.PlaneGeometry(1, 1, 2, 1), mat, items.length)
  const m = new T.Object3D(),
    color = new T.Color()
  for (const [i, [x, y, z, width, h, rx, ry, shade]] of items.entries()) {
    m.position.set(x, y, z)
    m.rotation.set(rx, ry, 0, 'YXZ')
    m.scale.set(width, h, width)
    m.updateMatrix()
    leaves.setMatrixAt(i, m.matrix)
    leaves.setColorAt(i, color.set(shade).multiplyScalar(rnd(0.89, 1.13)))
  }
  leaves.receiveShadow = true
  leaves.castShadow = false
  w.scene.add(leaves)
  leaves.frustumCulled = false
  const cells = new Map()
  const transforms = leaves.instanceMatrix.array.slice(),
    colors = leaves.instanceColor.array.slice()
  for (const [i, [x, y, z]] of items.entries()) {
    const u = Math.floor(x / 20),
      v = Math.floor(z / 20),
      key = u * 1000 + v
    if (!cells.has(key)) cells.set(key, { bounds: new T.Box3(), indices: [] })
    const cell = cells.get(key)
    cell.bounds.expandByPoint(m.position.set(x, y, z))
    cell.indices.push(i)
  }
  for (const cell of cells.values()) cell.bounds.expandByScalar(6)
  const eye = new T.Vector3(Infinity, 0, 0),
    dir = new T.Vector3(),
    aim = new T.Vector3()
  const frustum = new T.Frustum(),
    vp = new T.Matrix4()
  let revision = -1,
    last = -1
  const refresh = (quality) => {
    const camera = w.camera
    camera.getWorldDirection(aim)
    if (
      last === quality &&
      dir.dot(aim) > 0.9994 &&
      eye.distanceToSquared(camera.position) < 6 &&
      revision === w.tracks.version
    )
      return
    revision = w.tracks.version
    dir.copy(aim)
    eye.copy(camera.position)
    last = quality
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const distance = [47, 66, 97, 146, 199][quality]
    let count = 0
    const matrices = leaves.instanceMatrix.array,
      tints = leaves.instanceColor.array
    for (const cell of cells.values()) {
      if (!frustum.intersectsBox(cell.bounds) || cell.bounds.distanceToPoint(eye) > distance) continue
      for (const i of cell.indices) {
        if (w.tracks.contains(items[i][0], items[i][2])) continue
        for (let j = 0; j < 16; j++) matrices[count * 16 + j] = transforms[i * 16 + j]
        for (let j = 0; j < 3; j++) tints[count * 3 + j] = colors[i * 3 + j]
        count++
      }
    }
    leaves.count = count
    for (const attr of [leaves.instanceMatrix, leaves.instanceColor]) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, count * attr.itemSize)
      attr.needsUpdate = true
    }
  }
  return { mat, refresh }
}
export function greenery(w) {
  const trees = woodland(w)
  const foliage = [],
    grass = []
  for (const [x, z, h, hue, far] of w.trees) {
    if (far) continue
    for (let j = 0; j < 17; j++)
      grass.push([x + rnd(-2, 2), 0.15, z + rnd(-2, 2), 1.31, 0.4, 0, rnd(0, PI), 0xa1ac47])
  }
  for (const { x, z, W, D, yaw, H } of w.houses) {
    const s = pick([-1, 1]),
      a = cos(yaw),
      b = sin(yaw)
    const point = (u, v) => [x + u * a + v * b, z - u * b + v * a]
    for (let i = 0; i < 7; i++) {
      const [px, pz] = point(rnd(0.22, 0.5) * W * s, D * 0.5 + rnd(0.06, 0.43))
      grass.push([
        px,
        0.1,
        pz,
        0.59,
        rnd(0.27, 0.53),
        0,
        yaw + rnd(-0.93, 0.93),
        pick([0x899339, 0xb59753, 0x606d2f]),
      ])
    }
    if (rnd() > 0.34) continue
    for (let j = 0; j < 22; j++) {
      const h = rnd(0.6, H - 0.2),
        u = (W * 0.5 - 0.22 - 0.48 * sin(h * 2.4) - rnd(0, 0.34)) * s
      const [px, pz] = point(u, D * 0.5 + rnd(0.155, 0.27))
      foliage.push([
        px,
        h,
        pz,
        rnd(0.44, 1.41),
        rnd(0.63, 1.77),
        -0.14,
        yaw + rnd(-0.4, 0.4),
        pick([0x88a140, 0x496129, 0x68892e]),
      ])
    }
  }
  for (const [x, z, h] of w.shrubs) {
    const y = fieldHeight(x, z)
    for (let j = 0; j < 13; j++) {
      const a = j * 2.4,
        k = Math.sqrt(j / 13) * h * 0.51
      foliage.push([
        x + k * cos(a),
        y + h * (0.8 - 0.034 * j),
        z + k * sin(a),
        h * 0.96,
        h * 0.9,
        rnd(-0.92, 0.66),
        a,
        pick([0x83a643, 0x426739, 0x789637, 0x668847]),
      ])
    }
  }
  const ivy = canopy(w, foliage),
    lawn = canopy(w, grass, true)
  const plant = botany(w, lawn.mat)
  return (quality) => {
    ivy.refresh(quality)
    lawn.refresh(quality)
    trees(quality)
    plant(quality)
  }
}
