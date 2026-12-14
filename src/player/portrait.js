import * as T from 'three'
import { canvas, texture, PI, TAU, vec, cos, sin, lerp, clamp, mesh } from '../core/math.js'
import { time } from '../materials/surfaces.js'
import { Sculpt, loft, geometry } from './sculpt.js'

function paintFace(style) {
  const { skin, hair, iris, beard, feminine, older } = style
  // A cylindrical portrait atlas. Eyes are constructed from quadratic lids,
  // iris fibres and a pair of wet highlights, with a second closed-eye frame.
  const c = canvas(1024, 1024)
  const colour = (v) => '#' + new T.Color(v).getHexString()
  const brush = (d, b, width = 0) => {
    const p = new Path2D(d)
    if (width) {
      c.strokeStyle = b
      c.lineWidth = width
      c.stroke(p)
    } else {
      c.fillStyle = b
      c.fill(p)
    }
  }
  function oval(x, y, w, h, fill) {
    c.fillStyle = fill
    c.beginPath()
    c.ellipse(x, y, w, h, 0, 0, TAU)
    c.fill()
  }
  function diffuse(x, y, w, h, color) {
    c.save()
    c.translate(x, y)
    c.scale(w, h)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, color)
    g.addColorStop(1, '#ad483400')
    oval(0, 0, 1, 1, g)
    c.restore()
  }
  for (let closed = 0; closed < 2; closed++) {
    c.save()
    c.translate(512, 512 * closed + 256)
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.fillStyle = colour(skin)
    c.fillRect(-512, -256, 1024, 512)
    const shade = c.createLinearGradient(-305, 0, 305, 0)
    for (const [p, col] of [
      [0, '#642d2b65'],
      [0.28, '#a3342714'],
      [0.47, '#fff2d526'],
      [0.68, '#fff2d50a'],
      [1, '#5627266b'],
    ])
      shade.addColorStop(p, col)
    c.fillStyle = shade
    c.fillRect(-512, -256, 1024, 512)
    diffuse(0, -147, 246, 147, '#78332795')
    diffuse(0, 204, 178, 55, '#9f39335e')
    diffuse(0, 55, 22, 21, '#c04e3b6c')
    // Hard fringe shadows under the softer occlusion, ink under the chin.
    brush(
      'M-265 -90 L-140 -64 L-104 -28 L-117 -77 L-55 -40 L-78 -81 L5 -42 L-4 -86 L74 -32 L68 -69 L137 -19 L132 -66 L247 -105 V-202 H-265 Z',
      '#50213439',
    )
    brush('M-202 80 Q-131 179 0 209 Q126 191 201 82 V256H-202Z', '#ae4d3335')
    const ink = '#261820'
    if (beard) {
      c.save()
      c.globalAlpha = 0.74
      brush(
        'M-272 -30Q-213 63 -124 117L-74 97Q-35 71 0 85Q35 71 74 97L124 117Q213 63 272 -30L275 255H-275Z',
        colour(hair),
      )
      c.globalAlpha = 0.78
      for (let i = -190; i <= 190; i += 3)
        brush('M' + i + ' ' + (144 + 22 * sin(i * 8)) + 'l' + -i * 0.049 + ' 65', '#19131b77', 1.43)
      c.restore()
    }
    for (const side of [-1, 1]) {
      c.save()
      c.scale(side, 1)
      diffuse(94, 44, 73, 38, feminine ? '#da4b4361' : '#c449373b')
      diffuse(69, -18, 53, 41, '#7333324e')
      brush('M8 62Q14 57 19 62L12 64Z', '#7c3832aa')
      if (older) {
        brush('M40 67Q68 92 66 124M117 10L140 8M117 15L139 22M58 32Q86 42 108 27', '#79332580', 1.36)
      }
      c.save()
      c.translate(1.3 * sin(style.cut * 3.1), 4)
      c.rotate((older ? 0.063 : feminine ? -0.022 : -0.045) + 0.046 * sin(style.cut * 4.1))
      c.scale(1, feminine ? 1.27 : older ? 0.84 : 1.063)
      const path = 'M26 0 Q50 -26 77 -23 L105 -16 Q93 18 61 17 Q39 15 26 0'
      if (!closed) {
        c.save()
        c.clip(new Path2D(path))
        const sclera = c.createLinearGradient(0, -20, 0, 16)
        sclera.addColorStop(0, '#9a7c81')
        sclera.addColorStop(0.6, '#f6ecdc')
        oval(66, 0, 51, 37, sclera)
        c.save()
        c.translate(61, -3)
        c.scale(feminine ? 1.09 : 0.96, 1.01)
        c.translate(-61, 3)
        const grad = c.createLinearGradient(0, -22, 0, 18)
        grad.addColorStop(0, '#080d16')
        grad.addColorStop(0.4, '#182027')
        grad.addColorStop(0.83, colour(iris))
        grad.addColorStop(1, '#f8d79f')
        oval(61, -3, 21.3, 24, ink)
        oval(61, -3, 18.4, 22, grad)
        for (let i = 0; i < 29; i++) {
          const a = i * 2.4
          brush(
            'M' + (61 + cos(a) * 11) + ' ' + (-3 + sin(a) * 12) + 'l' + cos(a) * 6 + ' ' + sin(a) * 7,
            '#ffdfaf2f',
            1.24,
          )
        }
        oval(61, -4, 8.7, 14, '#131320')
        brush('M46 5Q60 23 76 5Q63 17 46 5Z', '#ffebafaf')
        for (let j = 0; j < 9; j++)
          oval(61 + 15 * cos(0.5 + j * 0.27), -2 + 16 * sin(0.5 + j * 0.27), 0.85, 1.15, '#ffe3a7bd')
        oval(61 - 9 * side, -10, 5.7, 5.2, '#fffdf7')
        oval(61 + 10 * side, 7, 2.58, 2.51, '#fff1d9')
        c.restore()
        c.restore()
        brush('M25 0Q38 22 68 20L48 24Z', '#91423d42')
        brush('M23 3Q45 -32 80 -28L115 -21L101 -14Q53 -33 25 5Z', ink)
        brush('M30 5Q49 26 83 12Q102 3 102 -12', ink, 1.72)
        brush('M89 10L93 15M96 5L100 8M101 -2L106 1', '#50282aaf', 1.36)
        brush('M32 -10 Q58 -41 86 -27Q54 -32 32 -10Z', ink)
        if (feminine) brush('M87 -21L118 -32L101 -14M98 -13L119 -15L104 -8Z', ink)
        brush('M28 -12Q61 -43 98 -30', '#8b5037b2', 1.6)
      } else brush('M25 1Q59 24 107 -6Q78 29 25 6Z', ink)
      c.restore()
      c.save()
      for (let j = 0; j < 5; j++) {
        const x = 85 + j * 6
        brush('M' + x + ' ' + (36 + (j % 2) * 2) + 'l-4 7', '#af372521', 1.5)
      }
      c.translate(0, (style.brow ?? 0) - 4)
      c.rotate(0.06 * sin(style.cut * 3.84))
      brush(
        feminine
          ? 'M20 -37Q66 -58 99 -48L119 -37Q93 -55 41 -34L21 -30Z'
          : 'M18 -43Q39 -43 75 -57L111 -53L120 -43L94 -48Q61 -45 26 -32Z',
        colour(hair),
      )
      for (let i = 0; i < 16; i++) {
        const x = 20 + i * 5,
          y = -33 - 15 * sin(i * 0.134)
        brush('M' + x + ' ' + y + 'l11 -6', '#2b1c2196', 1.4)
      }
      c.restore()
      for (let i = 0; i < (style.freckles ? 20 : 0); i++)
        oval(30 + 75 * (((i * 53) % 89) / 89), 37 + 18 * sin(i * 2.44 + side), 1.45, 1.33, '#91463680')
      c.restore()
    }
    brush('M-3 17L-9 53L-2 56', '#8c432d52', 1.78)
    brush('M-5 20L-16 55L-3 64L14 61L-6 54Z', '#8a302835')
    brush('M-9 67L1 69L8 67', '#8c342f7f', 1.15)
    oval(-1, 49, 5.1, 2.45, '#fff3d19e')
    c.save()
    c.translate(0, feminine ? 3 : 6)
    c.scale(older ? 1.08 : 0.94, 1)
    brush(
      'M-45 103Q-21 99 -11 96L0 99L11 96Q22 100 45 103Q0 131 -45 103Z',
      feminine ? '#b3454dba' : '#a54a427d',
    )
    brush('M-45 103Q-25 100 0 105Q28 104 45 102', '#532828', 2.72)
    brush('M-16 112Q-1 117 13 112', '#ffe7d68f', 2.7)
    brush('M-47 101L-40 106M43 103L48 100', '#5b242492', 2.5)
    c.restore()
    diffuse(0, 136, 34, 10, '#7020245a')
    c.restore()
  }
  return texture(c)
}

