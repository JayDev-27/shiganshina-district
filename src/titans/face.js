import { elder, monumental, patina } from './colossus.js'
import * as T from 'three'
import { canvas, texture, vec, mesh, lerp, clamp, sin, cos, seeded, damp, smoothstep } from '../core/math.js'
import { geometry } from '../player/sculpt.js'
import { section, hill, oval } from './anatomy.js'

// Local design coordinates: x is azimuth in hundredths of a radian. y runs
// down from the brow in millimetres. Pigment and sculpt use the same landmarks.
function proportions(id) {
  const r = seeded(12571 + id * 907)
  return {
    id,
    width: r(0.945, 1.065),
    jaw: r(0.8, 1.12),
    brow: r(-3, 6),
    nose: r(0.85, 1.14),
    mouth: r(45, 78),
    rise: [19, -3, 11, 22, 3, 16][id % 6],
    lip: r(-2, 5),
    snarl: [0, 1, 0.52, 0, 0.95, 0.28][id % 6],
    eye: r(37, 45),
    lid: [12, 9, 15, 11, 7, 13][id % 6],
    tilt: [-3, 3, -1, 5, -5, -4][id % 6],
    asym: r(-3, 3),
    beard: id % 5 === 2 || id === 8,
  }
}
const mouthY = (s, u) =>
  74 + s.lip - s.rise * u * u + s.asym * u + s.snarl * (3.5 * sin(4.71 * u) + 2 * cos(8 * u))
