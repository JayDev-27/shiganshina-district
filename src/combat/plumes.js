import * as T from 'three'
import { vec, seeded, smoothstep, sin, cos } from '../core/math.js'

// A periodic density field shared by all puffs. Octaves are packed into
// one texture so the two moving layers cost two filtered reads per pixel.
function turbulence() {
  const n = 256
  const data = new Uint8Array(n * n * 4),
    r = seeded(2313)
  const values = Float32Array.from({ length: n * n }, () => r(-1, 1))
  function at(x, y, k) {
    x *= k
    y *= k
    const i = Math.floor(x),
      j = Math.floor(y)
    const a = smoothstep(x - i, 0, 1),
      b = smoothstep(y - j, 0, 1)
    const get = (u, v) => values[(v % k) * n + (u % k)]
    return (
      (1 - b) * ((1 - a) * get(i, j) + a * get(i + 1, j)) +
      b * ((1 - a) * get(i, j + 1) + a * get(i + 1, j + 1))
    )
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4
      const u = x / n,
        v = y / n
      for (let c = 0; c < 3; c++) {
        let f = 0
        for (let j = 0; j < 6; j++) f += at(u + 0.23 * c, v + 0.48 * c, 4 << j) * 0.54 ** j
        data[i + c] = Math.min(255, Math.max(0, 128 + 77 * f))
      }
      data[i + 3] = 255
    }
  const t = new T.DataTexture(data, n, n)
  t.generateMipmaps = true
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.needsUpdate = true
  return t
}

const vertexShader = `
  attribute vec4 cloud;
  varying vec4 state;
  varying vec2 coord;
  varying float soften;
  void main(){
    state=cloud;
    coord=position.xy*2.;
    vec4 center=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.);
    float radius=instanceMatrix[0][0];
    soften=smoothstep(.12,1.3,-center.z/radius);
    center.xy+=coord*radius;
    gl_Position=projectionMatrix*center;
  }`
const fragmentShader = `
  uniform sampler2D field;
  varying vec4 state;
  varying vec2 coord;
  varying float soften;
  void main(){
    float age=state.x, seed=state.y, dust=state.z;
    vec2 q=coord;
    float a=seed*17.+age*.62;
    vec2 p=mat2(cos(a),sin(a),-sin(a),cos(a))*q;
    vec3 flow=texture2D(field,p*.36+seed+vec2(0.,age*-.31)).rgb;
    vec3 noise=texture2D(field,p*.68+flow.xy*.19+age*.125).rgb;
    float radial=1.-dot(q,q);
    float mass=radial-.43+.85*(flow.r-.5)+.48*(noise.g-.5)+.28*(flow.b-.5);
    float density=smoothstep(-.15,.62,mass)*smoothstep(0.,.36,radial);
    float light=clamp(.64+.37*q.y-.16*q.x+.58*(flow.b-.5)+.5*(noise.b-.5)-.28*mass,0.,1.);
    vec3 cool=mix(vec3(.24,.29,.34),vec3(1.36,1.37,1.36),light);
    vec3 ash=mix(vec3(.137,.083,.06),vec3(1.01,.78,.53),light);
    vec3 rgb=mix(cool,ash,dust);
    rgb+=vec3(.42,.285,.149)*pow(max(0.,1.-abs(mass)*2.),2.)*light;
    gl_FragColor=vec4(rgb,soften*density*state.w);
  }`

export class Plumes {
  constructor(w) {
    const n = 256
    const plane = new T.PlaneGeometry()
    this.state = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4)
    plane.setAttribute('cloud', this.state)
    this.mesh = new T.InstancedMesh(
      plane,
      new T.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: { field: { value: turbulence() } },
        transparent: true,
        depthWrite: false,
      }),
      n,
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
    w.scene.add(this.mesh)
    this.pool = Array.from({ length: n }, () => ({ life: 0, pos: vec(), v: vec() }))
    this.ordered = []
    this.matrix = new T.Matrix4()
    this.clear()
  }
  clear() {
    this.mesh.visible = false
    this.r = seeded(1628)
    this.cursor = 0
    for (const p of this.pool) p.life = 0
  }
  add(x, y, z, vx, vy, vz, size, life, dust = false, strength = 0.48) {
    const p = this.pool[this.cursor++ % this.pool.length]
    p.pos.set(x, y, z)
    p.v.set(vx, vy, vz)
    p.seed = this.r()
    p.size = size
    p.age = 0
    p.life = life
    p.dust = dust
    p.strength = strength
  }
  update(dt, camera) {
    const sorted = this.ordered
    sorted.length = 0
    for (const p of this.pool) {
      if (!p.life) continue
      p.age += dt
      if (p.age > p.life) {
        p.life = 0
        continue
      }
      const a = p.age,
        phase = p.seed * 27
      // Jets lose their initial pressure. The hot core rises as the
      // colder debris cloud rolls along the street and spreads laterally.
      const drag = Math.exp(-dt * (p.dust ? 0.98 : 1.21))
      p.v.multiplyScalar(drag)
      p.v.x += dt * (1.36 + 3.4 * sin(phase + 3.3 * a))
      p.v.y += dt * (p.dust ? 0.47 : 6.9) + dt * 1.31 * cos(phase + 2.6 * a)
      p.pos.addScaledVector(p.v, dt)
      p.pos.y = Math.max(p.pos.y, 0.46)
      p.d = camera.position.distanceToSquared(p.pos)
      sorted.push(p)
    }
    sorted.sort((a, b) => b.d - a.d)
    const m = this.mesh
    m.count = sorted.length
    m.visible = m.count > 0
    for (let i = 0; i < sorted.length; i++) {
      const p = sorted[i],
        a = p.age / p.life
      const size = p.size * (0.23 + 1.02 * Math.sqrt(a))
      const fade = smoothstep(a, 0, 0.11) * (1 - smoothstep(a, 0.32, 1))
      m.setMatrixAt(i, this.matrix.makeScale(size, size, size).setPosition(p.pos))
      this.state.setXYZW(i, a, p.seed, +p.dust, fade * p.strength)
    }
    m.instanceMatrix.needsUpdate = this.state.needsUpdate = true
  }
}
