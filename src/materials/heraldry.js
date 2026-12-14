import * as T from 'three'
import { canvas, texture, mesh, PI } from '../core/math.js'
import { time } from './surfaces.js'
const marks = []
export function crest(type = 0) {
  if (marks[type]) return marks[type]
  const c = canvas(384, 512)
  const path = (d, fill, edge, w = 5) => {
    const p = new Path2D(d)
    c.fillStyle = fill
    c.fill(p)
    if (edge) {
      c.strokeStyle = edge
      c.lineWidth = w
      c.stroke(p)
    }
  }
  const ivory = '#fff5d4',
    ink = '#202b34',
    gold = '#edc680'
  c.translate(192, 252)
  path('M-154 -157 L0 -190 L154 -157 V42 Q150 145 0 216 Q-150 145 -154 42Z', ink, ivory, 13)
  path(
    'M-135 -141 L0 -169 L135 -141 V39 Q130 126 0 194 Q-130 126 -135 39Z',
    ['#426170', '#803431', '#344656', '#183b3e'][type],
    gold,
    4,
  )
  if (type === 3) {
    path('M-117 74 L-51 -18 L-16 29 L32 -39 L119 75 L0 154Z', '#83af9f', ink, 7)
    path('M0 -140 L23 -40 L105 -13 L24 12 L0 124 L-24 12 L-104 -13 L-23 -40Z', gold, ink, 8)
    path('M0 -118 L0 -12 L89 -12 L18 -32Z M0 101 L0 -12 L-89 -12 L-18 7Z', ivory)
    path('M0 -35 L22 -12 L0 11 L-22 -12Z', ink, ivory, 4)
  } else if (!type) {
    for (const d of [-1, 1]) {
      c.save()
      c.scale(d, 1)
      for (let i = 0; i < 8; i++) {
        c.save()
        c.translate(0, i * 28)
        c.scale(1 - i * 0.051, 1)
        path('M-34 8 Q36 -45 158 -180 Q151 -102 98 -56 L35 3 L-28 34Z', d === 1 ? ivory : '#8fc1dd', ink, 6)
        c.restore()
      }
      c.restore()
    }
  } else if (type === 1) {
    for (const d of [-1, 1]) {
      c.save()
      c.scale(d, 1)
      path('M-47 156 Q0 74 42 -33 Q99 -31 119 -8 L70 1 L80 46 L33 20 L-33 162Z', gold, ink)
      c.translate(52, -55)
      for (let j = 0; j < 6; j++) {
        c.rotate(PI / 3)
        path('M0 0 Q-55 -40 -4 -67 Q49 -68 0 0', ivory, ink)
      }
      path('M0 -34 L36 -9 L19 30 L-22 26 L-34 -12Z', '#bc5341', ink)
      c.restore()
    }
  } else {
    path(
      'M-106 82 V-62 H-85 V-31 H-49 V-55 H-24 V-97 H24 V-55 H49 V-31 H85 V-62 H106 V82 H34 V30 A34 34 0 0 0 -34 30 V82Z',
      ivory,
      ink,
    )
    path('M0 -156 L18 -125 L0 -105 L-18 -125Z', gold)
  }
  return (marks[type] = texture(c))
}
const fabric = new Map()
export function banner(parent, x, y, z, width, height, yaw, type = 1) {
  if (!fabric.has(type)) {
    const c = canvas(256, 512)
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(256, 0)
    c.lineTo(256, 455)
    c.lineTo(128, 512)
    c.lineTo(0, 455)
    c.closePath()
    c.clip()
    c.fillStyle = ['#254439', '#8e271e', '#243851'][type]
    c.fillRect(0, 0, 256, 512)
    c.drawImage(crest(type).image, 14, 70, 228, 304)
    for (const k of [7, 14]) {
      c.strokeStyle = '#eab969'
      c.lineWidth = k === 7 ? 5 : 2
      c.beginPath()
      c.moveTo(k, 0)
      c.lineTo(k, 455 - k * 0.7)
      c.lineTo(128, 512 - k)
      c.lineTo(256 - k, 455 - k * 0.7)
      c.lineTo(256 - k, 0)
      c.stroke()
    }
    for (let i = 0; i < 256; i++) {
      c.fillStyle = 'rgba(0,0,0,' + (0.105 + 0.092 * Math.sin(i * 0.098)) + ')'
      c.fillRect(i, 0, 1, 512)
    }
    const m = new T.MeshStandardMaterial({ map: texture(c), alphaTest: 0.45, side: T.DoubleSide })
    m.onBeforeCompile = (s) => {
      s.uniforms.clock = time
      s.vertexShader =
        'uniform float clock;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        transformed.z+=(1.-uv.y)*(.25*sin(clock*2.1+uv.x*9.+uv.y*7.+modelMatrix[3].x)+.28);
      `,
        )
    }
    fabric.set(type, m)
  }
  const flag = mesh(parent, new T.PlaneGeometry(width, height, 14, 20), fabric.get(type), x, y, z)
  flag.rotation.y = yaw
  flag.receiveShadow = true
  return flag
}
