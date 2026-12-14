import * as T from 'three'

// At street distances most fingers, pleats and hair strands are sub-pixel.
// Cluster in joint space so the cheaper shell still follows all 18 joints.
export function streetRig(near, skin, select = (m) => m.material === skin) {
  const parts = []
  const joints = [],
    pos = [],
    norm = [],
    color = [],
    bind = [],
    idx = []
  near.traverse((m) => {
    if (!m.isMesh || !select(m)) return
    const node = m.parent
    if (!joints.includes(node)) joints.push(node)
    const joint = joints.indexOf(node)
    parts.push(m)
    const g = m.geometry,
      { position: p, normal: n, color: c } = g.attributes
    const cell = skin ? (m.parent.parent === near ? 0.019 : 0.0145) : 0.014
    const groups = new Map(),
      map = new Uint32Array(p.count)
    for (let j = 0; j < p.count; j++) {
      const x = p.getX(j),
        y = p.getY(j),
        z = p.getZ(j)
      const k = (Math.round(x / cell) * 512 + Math.round(y / cell)) * 512 + Math.round(z / cell)
      let b = groups.get(k)
      if (!b) {
        b = { index: pos.length / 3, count: 0 }
        groups.set(k, b)
        pos.push(0, 0, 0)
        norm.push(0, 0, 0)
        color.push(0, 0, 0)
        bind.push(joint)
      }
      const l = b.index * 3
      pos[l] += x
      pos[l + 1] += y
      pos[l + 2] += z
      for (let a = 0; a < 3; a++) {
        norm[l + a] += n.array[j * 3 + a]
        color[l + a] += c.array[j * 3 + a]
      }
      map[j] = b.index
      b.count++
    }
    for (const { count, index } of groups.values()) {
      const k = index * 3
      const inv = 1 / (Math.hypot(norm[k], norm[k + 1], norm[k + 2]) || 1)
      for (let a = 0; a < 3; a++) {
        pos[k + a] /= count
        norm[k + a] *= inv
        color[k + a] /= count
      }
    }
    const index = g.index?.array
    for (let j = 0; j < (index?.length ?? p.count); j += 3) {
      const a = map[index ? index[j] : j],
        b = map[index ? index[j + 1] : j + 1],
        c = map[index ? index[j + 2] : j + 2]
      if (a !== b && b !== c && c !== a) idx.push(a, b, c)
    }
  })
  if (joints.length > 24) throw Error('Joint limit exceeded')
  const bones = Array.from({ length: 24 }, () => new T.Matrix4())
  const geo = new T.BufferGeometry()
  geo.setIndex(idx)
  for (const [k, v] of Object.entries({ position: pos, normal: norm, color, jointIndex: bind }))
    geo.setAttribute(k, new T.Float32BufferAttribute(v, k === 'jointIndex' ? 1 : 3))
  geo.boundingSphere = new T.Sphere(new T.Vector3(0, 0.88, 0), 1.48)
  const mat = new T.MeshLambertMaterial({ vertexColors: true })
  mat.onBeforeCompile = (s) => {
    s.uniforms.jointMatrices = { value: bones }
    s.vertexShader =
      'attribute float jointIndex; uniform mat4 jointMatrices[24];\n' +
      s.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\nmat4 bone=jointMatrices[int(jointIndex)]; objectNormal=mat3(bone)*objectNormal;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ntransformed=(bone*vec4(transformed,1.)).xyz;',
        )
  }
  const body = new T.Mesh(geo, mat),
    inv = new T.Matrix4()
  body.receiveShadow = true
  near.add(body)
  return (enabled) => {
    body.visible = enabled
    if (enabled) {
      near.updateWorldMatrix(true, true)
      inv.copy(near.matrixWorld).invert()
      if (skin) mat.emissive.copy(skin.emissive)
    }
    for (const m of parts) m.visible = !enabled
    if (enabled)
      for (let i = 0; i < joints.length; i++) {
        const m = joints[i]
        bones[i].multiplyMatrices(inv, m.matrixWorld)
      }
  }
}
