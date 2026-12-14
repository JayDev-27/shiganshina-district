import * as T from 'three'
import { vec } from '../core/math.js'

const capacity = 32,
  life = 0.109
const glint = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: T.DoubleSide,
  blending: T.AdditiveBlending,
  vertexShader: `varying vec2 strand;
 void main(){strand=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `varying vec2 strand;
 void main(){
 float u=strand.x,v=clamp(strand.y,0.,1.);
 float filament=pow(u,22.)+.27*pow(max(0.,1.-abs(u-.78)*31.),3.);
 float a=(.36*u*u+.68*filament)*v*v;
 gl_FragColor=vec4(mix(vec3(.17,.63,1.),vec3(.95,1.,1.),filament),a);
 }`,
})
// History is stored in scene coordinates, so a travelling blade leaves
// a ribbon in its wake even while the Scout rolls or changes direction.
function strip(scene) {
  const geo = new T.BufferGeometry(),
    indices = []
  const points = Array.from({ length: capacity }, () => ({ base: vec(), tip: vec(), age: life }))
  const pos = new T.BufferAttribute(new Float32Array(capacity * 6), 3).setUsage(T.DynamicDrawUsage)
  const uv = new T.BufferAttribute(new Float32Array(capacity * 4), 2).setUsage(T.DynamicDrawUsage)
  for (let j = 2; j < 2 * capacity; j += 2) indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
  geo.setAttribute('position', pos)
  geo.setAttribute('uv', uv)
  geo.setIndex(indices)
  const m = new T.Mesh(geo, glint)
  m.visible = m.frustumCulled = false
  scene.add(m)
  let n = 0
  return (blade, dt, emit, reset = false) => {
    if (reset) {
      m.visible = false
      n = 0
      return
    }
    if (!dt) return
    for (let j = 0; j < n; j++) points[j].age += dt
    while (n && points[n - 1].age >= life) n--
    if (emit && blade.visible) {
      const p = points.pop()
      points.unshift(p)
      p.age = 0
      blade.localToWorld(p.base.set(0, -0.024, -0.146))
      blade.localToWorld(p.tip.set(0, -0.024, -0.884))
      if (n && points[1].tip.distanceToSquared(p.tip) > 12) n = 0
      n = Math.min(n + 1, capacity)
    }
    m.visible = n > 1
    if (!m.visible) return
    for (let j = 0; j < n; j++) {
      const { age, base, tip } = points[j],
        v = 1 - age / life
      pos.setXYZ(2 * j, base.x, base.y, base.z)
      pos.setXYZ(2 * j + 1, tip.x, tip.y, tip.z)
      uv.setXY(j * 2, 0, v)
      uv.setXY(j * 2 + 1, 1, v)
    }
    geo.setDrawRange(0, 6 * (n - 1))
    uv.needsUpdate = pos.needsUpdate = true
  }
}
export function trails(scene) {
  const lines = [strip(scene), strip(scene)]
  return {
    reset() {
      for (const line of lines) line(null, 0, false, true)
    },
    update(a, dt) {
      for (const [j, line] of lines.entries()) {
        const blade = a.model.suit.limbs[j].blade
        line(blade, dt, !a.dead && !a.held && a.cut > 0.043 && a.cut < 0.348)
      }
    },
  }
}
