import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { time, night } from '../materials/surfaces.js'
import { mesh, vec, PI, TAU, seeded, sin, cos } from '../core/math.js'
import { gravity, spout, waves, waveHeight, waterline } from './hydraulics.js'

import { currentMap, disturbances, canalShader } from './current.js'
// Derivatives use the same wave equations as displacement and boat buoyancy.
const field = `
uniform float clock, basin;
vec3 wave(vec2 p,vec2 k,float a,float speed,float phi){
 float d=dot(k,p)-speed*clock+phi;
 return a*vec3(sin(d),cos(d)*k);
}
vec3 surface(vec2 p){
 return (${waves.map(([u, v, a, w, b]) => 'wave(p,vec2(' + u + ',' + v + '),' + a + ',' + w + ',' + b + ')').join('+')})*mix(1.,.19,basin);
}
varying vec3 point;
varying vec4 projected;
`
const vertexShader =
  field +
  `
uniform mat4 reflection;
void main(){
 point=(modelMatrix*vec4(position,1.)).xyz;
 projected=reflection*vec4(point,1.);
 point.y+=surface(point.xz).x;
 gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
}`
const fragmentShader =
  field +
  `
uniform sampler2D mirror;
uniform float dark,live,density;
uniform vec3 sun,sky,lightColor;
void main(){
 vec2 p=point.xz;
 vec3 eye=normalize(cameraPosition-point);
 float dist=distance(cameraPosition,point);
 vec3 h=surface(p);
 h+=wave(p,vec2(12.,22.),.00157,14.,.3)+wave(p,vec2(37.,-19.),.00086,19.,1.3);
 float bank=abs(p.x+32.);
 float foam=0.;
 if(basin>.5&&length(p)<3.){
   // Fold polar coordinates into nine identical sectors, one per spout.
   float a=mod(atan(p.x,p.y)+.349066,.698132)-.349066;
   vec2 impact=vec2(sin(a),cos(a))*length(p)-vec2(0.,2.063);
   float r=length(impact);
   float falloff=exp(-r*3.75);
   float rings=cos(51.*r-16.*clock+1.3*sin(clock*3.7));
   h.yz+=normalize(impact+vec2(.001))*falloff*(.32*rings+.17*cos(91.*r-clock*27.));
   foam=falloff*max(0.,.42+.25*rings+.28*sin(p.x*72.+clock*15.)*cos(p.y*67.));
   foam+=.67*(1.-smoothstep(.03,.15,r));

 }
 vec3 n=normalize(vec3(-h.y,1.,-h.z));
 float nv=clamp(dot(n,eye),0.,1.);
 vec3 ray=reflect(-eye,n);
 float fresnel=.115+.83*pow(1.-nv,4.);
 vec3 reflection=sky*(.43+.84*max(ray.y,0.));
 float scatter=.46+.23*sin(p.x*3.+sin(p.y*4.2+clock)+h.y*18.)+.23*sin(p.y*1.3+h.z*13.);
 vec3 tint=mix(vec3(.017,.118,.148),vec3(.074,.38,.346),scatter);
 tint*=mix(1.-.58*smoothstep(3.,4.8,bank),1.2,basin);
 tint*=1.-.9*dark;
 float spec=pow(max(0.,dot(ray,normalize(sun))),413.);
 vec3 col=mix(tint,reflection,clamp(fresnel+.18,0.,1.))+lightColor*spec*4.;
 col+=smoothstep(.916,.999,ray.y)*.29*(1.-dark);
 col=mix(col,vec3(.84,1.,1.)*(1.-.84*dark),clamp(foam,0.,1.));
 gl_FragColor=vec4(mix(sky,col,exp(-density*density*dist*dist)),1.);
}`