function eyeY(s, u, side) {
  return -14 + s.tilt * u + s.asym * side - 1.9 * hill((u - 0.34) / 0.48)
}
function profile(s) {
  const list = [
    [-163, 2, 3, 8],
    [-153, 48, 55, 11],
    [-134, 81, 99, 11],
    [-104, 107, 122, 9],
    [-71, 117, 134, 7],
    [-39, 119, 135, 7],
    [-13, 117, 132, 6],
    [12, 118, 131, 6],
    [39, 110, 126, 2],
    [66, 101 * s.jaw, 117, -6],
    [91, 91 * s.jaw, 103, -17],
    [112, 70 * s.jaw, 81, -36],
    [130, 42 * s.jaw, 52, -62],
    [137, 2, 4, -99],
  ]
  return (x, y) => {
    const [, w, d, b] = section(list, y)
    const a = x / 100,
      side = x < 0 ? -1 : 1,
      k = Math.abs(x)
    const u = (k - s.eye) / 25,
      ec = eyeY(s, u, side)
    const e = oval(k, y, s.eye, ec, 25, 17),
      brow = oval(k, y, s.eye, -33 + s.tilt * u, 31, 12)
    const cheek = oval(k, y, 59, 12, 25, 19),
      nose = oval(x, y, 0, 29, 10, 10)
    const bridge = oval(x, y, 0, 7, 8, 29),
      alar = oval(k, y, 10, 34, 6, 7)
    const v = x / s.mouth,
      m = y - mouthY(s, v),
      width = hill(v ** 6)
    const muzzle = oval(x, y, 0, 60, 42, 27)
    const lip = width * (hill((m - 17) / 5) + hill((m + 17) / 5))
    const hinge = hill((k - s.mouth) / 11) * hill(m / 11)
    const furrow = oval(k, y, 24 + 0.87 * (y - 41), 41, 5, 16)
    let z = b - d * cos(a)
    z += 10 * e - 7 * brow - 9 * cheek - 29 * nose * s.nose - 23 * bridge * s.nose - 13 * alar - 8 * muzzle
    z += 4 * furrow - 3.5 * lip + 6 * hinge + 6 * width * hill(m / 14) - 10 * oval(x, y, 0, 111, 27, 15)
    z += 5 * oval(k, y, 73, 46, 17, 20) + 4 * oval(k, y, 6, 38, 5, 3)
    const crown = hill((m / 11) ** 4) * hill((v / 0.85) ** 6)
    const cusp = Math.cos(((v + 0.94) * Math.PI * (m > 0 ? 14 : 12)) / 0.935)
    z += crown * (-3.2 + 0.86 * cusp) + 7.3 * oval(x, m, 0, 0, 48, 1.85)
    const frown = oval(k, y, 8, -31, 2, 14)
    const orbital = oval(k, y, 45, 6, 24, 4)
    z += 2.6 * frown + 1.86 * orbital + 2.5 * oval(k, y, 45, 73, 8, 25) * s.snarl
    const px = sin(a) * w * s.width + side * (5 * cheek - 4 * e)
    const p = vec(px * 0.001, -y * 0.001, z * 0.001)
    // Deform the lower mandible about the ear, leaving both tooth rows rigid.
    const h = smoothstep(m, -1.42, 2.41) * smoothstep(y, 44, 78) * (1 - smoothstep(k, s.mouth * 0.65, 130))
    const open = vec(0.003 * h * s.snarl, -0.043 * h, 0.008 * h)
    const scowl = vec(0, -0.008 * brow * hill(k / 42) + 0.003 * cheek, -0.003 * brow)
    return { p, open, scowl }
  }
}
function pigment(s, skin, hair) {
  const c = canvas(1024),
    rnd = seeded(673 + s.id),
    ink = '#311c25',
    skinHex = '#' + new T.Color(skin).getHexString()
  c.fillStyle = skinHex
  c.fillRect(0, 0, 1024, 1024)
  c.translate(512, 512)
  c.scale(3.2, 3.02)
  c.lineJoin = c.lineCap = 'round'
  function stroke(path, col, width = 1) {
    c.strokeStyle = col
    c.lineWidth = width
    c.stroke(new Path2D('M' + path))
  }
  function fill(path, col) {
    c.fillStyle = col
    c.fill(new Path2D('M' + path))
  }
  function fog(x, y, w, h, col) {
    c.save()
    c.translate(x, y)
    c.scale(w, h)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, col)
    g.addColorStop(1, col.slice(0, 7) + '00')
    c.fillStyle = g
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  const hairInk = '#' + new T.Color(hair).multiplyScalar(0.35).getHexString()
  fog(0, -36, 127, 125, '#ffd49a45')
  fog(0, -119, 168, 96, '#301726b5')
  fog(0, 135, 121, 45, '#3c1c288c')
  fog(0, 26, 20, 24, '#bc47434a')
  fog(0, 37, 24, 7, '#512935d0')
  for (let j = 0; j < 4; j++) {
    const y = -52 - 7 * j
    stroke('-47 ' + (y - 2) + ' Q -24 ' + (y + 3) + ' 0 ' + y + ' T46 ' + (y - 3), '#602d2f54', 0.62)
  }
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    const x = s.eye,
      y = -14 + s.asym * side,
      l = s.lid
    fog(63, 48, 18, 24, '#421d2550')
    for (let j = 0; j < 12; j++) {
      const x = 63 + j * 1.75,
        y = 10 + j * 0.97
      stroke(x + ' ' + y + ' q-1 6 -5 ' + rnd(7, 15), '#48233350', rnd(0.25, 0.54))
    }
    fog(91, 57, 41, 99, '#47213085')
    fog(54, 19, 49, 28, '#d459424e')
    fog(61, 3, 24, 13, '#ffd29158')
    fog(17, 6, 10, 29, '#61273567')
    fog(x, y, 44, 33, '#381824e7')
    fog(x, y - 7, 37, 19, '#341323b9')
    fog(x, y + 11, 29, 13, '#81382ca4')
    c.save()
    c.translate(x, y)
    const tilt = s.tilt
    const lid = '-26 ' + -tilt + ' Q -15 ' + -l * 1.45 + ' 3 ' + (-l - 1) + ' T 27 ' + (tilt - 2)
    stroke(lid, '#361b27', 4)
    stroke('-25 ' + (-tilt + 2) + ' Q 0 ' + l * 1.73 + ' 27 ' + tilt, '#421e26', 2.65)
    stroke('-18 ' + (-tilt + 7) + ' Q 2 ' + (l + 10) + ' 26 ' + (tilt + 3), '#61352fc4', 1.1)
    stroke('-9 ' + (l + 4) + ' Q 5 ' + (l + 6) + ' 17 ' + (l + 1), '#ffe3b994', 1)
    stroke('-20 ' + (-tilt - 4) + ' Q 1 ' + (-l - 11) + ' 24 ' + (tilt - 7), '#3e1923b3', 1.1)
    for (let j = 0; j < 13; j++) {
      const u = j * 2.75 - 13,
        v = l + 6 - 0.013 * u * u
      stroke(u + ' ' + v + ' l 3 ' + rnd(2, 7), '#53253483', 0.49)
    }
    for (let j = 0; j < 4; j++)
      stroke('23 ' + j * 2 + ' q10 1 ' + rnd(13, 25) + ' ' + (j * 4 - 5), '#51212b9e', 0.74)
    const height = -17 - s.brow + side * s.asym
    c.translate(0, height)
    fill('-30 7 Q -15 -1 13 -5 Q 23 -5 34 -1 Q 17 -2 -24 12Z', hairInk)
    for (let j = 0; j < 38; j++) {
      const u = rnd(-29, 23),
        v = -u * 0.29 + rnd(-2, 1)
      stroke(u + ' ' + (v + 4) + ' q6 -6 13 -5', j % 5 ? '#24191abc' : '#f6c38765', rnd(0.36, 1.04))
    }
    c.restore()
    stroke('6 -43 Q 12 -36 10 -23 M 15 -47 Q 18 -37 16 -32', '#653132aa', 1)
    stroke('5 -9 Q 4 10 10 18', '#773c3e8e', 0.7)
    stroke('12 29 Q 20 36 11 39', '#572b31c1', 1.2)
    fill('4 38 Q 10 32 14 37 Q 11 39 4 38', ink)
    stroke('3 43 L 3 50', '#69313d91', 0.9)
    const end = s.mouth + 8,
      my = mouthY(s, side)
    stroke('18 31 Q 27 45 ' + end + ' ' + (my + 13), '#5420307a', 1.35)
    stroke('19 34 Q 29 50 ' + end + ' ' + (my + 16), '#fee0aa80', 1)
    stroke(end + ' ' + (my - 12) + ' q-5 10 -4 16 q-1 6 -8 12', '#421d27a4', 1.3)
    for (let j = 0; j < 20; j++) {
      const u = rnd(38, 79),
        v = 18 + rnd(0, 9) + cos(u * 0.08) * 3
      stroke(u + ' ' + v + ' l ' + rnd(-2, 4) + ' ' + rnd(2, 8), '#783c344a', 0.55)
    }
    if (s.id % 4 === 3 && side === 1) {
      const d = '77 -85 L63 -46 L69 -26 L60 2 L68 15 L56 40 L64 62'
      stroke(d, '#48283794', 4)
      stroke(d, '#ffc9a3aa', 1.35)
      stroke('68 15 L79 21 L85 33', ink, 0.95)
    }
    c.restore()
  }
  stroke('-3 -16 Q -1 2 -3 19', '#fff2c695', 1.65)
  fog(-3, 26, 7, 4, '#fff5ddcd')
  fog(0, 105, 42, 11, '#542832a1')
  fog(0, 114, 26, 10, '#fbd5aa73')
  if (s.beard)
    for (let i = 0; i < 2200; i++) {
      const x = rnd(-99, 99),
        y = rnd(21, 139)
      if (y < 99 - 0.008 * x * x && Math.abs(x) < 86) continue
      stroke(x + ' ' + y + ' l' + -x * 0.018 + ' ' + rnd(1, 3), '#231f29a6', rnd(0.3, 0.75))
    }
  // Draw the grin along a parabola on the curved muzzle. Crowns are individually
  // tapered with a dark gum line, reflected sky, enamel chips and contact shade.
  const path = (x, y) => [x, mouthY(s, x / s.mouth) + y * Math.max(0.02, 1 - (x / s.mouth) ** 4)]
  for (const [r, col] of [
    [21, '#542535cc'],
    [18, '#8e4946'],
    [16.4, '#281421'],
  ]) {
    c.beginPath()
    for (const side of [1, -1])
      for (let j = 0; j <= 100; j++) c.lineTo(...path(side * s.mouth * (j * 0.02 - 1), side * r))
    c.fillStyle = col
    c.closePath()
    c.fill()
  }
  for (const side of [-1, 1]) {
    const row = side < 0 ? 12 : 14
    for (let j = 0; j < row; j++) {
      const u0 = (j / row - 0.5) * 1.87 * s.mouth,
        u1 = ((j + 1) / row - 0.5) * 1.87 * s.mouth
      const d = u1 - u0,
        x = (u0 + u1) / 2
      const canine = side < 0 && (j === 3 || j === 8)
      const chipped = (j + s.id * 2 === 10 || j === s.id + 1) && s.snarl > 0.44
      const v = (side < 0 ? rnd(1.18, 2.39) : rnd(2.45, 3.93)) + (chipped ? 3.63 : 0)
      const pt = (u, b) => path(u0 + d * u, b * side)
      const g = c.createLinearGradient(...pt(0.5, 16), ...pt(0.5, 1))
      g.addColorStop(0, '#966353')
      g.addColorStop(0.39, side < 0 ? '#edcea0' : '#c49672')
      g.addColorStop(1, side < 0 ? '#fff6d5' : '#fbe5ba')
      c.beginPath()
      c.moveTo(...pt(0, 14))
      c.quadraticCurveTo(...pt(0.57, 17.6), ...pt(1, 14))
      c.lineTo(...pt(0.95, v + 1.15))
      if (chipped) {
        c.lineTo(...pt(0.53, v + 2))
        c.lineTo(...pt(0.38, v - 0.59))
        c.lineTo(...pt(0.05, v + 0.8))
      } else c.quadraticCurveTo(...pt(0.5, v - (canine ? 4.2 : 1.39)), ...pt(0.05, v + 0.68))
      c.closePath()
      c.fillStyle = g
      c.fill()
      c.strokeStyle = '#5c362e'
      c.lineWidth = 0.59
      c.stroke()
      if (Math.abs(x) < s.mouth * 0.68) {
        c.beginPath()
        c.moveTo(...pt(0.12, v + 1.4))
        c.lineTo(...pt(0.62, v + 1.55))
        c.strokeStyle = '#fff6db'
        c.stroke()
      }
    }
  }
  stroke('-31 93 Q 0 102 31 92', '#ffe2b8aa', 1.33)
  for (let j = 0; j < 2900; j++) {
    const x = rnd(-124, 124),
      y = rnd(-89, 132)
    if (Math.abs(x) < 80 && ((y > -37 && y < 0) || (y > 45 && y < 94))) continue
    c.fillStyle = j % 3 ? '#43233224' : '#ffd5a931'
    c.fillRect(x, y, 0.47, rnd(0.36, 0.86))
  }
  return texture(c)
}

