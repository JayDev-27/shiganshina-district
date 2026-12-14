import { damagedGate } from './gatehouse.js'
import { fire } from './fire.js'
import * as T from 'three'
import { sin, cos, rnd, vec, canvas, texture, mesh } from '../core/math.js'
import { Batch } from '../core/batch.js'
import { night } from '../materials/surfaces.js'
function particles(scene, amount, size, color, opacity, add = false) {
  const c = canvas(96),
    gradient = c.createRadialGradient(48, 48, 0, 48, 48, 48)
  gradient.addColorStop(0, '#fff')
  gradient.addColorStop(0.4, '#ffffff84')
  gradient.addColorStop(1, '#ffffff00')
  c.fillStyle = gradient
  c.fillRect(0, 0, 96, 96)
  const geo = new T.BufferGeometry(),
    p = new T.BufferAttribute(new Float32Array(amount * 3), 3)
  geo.setAttribute('position', p)
  const o = new T.Points(
    geo,
    new T.PointsMaterial({
      map: texture(c),
      color,
      size,
      opacity,
      transparent: true,
      depthWrite: false,
      blending: add ? T.AdditiveBlending : T.NormalBlending,
    }),
  )
  o.frustumCulled = false
  scene.add(o)
  return p
}
export function atmosphere(w) {
  const { scene, smoke } = w
  const ruins = (w.ruins = new T.Group())
  scene.add(ruins)
  ruins.visible = w.breach = false
  const b = new Batch(ruins, w.mat),
    f = b.frame()
  for (let i = 0; i < 147; i++) {
    const x = (i % 2 ? -1 : 1) * rnd(6.85, 10.2),
      z = rnd(139, 161)
    f.part(
      'rock',
      x,
      0.18,
      z,
      rnd(0.48, 2.2),
      rnd(0.51, 1.87),
      rnd(1, 2.9),
      0x95877b,
      7,
      0,
      rnd(0, 3),
      rnd(0, 3),
    )
    if (i % 6 === 0) f.box(x, 0.74, z, 0.41, 0.37, rnd(3, 7), 0x583825, 1, 0, 0.3, rnd(-0.9, 0.91), rnd(0, 3))
  }
  damagedGate(b)
  b.finish()
  const ash = particles(ruins, 190, 13, 0x393738, 0.53),
    heat = particles(ruins, 500, 2, 0xff5611, 0.32, true)
  const flame = new T.PointLight(0xff620f, 0, 29)
  flame.position.set(0, 4, 144)
  ruins.add(flame)
  const flares = [
    [-6, 146],
    [8, 152],
    [17, 128],
    [-13, 117],
    [7, 138],
  ]
  w.fires = new T.Group()
  ruins.add(w.fires)
  for (const [x, z] of flares)
    for (let i = -1; i <= 1; i++)
      fire(w.fires, x + i * 1.33, 0.14, z + cos(i), 3.68, 5.4 + sin(i) * 2, i * 0.6)
  const vapor = particles(scene, smoke.length * 18, 3.22, 0xf3e6cf, 0.062)
  const dust = particles(scene, 440, 0.041, 0xffdb84, 0.62, true)
  const pivots = Array.from({ length: dust.count }, () => vec(rnd(-8, 8), rnd(-5, 6), rnd(-8, 8)))
  const birds = new T.BufferGeometry(),
    verts = new T.Float32BufferAttribute(new Float32Array(42 * 18), 3)
  birds.setAttribute('position', verts)
  const flock = mesh(scene, birds, new T.MeshBasicMaterial({ color: 0x342e29, side: T.DoubleSide }))
  flock.frustumCulled = false
  const paths = Array.from({ length: 42 }, (_, i) => [rnd(0, 6), rnd(-15, 14), rnd(-3.9, 5.1), rnd(-6.1, 6)])
  return (t) => {
    for (let i = 0; i < vapor.count; i++) {
      const v = smoke[Math.floor(i / 18)],
        age = (i / 18 + t * 0.079 + v.z * 0.004 + 0.7) % 1
      vapor.setXYZ(
        i,
        v.x + age * age * 3.9 + sin(t * 1.14 + i) * age * 0.56,
        v.y + age * 7.72,
        v.z + sin(i + t) * age * 0.86,
      )
    }
    vapor.needsUpdate = true
    for (let i = 0; i < dust.count; i++) {
      const p = pivots[i],
        c = w.camera.position
      dust.setXYZ(
        i,
        c.x + p.x + 0.63 * sin(t * 0.56 + i),
        c.y + p.y + 0.62 * cos(t * 0.79 + i),
        c.z + p.z + 0.63 * sin(i * t * 0.001),
      )
    }
    dust.needsUpdate = true
    if (w.breach) {
      flame.intensity = 170 + sin(t * 18) * 45
      for (const p of [ash, heat]) {
        const fire = p === heat
        for (let i = 0; i < p.count; i++) {
          const [x, z] = flares[i % 5],
            age = (i * 0.61803 + t * (fire ? 0.79 : 0.13)) % 1
          p.setXYZ(
            i,
            x + 3.8 * cos(i * 3.1) + (fire ? 0 : age * 18),
            0.29 + (fire ? 6 + sin(i * 9 + t * 8) : 55) * age,
            z + sin(17 * i) * 2.4,
          )
        }
        p.needsUpdate = true
      }
    }
    for (let i = 0; i < 42; i++) {
      const [k, u, v, d] = paths[i],
        a = t * 0.086 + Math.floor(i / 7) * 1.03,
        r = 51 + u
      const x = cos(a) * r + d,
        y = 38 + Math.floor(i / 7) * 4 + v + sin(t * 0.6 + k),
        z = sin(a) * r + u
      for (let j = 0; j < 2; j++) {
        const ix = i * 6 + 3 * j,
          f = j * 2 - 1
        verts.setXYZ(ix, x, y, z)
        verts.setXYZ(ix + 1, x + 0.14, y + 0.12, z + 0.44)
        verts.setXYZ(ix + 2, x + f * 1.14, y + 0.24 + 0.38 * sin(t * 5 + k), z + 0.39)
      }
    }
    verts.needsUpdate = true
    flock.visible = night.value < 0.5
  }
}