// Reflect across the horizontal canal plane. The third projection row
// moves the near plane onto the water to discard submerged masonry.
function reflector(w, uniforms, liquid, target) {
  const reflected = new T.PerspectiveCamera(),
    dir = vec(),
    plane = new T.Plane(),
    clip = new T.Vector4(),
    q = new T.Vector4()
  const { renderer } = w.fx
  return (quality) => {
    const { camera, scene } = w,
      eye = camera.position
    uniforms.live.value = 0
    if (
      quality < 1 ||
      eye.y < waterline ||
      eye.y > 43 ||
      Math.abs(eye.x + 32) > 18 ||
      eye.z > 102 ||
      eye.z < -154
    )
      return
    const size = [256, 448, 768, 1024, 1280][quality]
    const height = Math.round(size / Math.max(1, camera.aspect))
    if (target.width !== size || target.height !== height) target.setSize(size, height)
    reflected.copy(camera)
    reflected.position.y = 2 * waterline - eye.y
    camera.getWorldDirection(dir)
    dir.y *= -1
    reflected.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    reflected.up.y *= -1
    reflected.lookAt(dir.add(reflected.position))
    reflected.updateMatrixWorld()
    plane.setComponents(0, 1, 0, -waterline).applyMatrix4(reflected.matrixWorldInverse)
    clip.set(...plane.normal.toArray(), plane.constant)
    const pr = reflected.projectionMatrix
    q.set(Math.sign(clip.x), Math.sign(clip.y), 1, 1).applyMatrix4(reflected.projectionMatrixInverse)
    if (clip.dot(q) < 0.0001) return
    clip.multiplyScalar(2 / clip.dot(q))
    const e = pr.elements
    e[2] = clip.x
    e[6] = clip.y
    e[10] = clip.z + 1
    e[14] = clip.w
    reflected.projectionMatrixInverse.copy(pr).invert()
    uniforms.reflection.value.multiplyMatrices(pr, reflected.matrixWorldInverse)
    const previous = renderer.getRenderTarget()
    liquid.visible = false
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, reflected)
      uniforms.live.value = Math.min(
        1,
        (18 - Math.abs(eye.x + 32)) / 4,
        (43 - eye.y) / 8,
        (eye.z + 154) / 10,
        (102 - eye.z) / 10,
      )
    } finally {
      renderer.setRenderTarget(previous)
      liquid.visible = true
    }
  }
}
function jets(group) {
  const strokes = [],
    random = seeded(1107),
    spray = []
  for (const tier of [0, 1]) {
    const impact = tier ? 1.24 : 2.063,
      level = tier ? 2.68 : 0.87
    for (let i = 0; i < 9; i++) {
      const a = (i * TAU) / 9
      const arc = spout(tier ? 4.337 : 2.676, level - 0.018, tier ? 0.879 : 1.436, impact, random(0.37, 0.63))
      const points = Array.from({ length: 25 }, (_, j) => {
        const [r, y] = arc.at((arc.duration * j) / 24)
        return vec(r * sin(a), y, r * cos(a))
      })
      const g = new T.TubeGeometry(new T.CatmullRomCurve3(points), 26, tier ? 0.023 : 0.036, 8, false)
      // The stream narrows as gravity accelerates the flow.
      const p = g.attributes.position
      for (let j = 0; j < p.count; j++) {
        const u = g.attributes.uv.getX(j)
        const mid = g.parameters.path.getPointAt(u)
        const v = vec()
          .fromBufferAttribute(p, j)
          .lerp(mid, 0.47 * Math.sqrt(u))
        p.setXYZ(j, v.x, v.y, v.z)
      }
      strokes.push(g)
      for (let j = 0; j < 37; j++) {
        const speed = random(0.32, 1.87),
          angle = random(0, TAU),
          size = random(0.006, 0.022)
        spray.push([
          impact * sin(a),
          level,
          impact * cos(a),
          speed,
          random(),
          cos(angle) * speed * 0.68,
          sin(angle) * speed * 0.68,
          size,
        ])
      }
    }
  }
  const streams = mesh(
    group,
    mergeGeometries(strokes),
    new T.MeshPhysicalMaterial({
      color: 0x9ad7dd,
      roughness: 0.11,
      transparent: true,
      opacity: 0.78,
      metalness: 0.12,
      clearcoat: 1,
    }),
  )
  streams.material.onBeforeCompile = (s) => {
    s.uniforms.clock = time
    s.vertexShader =
      'uniform float clock; varying float flow;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    flow=sin(uv.x*52.-clock*21.+sin(uv.x*17.-clock*13.)*1.3+uv.y*12.566);
    transformed+=normal*(flow*.003+uv.x*.0035*sin(uv.x*77.-clock*32.));`,
      )
    s.fragmentShader =
      'varying float flow;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    outgoingLight*=.58+.43*smoothstep(-.45,.58,flow)+.48*smoothstep(.8,.99,flow);
    #include <opaque_fragment>`,
      )
  }
  const drops = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ color: 0xd5f7ff, roughness: 0.16 }),
    spray.length,
  )
  group.add(drops)
  drops.frustumCulled = false
  const m = new T.Matrix4()
  return (clock, close) => {
    drops.visible = close
    if (!close) return
    spray.forEach(([x, y, z, v, phase, dx, dz, r], i) => {
      const period = (2 * v) / gravity,
        t = (clock + phase) % period
      drops.setMatrixAt(
        i,
        m.makeScale(r, r * 1.43, r).setPosition(x + dx * t, y + v * t - 0.5 * gravity * t * t, z + dz * t),
      )
    })
    drops.instanceMatrix.needsUpdate = true
  }
}
export function water(w) {
  const liquid = new T.Group(),
    target = new T.WebGLRenderTarget(512, 368, { type: T.HalfFloatType })
  w.scene.add(liquid)
  w.batch.mirror = {
    flip: new T.Matrix4().makeScale(1, -1, 1).setPosition(0, 2 * waterline, 0),
    frustum: new T.Frustum(),
    active: (x, y, z, quality) => quality > 0 && Math.abs(x + 32) < 26 && y < 51 && z > -162 && z < 110,
  }
  const wake = disturbances(w, liquid)
  const uniforms = {
    current: { value: currentMap() },
    wakes: { value: wake.rings },
    clock: time,
    dark: night,
    sky: { value: w.scene.fog.color },
    sun: { value: w.sun.position },
    lightColor: { value: w.sun.color },
    density: { value: 0 },
    mirror: { value: target.texture },
    live: { value: 0 },
    reflection: { value: new T.Matrix4() },
  }
  const material = (basin) =>
    new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...uniforms, basin: { value: basin } } })
  const pool = material(1)
  const canal = new T.ShaderMaterial({
    vertexShader,
    fragmentShader: field + canalShader,
    uniforms: { ...uniforms, basin: { value: 0 } },
    transparent: true,
    depthWrite: true,
  })
  const sheet = mesh(
    liquid,
    new T.PlaneGeometry(10, 208, 44, 896).rotateX(-PI / 2),
    canal,
    -32,
    waterline,
    -26,
  )
  sheet.renderOrder = -3
  // PlaneGeometry indexes consecutive rows from north to south. Clip
  // against the camera planes expanded by the canal width and wave height.
  const view = new T.Frustum(),
    projection = new T.Matrix4()
  function visibleWater(camera) {
    camera.updateMatrixWorld()
    view.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    let lo = -130,
      hi = 78
    for (const { normal: n, constant } of view.planes) {
      const margin = constant - 32 * n.x + waterline * n.y + 5 * Math.abs(n.x) + 0.06 * Math.abs(n.y)
      if (n.z > 0) lo = Math.max(lo, -margin / n.z)
      else if (n.z < 0) hi = Math.min(hi, -margin / n.z)
      else if (margin < 0) return false
      if (lo > hi) return false
    }
    const row = 44 * 6
    const start = Math.floor(((lo + 130) * 896) / 208)
    const end = Math.ceil(((hi + 130) * 896) / 208)
    sheet.geometry.setDrawRange(row * start, row * (end - start))
    return true
  }
  for (const [x, z, r, y] of [[0, 0, 2.78, 0.87], [0, 0, 1.42, 2.674], [0, 0, 0.88, 4.337], ...w.wells]) {
    mesh(liquid, new T.RingGeometry(0.001, r, 72, 20).rotateX(-PI / 2), pool, x, y, z)
  }
  const reflect = reflector(w, uniforms, liquid, target)
  const splash = jets(liquid)
  w.water = uniforms
  return (quality) => {
    const t = time.value,
      eye = w.camera.position
    uniforms.density.value = w.scene.fog.density
    wake.update(t)
    splash(t, eye.lengthSq() < 35 * 35)
    for (const hull of w.boats) {
      const { x, z } = hull.position
      hull.visible = eye.distanceToSquared(hull.position) < 230 * 230
      if (!hull.visible) continue
      const h = (dx, dz) => waveHeight(x + dx, z + dz, t)
      hull.position.y = (h(0, 2) + h(0, -2) + h(0, 0)) * 0.333
      hull.rotation.x = (h(0, -2) - h(0, 2)) * 0.25
      hull.rotation.z = (h(1, 0) - h(-1, 0)) * 0.5
    }
    sheet.visible = visibleWater(w.camera)
    reflect(sheet.visible ? quality : 0)
  }
}