// Sculpt the profile, including the bridge of the nose, tapered mandible,
// cheekbones, recessed orbits and the projection of the lips.
function faceSurface({ feminine, older, cut }, n) {
  const profile = [
    [-0.121, 0.002, 0.003, -0.034],
    [-0.116, 0.025, 0.023, -0.062],
    [-0.104, 0.043, 0.043, -0.052],
    [-0.086, 0.061, 0.063, -0.035],
    [-0.061, 0.077, 0.082, -0.02],
    [-0.033, 0.086, 0.096, -0.007],
    [-0.006, 0.092, 0.104, 0.002],
    [0.021, 0.092, 0.109, 0.004],
    [0.056, 0.089, 0.106, 0.003],
    [0.089, 0.078, 0.091, 0.006],
    [0.114, 0.053, 0.062, 0.007],
    [0.129, 0.004, 0.011, 0.002],
  ]
  const rows = []
  const sections = n < 24 ? 12 : 48
  for (let j = 0; j <= sections; j++) {
    const y = (j / sections) * 0.25 - 0.121
    const k = Math.max(
      1,
      profile.findIndex((row) => row[0] >= y - 0.00001),
    )
    const a = profile[k - 1],
      b = profile[k],
      t = (y - a[0]) / (b[0] - a[0])
    rows.push([
      y,
      lerp(a[1], b[1], t) * (feminine ? 0.966 : older ? 1.055 : 1),
      lerp(a[2], b[2], t),
      lerp(a[3], b[3], t),
    ])
  }
  const exp = Math.exp,
    sq = (a) => a * a
  return loft(rows, n, 0, (v, a) => {
    const x = Math.abs(v.x),
      y = v.y
    // Keep both halves of the lower rings continuous where the chin
    // turns underneath the jaw. Facial relief is limited to the front.
    v.y += 0.018 * (1 - cos(a)) * clamp((-y - 0.057) / 0.048, 0, 1)
    const jaw = clamp((-y - 0.036) / 0.08, 0, 1)
    v.y += jaw ** 2 * (feminine ? 0.023 : older ? 0.013 : 0.021)
    v.x *= 1 + jaw * (0.09 + 0.056 * cos(cut * 2.43))
    if (Math.abs(a) > PI * 0.5) return 0.92
    const nose =
      exp(-sq(x / 0.012)) * (0.014 * exp(-sq((y + 0.018) / 0.041)) + 0.01 * exp(-sq((y + 0.022) / 0.011)))
    const socket = exp(-sq((x - 0.036) / 0.022) - sq((y - 0.003) / 0.016))
    const cheek = exp(-sq((x - 0.047) / 0.027) - sq((y + 0.021) / 0.022))
    v.z +=
      (-nose + 0.005 * socket - 0.007 * cheek - 0.004 * exp(-sq(x / 0.025) - sq((y + 0.047) / 0.009))) *
      cos(a)
    return (1 - 0.09 * socket) * (1 - 0.133 * jaw ** 3)
  })
}
export function hairLock(points, width, n = 8) {
  const path = new T.CatmullRomCurve3(points.map((p) => vec(...p)))
  const pos = [],
    idx = [],
    rgb = [],
    uv = []
  for (let j = 0; j <= n; j++) {
    const t = j / n,
      v = path.getPoint(t),
      tangent = path.getTangent(t)
    const normal = v
      .clone()
      .sub(vec(0, 0.013, 0.009))
      .normalize()
    const side = vec().crossVectors(normal, tangent).normalize()
    const radius = width * (0.53 + 0.51 * sin(PI * t)) * (1 - t ** 3) + 0.00024
    for (let i = 0; i < 8; i++) {
      const a = (TAU * i) / 8
      const p = v
        .clone()
        .addScaledVector(side, cos(a) * radius)
        .addScaledVector(normal, sin(a) * radius * 0.34)
      pos.push(p.x, p.y, p.z)
      uv.push(-2 - i / 8, t)
      const k = j * 8 + i,
        l = j * 8 + ((i + 1) % 8)
      if (j) idx.push(k - 8, l - 8, l, k - 8, l, k)
      const b = (0.66 + sin(a) * 0.32) * (1 - 0.56 * t ** 5) + 0.41 * Math.exp(-((t - 0.47) ** 2) / 0.004)
      rgb.push(b, b, b)
    }
  }
  const g = geometry(pos, idx, uv)
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  return g
}
export function headGeometry(style, hero = false) {
  const b = new Sculpt(style.distant),
    { skin, hair, feminine, cut } = style
  b.add(faceSurface(style, hero ? 112 : style.distant ? 20 : 72), 0xffffff, 0, 0, 0, 1, 1, 1, 0, 0, 0, true)
  for (const s of [-1, 1]) {
    b.oval(skin, s * 0.09, -0.014, 0.001, 0.015, 0.032, 0.018, -0.21)
    b.oval(0xba6d53, s * 0.099, -0.012, -0.005, 0.007, 0.022, 0.011, -0.16)
    b.line(skin, 0.003, [
      [s * 0.102, -0.021, -0.01],
      [s * 0.105, 0.002, -0.011],
      [s * 0.103, 0.005, 0.004],
      [s * 0.102, -0.017, 0.009],
    ])
    if (feminine) b.oval(0xeab874, s * 0.099, -0.048, -0.002, 0.004, 0.009, 0.005)
  }
  // Scalp follows the hairline. Each lock is a tapered, camera-independent
  // sweep with a raised spine and a narrow painted highlight.
  const scalp = loft(
    [
      [0, 0.088, 0.104, 0.004],
      [0.04, 0.098, 0.111, 0.004],
      [0.089, 0.09, 0.101, 0.009],
      [0.119, 0.075, 0.085, 0.01],
      [0.142, 0.046, 0.056, 0],
      [0.15, 0.001, 0.001, 0],
    ],
    style.distant ? 14 : 48,
    0,
    (v, a, j) => {
      if (j === 0) v.y = 0.063 - 0.166 * (1 - cos(a)) * 0.5
      if (j === 1) v.y = 0.079 - 0.09 * (1 - cos(a)) * 0.5
      if (j === 0) v.z += 0.014
      return 0.67
    },
  )
  b.add(scalp, hair)
  const count = hero ? 87 : style.distant ? 16 : 47
  const tones = [0.83, 1.28, 1, 0.65, 1.54, 0.91]
  for (let j = 0; j < count; j++) {
    const f = j / count,
      a = f * TAU + PI * 0.5,
      front = cos(a),
      side = sin(a)
    const variation = sin(j * 17.27 + cut * 7.31)
    const short = cut === 2 || cut === 4
    const length = clamp(0.105 + 0.095 * -front + 0.017 * variation, 0.036, 0.22)
    const tip =
      front > 0.59
        ? 0.047 + 0.021 * variation + 0.009 * cos(j * 0.55)
        : (0.067 - length + 0.029 * cos(j * 3.83)) * (short ? 0.65 : 1)
    const width = (hero ? 0.015 : style.distant ? 0.035 : 0.024) * (0.94 + 0.28 * sin(j * 34.46))
    const start = vec(0.033 * sin(cut + 0.4), 0.139, -0.018)
    const root = [start.x, start.y + 0.013 * variation, start.z]
    const sweep = a + 0.43 * cos(cut + 1) + 0.067 * variation
    const radius = 0.116 + (hero ? 0.011 : 0.006) * variation
    const mid = [sin(sweep) * (0.074 + 0.012 * variation), 0.128 + 0.015 * variation, -cos(sweep) * 0.085]
    const shoulder = [
      sin(a - 0.11 + variation * 0.07) * radius,
      (front > 0.58 ? 0.084 : 0.071 - length * 0.29) + 0.009 * variation,
      -cos(a - 0.11 + variation * 0.07) * radius * 1.07,
    ]
    const end = [
      side * (0.097 + 0.017 * variation),
      tip,
      -front * (front > 0.57 ? 0.12 : 0.114) + 0.016 * variation,
    ]
    if (front > 0.58) {
      end[0] += (cut === 3 ? 0.029 : cut === 2 ? -0.011 : cut === 5 ? -0.026 : -0.024) + 0.011 * variation
      end[1] += (short ? 0.031 : 0.001) + 0.015 * sin(a * 5 + cut)
      if (Math.abs(side) > 0.56) end[0] += 0.017 * Math.sign(side)
      end[2] = -0.116 + 0.32 * end[0] ** 2
      if (Math.abs(end[0]) < 0.057) end[1] = Math.max(0.013, end[1])
    }
    if (feminine && Math.abs(front) < 0.49) {
      end[1] -= (cut === 5 ? 0.139 : cut === 1 ? 0.032 : 0.082) + 0.016 * variation
      end[0] *= 1.11
    }
    const base = new T.Color(hair).multiplyScalar(tones[j % 6])
    b.add(
      hairLock([root, mid, shoulder, end], width, hero ? 17 : style.distant ? 4 : 8),
      base,
      0,
      0,
      0,
      1,
      1,
      1,
      0,
      0,
      0,
      true,
    )
    if (!style.distant && j % (hero ? 2 : 4) === 0) {
      const lift = 0.007 + 0.006 * variation
      const tuft = [
        [root[0], root[1] + lift, root[2]],
        [mid[0] * 1.083, mid[1] + lift, mid[2] * 1.05],
        [shoulder[0] * 1.1, shoulder[1] + lift, shoulder[2] * 1.07],
        [end[0] + 0.023 * variation, end[1] - 0.003, end[2] - 0.007],
      ]
      b.add(hairLock(tuft, 0.0034, 14), base, 0, 0, 0, 1, 1, 1, 0, 0, 0, true)
    }
    if (hero && j % 3 === 1)
      b.add(
        hairLock([mid, shoulder, [end[0] + 0.012, end[1] - 0.013, end[2] + 0.003]], 0.0026),
        base.multiplyScalar(0.38),
      )
  }
  if (feminine) {
    b.oval(hair, 0, 0.044, 0.122, 0.077, 0.08, 0.068)
    for (let i = 0; i < 11; i++) {
      const a = i * 0.58
      b.line(
        new T.Color(hair).multiplyScalar(i % 2 ? 1.44 : 0.83),
        0.009,
        [
          [0, 0.089, 0.087],
          [0.077 * cos(a), 0.051 + 0.071 * sin(a), 0.139],
          [0.038 * cos(a + 0.68), 0.042 + 0.041 * sin(a + 0.68), 0.18],
          [0, 0.044, 0.18],
        ],
        6,
      )
    }
    if (!style.distant) {
      b.oval(0xcd9c52, 0, 0.015, 0.136, 0.055, 0.011, 0.052)
      for (const side of [-1, 1]) {
        b.oval(0x883232, 0.042 * side, 0.019, 0.169, 0.041, 0.023, 0.018, 0.1, 0, 0.39 * side)
        b.line(0xa7352a, 0.006, [
          [0, 0.018, 0.17],
          [0.039 * side, -0.03, 0.173],
          [0.047 * side, -0.099, 0.155],
        ])
        b.line(0xeeda9b, 0.0014, [
          [0.096 * side, -0.034, -0.008],
          [0.102 * side, -0.045, -0.01],
          [0.102 * side, -0.054, -0.01],
        ])
        b.oval(0x71a999, 0.102 * side, -0.058, -0.01, 0.0042, 0.007, 0.0042)
      }
    }
    if (cut === 3)
      for (let i = 0; i < 11; i++)
        b.oval(
          hair,
          0.013 * sin(i * 4),
          0.015 - 0.026 * i,
          0.129,
          0.033 - i * 0.0015,
          0.039,
          0.031,
          -0.19,
          0.41 * i,
          0.29,
        )
  }
  return b.build()
}
export function faceMaterial(style) {
  const m = new T.MeshStandardMaterial({
    map: paintFace(style),
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.82,
  })
  m.onBeforeCompile = (s) => {
    s.uniforms.clock = time
    s.vertexShader =
      'uniform float clock; varying vec4 acting; varying vec3 localPt;\n' +
      s.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      float shift=0., speech=0.;
      localPt=position;
      #ifdef USE_INSTANCING
        shift=manner.z;
        speech=(1.-gait.y)*gait.w*smoothstep(.12,.91,sin(gait.z*1.71+sin(gait.z*.47)));
        speech*=.48+.28*sin(16.*gait.z)+.24*sin(23.4*gait.z);
      #endif
      float cycle=abs(fract(clock*(.249+.049*sin(shift*9.))+shift+.163)-.5);
      float blink=1.-smoothstep(.006,.029,cycle);
      float gaze=tanh(5.*sin(clock*1.18+shift)+2.*cos(clock*2.66));
      acting=vec4(blink,gaze,shift,speech);
    `,
      )
    s.vertexShader = s.vertexShader.replace(
      '#include <project_vertex>',
      `
      if(uv.x < -1.5){
        float exposed=uv.y*uv.y;
        transformed.x+=exposed*(.0023*sin(clock*3.9+position.z*23.)+.0012*sin(clock*5.3+position.x*26.));
        transformed.z+=exposed*.0018*cos(clock*3.3+position.x*44.);
      }
      #include <project_vertex>
    `,
    )
    s.fragmentShader =
      'varying vec4 acting; varying vec3 localPt; uniform float clock;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      if(vMapUv.x>=0.){
        vec2 p=(vec2(vMapUv.x,1.-vMapUv.y)-.5)*vec2(1024.,512.);
        float identity=sin(acting.z*8.31);
        float eye=1.-smoothstep(.62,1.,length((vec2(abs(p.x),p.y)-vec2(63.,4.))/vec2(59.,41.)));
        vec2 irisPos=vec2(abs(p.x)-61.,p.y+1.);
        p.x+=eye*(sign(p.x)*.067*irisPos.x*cos(acting.z*11.));
        p.y+=eye*(irisPos.x*.094*sin(acting.z*4.3)+irisPos.y*.12*identity);
        float brow=(1.-smoothstep(12.,28.,abs(p.y+47.)))*smoothstep(8.,24.,abs(p.x));
        p.x+=eye*(acting.y*3.1+identity*sign(p.x)*2.);
        p.y+=brow*(3.8*identity+2.2*sin(clock*1.71+acting.z)+acting.w*6.);
        p.y+=eye*((p.y-8.)*min(acting.x,.6)*1.35+identity*2.4);
        float lips=1.-smoothstep(.52,1.,length((p-vec2(0.,108.))/vec2(64.,32.)));
        p.y+=lips*abs(p.x)*(.044+identity*.131+acting.w*.135);
        vec2 lookup=vec2(.5,.75)-vec2(-p.x,p.y)/1024.;
        lookup.y-=.5*step(.56,acting.x);
        vec3 albedo=texture2D(map,lookup).rgb;
        float irisMask=eye*(1.-smoothstep(14.,21.,length(irisPos)));
        vec3 irisTint=vec3(1.+.41*cos(acting.z*4.42),1.+.22*identity,1.-.39*cos(acting.z*4.42));
        albedo*=mix(vec3(1.),irisTint,irisMask*(1.-smoothstep(.53,.86,albedo.g)));
        float openMouth=length(vec2(p.x/32.,(p.y-108.)/(.51+acting.w*9.)));
        albedo=mix(albedo,mix(vec3(.078,.015,.022),vec3(.81,.63,.51),1.-smoothstep(104.,106.,p.y)),(1.-smoothstep(.86,1.,openMouth))*smoothstep(.05,.33,acting.w));
        diffuseColor.rgb*=albedo*vec3(1.+identity*.044,1.+identity*.079,1.+identity*.12);
      }
      else if(vMapUv.x < -1.5){
        float t=vMapUv.y;
        float fiber=vMapUv.x+.028*sin(6.*t);
        float strand=sin(fiber*174.)+.64*sin(fiber*305.);
        float lit=exp(-pow(abs((t-.44-.033*sin(fiber*54.))*17.),2.));
        float glint=smoothstep(.72,.95,lit)*smoothstep(-.22,.77,strand);
        diffuseColor.rgb*=.91+.11*strand+.48*lit+.56*glint+.15*sin(acting.z*4.);
        diffuseColor.rgb+=vec3(.065,.039,.021)*glint;
      }else{
        float grain=sin(localPt.y*2520.)*sin(localPt.x*2620.);
        diffuseColor.rgb*=1.+.034*grain*(1.-smoothstep(.35,1.6,fwidth(localPt.x)*420.));
        #ifdef USE_INSTANCING
        if(localPt.y<1.466)diffuseColor.rgb*=vec3(1.+.19*sin(acting.z*5.),.97+.12*cos(acting.z*4.),1.+.2*sin(acting.z*3.));
        #endif
      }
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      float rim=max(0.,dot(normalize(vViewPosition),normal));
      outgoingLight*=mix(.56,1.,smoothstep(.0,.19,rim));
      if(vMapUv.x>=0.)outgoingLight+=diffuseColor.rgb*.115;
      #include <opaque_fragment>
    `,
        )
  }
  return m
}
export function portrait(parent, style) {
  const h = mesh(parent, headGeometry(style, true), faceMaterial(style))
  h.castShadow = true
  h.receiveShadow = true
  return h
}