function faceSurface(form) {
  const pos = [],
    uv = [],
    idx = [],
    open = [],
    scowl = [],
    N = 138,
    H = 103
  for (let j = 0; j <= H; j++)
    for (let i = 0; i <= N; i++) {
      const a = (i / N - 0.5) * 2 * Math.PI,
        x = 100 * (a - 0.576 * sin(a)),
        y = 137 - (300 * j) / H
      const q = form(x, y)
      pos.push(...q.p.toArray())
      open.push(...q.open.toArray())
      scowl.push(...q.scowl.toArray())
      uv.push(clamp(0.5 + x / 320, 0.001, 0.999), 0.5 - (y * 3.02) / 1024)
      const k = j * (N + 1) + i
      if (i * j) idx.push(k - N - 2, k - 1, k, k - N - 2, k, k - N - 1)
    }
  const g = geometry(pos, idx, uv)
  g.morphTargetsRelative = true
  g.morphAttributes.position = [open, scowl].map((v) => new T.Float32BufferAttribute(v, 3))
  return g
}
function eyes(s, form) {
  const pos = [],
    uv = [],
    idx = [],
    shut = [],
    N = 34,
    H = 12
  for (const side of [-1, 1]) {
    for (let j = 0; j <= H; j++)
      for (let i = 0; i <= N; i++) {
        const u = (i / N) * 2 - 1,
          v = (j / H) * 2 - 1
        const t = u * side,
          x = s.eye * side + 25 * u,
          y = eyeY(s, t, side)
        const f = Math.pow(Math.max(0.00001, 1 - u * u), 0.71)
        const h = s.lid * f * (v > 0 ? 1 : 0.84)
        const p = form(x, y - h * v).p,
          closed = form(x, y + 2 * f).p
        p.z -= 0.0015 + 0.004 * f * (1 - v * v)
        closed.z -= 0.0016
        pos.push(...p.toArray())
        shut.push(...closed.sub(p).toArray())
        uv.push(u, v)
        const k = pos.length / 3 - 1
        if (i * j) idx.push(k - N - 2, k - 1, k, k - N - 2, k, k - N - 1)
      }
  }
  const g = geometry(pos, idx, uv)
  g.morphTargetsRelative = true
  g.morphAttributes.position = [new T.Float32BufferAttribute(shut, 3)]
  return g
}
export function face(head, skin, hair, id, boss) {
  const s = boss ? elder : proportions(id),
    form = boss ? monumental : profile(s)
  const paint = new T.MeshStandardMaterial({
    map: boss ? patina(skin) : pigment(s, skin, hair),
    roughness: boss ? 0.54 : 0.78,
  })
  paint.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
 float rim=1.-max(dot(normal, normalize(vViewPosition)),0.);
 outgoingLight+=diffuseColor.rgb*(.116+vec3(.18,.055,.04)*rim*rim);
 outgoingLight*=1.-.54*smoothstep(.69,.98,rim);
 #include <opaque_fragment>`,
    )
  }
  const skinMesh = mesh(head, faceSurface(form), paint)
  skinMesh.receiveShadow = true
  const fine = skinMesh.geometry.index
  const distant = []
  // Alternate index buffer reuses the facial morph target data.
  for (let y = 0; y < 103; y += 3)
    for (let x = 0; x < 138; x += 3) {
      const k = y * 139 + x,
        m = Math.min(103, y + 3) * 139 + x
      distant.push(k, m, m + 3, k, m + 3, k + 3)
    }
  const light = new T.Uint16BufferAttribute(distant, 1)
  const stare = new T.Vector2()
  const glaze = new T.MeshStandardMaterial({ roughness: 0.25 })
  const iris = new T.Color(boss ? 0xff8c38 : [0x9b6541, 0x6f8e8d, 0x81823d, 0x785360][id % 4])
  glaze.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      gaze: { value: stare },
      elder: { value: boss ? 1 : 0 },
      iris: { value: iris },
      ratio: { value: s.lid / 28 },
    })
    sh.vertexShader =
      'varying vec2 pupil;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npupil=uv;')
    sh.fragmentShader =
      'varying vec2 pupil; uniform vec2 gaze; uniform vec3 iris;uniform float ratio, elder;\n' +
      sh.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
 vec2 q=pupil;
 float aperture=pow(max(.001,1.-q.x*q.x),.71);
 vec2 d=vec2(q.x,q.y*ratio*aperture)-gaze;
 float r=length(d),a=atan(d.y,d.x);
 float edge=smoothstep(.6,1.,abs(q.y));
 vec3 pigment=mix(vec3(.95,.82,.68),vec3(.46,.23,.18),pow(abs(q.x),3.));
 vec3 stroma=iris*(.93+.23*sin(36.*a+sin(16.*r))+.18*sin(58.*a)+.38*cos(36.*r)-d.y);
 float aa=clamp(fwidth(r),.004,.054);
 stroma=mix(stroma,vec3(.019,.01,.015),smoothstep(.219,.274,r));
 stroma=mix(vec3(.007,.004,.008),stroma,smoothstep(.097-aa,.103+aa,r));
 pigment=mix(stroma,pigment,smoothstep(.267-aa,.267+aa,r));
 pigment*=1.-.68*smoothstep(.04,.84,q.y);
 pigment+=vec3(1.65)*(1.-smoothstep(.028,.061,length(d-vec2(-.086,.112))));
 pigment+=vec3(.66)*(1.-smoothstep(.015,.034,length(d-vec2(.093,-.134))));
 if(elder>.5){
 float light=(1.-smoothstep(.12,.27,r))+.16*(1.-smoothstep(.2,.63,r));
 pigment=vec3(.023,.01,.014)+vec3(2.9,1.21,.19)*light*(.84+.16*cos(22.*a));
 pigment*=smoothstep(.052,.094,r);
 pigment+=vec3(2.1,1.7,.92)*(1.-smoothstep(.02,.05,length(d-vec2(-.071,.09))));
 }
 diffuseColor.rgb=mix(pigment,vec3(.048,.012,.015),smoothstep(.8,1.,abs(q.y)));
 `,
        )
        .replace(
          '#include <opaque_fragment>',
          'outgoingLight+=diffuseColor.rgb*.21;\n#include <opaque_fragment>',
        )
  }
  const eyeMesh = mesh(head, eyes(s, form), glaze)
  let open = 0,
    mad = 0
  return (t, dt, action, fade, street) => {
    skinMesh.geometry.index = street ? light : fine
    const stressed = t.stun || t.blind || t.legs.some(Boolean)
    const time = t.age + id * 1.27
    const blink = Math.pow(Math.max(0, cos(time * 1.75 + 1.3)), 180)
    const gazeX = 0.155 * clamp(t.turn, -1, 1) + 0.017 * sin(5 * time)
    const gazeY = 0.12 * clamp(t.look, -1, 1) + 0.013 * sin(4 * time)
    stare.x = damp(stare.x, gazeX, 17, dt)
    stare.y = damp(stare.y, gazeY, 17, dt)
    open = damp(
      open,
      clamp(
        0.066 +
          0.05 * sin(time * 2) +
          action * (t.attack === 'bite' ? 1 : 0.76) +
          t.flash * 3 +
          (stressed ? 0.3 : 0),
        0,
        1,
      ),
      12,
      dt,
    )
    mad = damp(mad, clamp(action + 0.23 * sin(time) + 0.37, 0, 1), 8, dt)
    skinMesh.morphTargetInfluences[0] = boss ? open * 0.44 : open
    skinMesh.morphTargetInfluences[1] = mad
    eyeMesh.morphTargetInfluences[0] = t.blind || t.dying ? 0.988 : Math.min(0.986, blink + 0.15 * mad)
    for (const m of [glaze, paint]) {
      m.emissive.setRGB(2.5 * t.flash, 1.4 * t.flash, 0.45 * t.flash)
      m.transparent = fade < 1
      m.opacity = fade
    }
  }
}
