import * as T from 'three'
import { canvas, texture, vec, cos, sin, smoothstep, seeded } from '../core/math.js'
import { section, hill, oval } from './anatomy.js'

// A second skull, with a much flatter muzzle, squared mandible and wide
// frontal ridge. All landmarks use the same coordinates as the eye rig.
export const elder = { boss: true, id: 0, eye: 42, lid: 6.8, tilt: -4, asym: 0, mouth: 43 }
const skull = [
  [-163, 2, 3, 8],
  [-154, 56, 63, 7],
  [-135, 88, 104, 9],
  [-104, 111, 122, 12],
  [-66, 119, 134, 11],
  [-37, 121, 137, 9],
  [-14, 117, 131, 5],
  [8, 121, 132, 5],
  [31, 116, 126, 3],
  [62, 113, 121, 0],
  [83, 111, 117, -6],
  [102, 96, 98, -23],
  [123, 69, 76, -51],
  [133, 41, 52, -77],
  [137, 3, 4, -103],
]
export function monumental(x, y) {
  const a = x / 100,
    k = Math.abs(x),
    side = x < 0 ? -1 : 1
  const [, w, d, b] = section(skull, y)
  const bulge = (u, v, rx, ry) => oval(k, y, u, v, rx, ry)
  const brow = bulge(39, -31 - 0.24 * (k - 35), 34, 12),
    temple = bulge(81, -26, 17, 41)
  const eye = bulge(41, -13 - 0.16 * (k - 41), 27, 14)
  const cheek = bulge(57, 10 - 0.29 * (k - 54), 25, 14)
  const hollow = bulge(62, 44, 18, 24)
  const cleft = bulge(7, -43 - 0.25 * k, 3, 18)
  const ridge = bulge(17 + 0.2 * (-y - 65), -77, 11, 52)
  const jowl = bulge(92, 59, 25, 34)
  const chin = bulge(13, 107, 31, 19)
  const seam = 70 + 6 * (k / 43) ** 2 + 1.9 * cos(0.23 * k)
  const mouth = hill((x / 45) ** 6)
  let z = b - d * cos(a) - 13 * brow + 14 * eye - 9 * cheek + 12 * hollow + 6 * temple - 6 * ridge + 5 * cleft
  z -= 23 * bulge(0, 2, 10, 36) + 20 * bulge(0, 27, 15, 11) + 15 * bulge(13, 32, 8, 7)
  z += 6 * bulge(10, 36, 6, 4) + 5 * bulge(24 + 0.54 * (y - 39), 51, 4, 17)
  z -= 13 * chin + 8 * bulge(0, 59, 37, 18) + 5 * jowl
  z += mouth * (5 * hill((y - seam) / 3) - 6 * hill((y - seam - 7) / 5) - 4 * hill((y - seam + 6) / 5))
  z += 4 * bulge(4, 108, 4, 13) + 0.8 * sin(k * 0.37 + y * 0.12) * bulge(43, -85, 63, 45)
  z -= 6 * bulge(81 + 0.13 * y, 51, 16, 48) + 5 * bulge(42 - 0.29 * (y + 74), -89, 17, 42)
  z += 3.6 * bulge(65, 39, 4, 38) + 2.2 * bulge(25 - 0.37 * (y + 72), -81, 4, 41)
  z -= 3.2 * bulge(43, -33 - 0.32 * (k - 35), 33, 5)
  z += 1.16 * sin(0.82 * k + 0.15 * y) * bulge(88, 54, 31, 41)
  const px = w * sin(a) + side * (7 * cheek - 6 * temple - 4 * eye + 6 * jowl - 4 * hollow)
  const hinge = smoothstep(y - seam, -2.8, 2.8) * (1 - smoothstep(k, 38, 125))
  return {
    p: vec(px * 0.001, -y * 0.001, z * 0.001),
    open: vec(0, -0.022 * hinge, 0.006 * hinge),
    scowl: vec(0, -0.006 * brow, -0.003 * brow),
  }
}

export function patina(skin) {
  const ctx = canvas(2048),
    rng = seeded(81423)
  ctx.fillStyle = '#' + new T.Color(skin).getHexString()
  ctx.fillRect(0, 0, 2048, 2048)
  ctx.translate(1024, 1024)
  ctx.scale(6.4, 6.04)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  function line(d, c, w) {
    ctx.lineWidth = w
    ctx.strokeStyle = c
    ctx.stroke(new Path2D('M' + d))
  }
  function plane(d, c) {
    ctx.fillStyle = c
    ctx.fill(new Path2D('M' + d))
  }
  function wash(x, y, w, h, c) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(w, h)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, c)
    g.addColorStop(1, c.slice(0, 7) + '00')
    ctx.fillStyle = g
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  wash(0, -118, 123, 117, '#f9c68e8c')
  wash(0, 112, 136, 32, '#351c20a4')
  wash(0, 71, 66, 28, '#59322bc2')
  wash(0, 37, 26, 8, '#361e18ee')
  wash(-3, 7, 14, 34, '#fbd197b6')
  wash(0, -43, 12, 46, '#5932269a')
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.scale(side, 1)
    wash(92, 48, 46, 83, '#2e1820a0')
    wash(63, 43, 20, 41, '#3e1b1eb3')
    // Each fan is clipped into the jaw, temporal fossa or brow. Fine cords
    // run between two attachments with alternating recessed and lit edges.
    function fan(outline, a, b, c, d, bend, count) {
      const path = new Path2D('M' + outline)
      ctx.save()
      ctx.clip(path)
      ctx.fillStyle = '#671525'
      ctx.fill(path)
      for (let i = 0; i < count; i++) {
        const u = (i + rng(0, 0.45)) / count,
          x = a[0] + u * (b[0] - a[0]),
          y = a[1] + u * (b[1] - a[1]),
          X = c[0] + u * (d[0] - c[0]),
          Y = c[1] + u * (d[1] - c[1]),
          cx = (x + X) * 0.5 + bend[0] + rng(-1.3, 1.3),
          cy = (y + Y) * 0.5 + bend[1] + rng(-1, 1)
        const cord = x + ' ' + y + ' Q' + cx + ' ' + cy + ' ' + X + ' ' + Y
        line(cord, i % 6 ? '#ac2926' : '#451520', rng(1.35, 2.4))
        line(cord, i % 5 ? '#f66340c7' : '#ffba75c2', rng(0.26, 0.95))
        line(
          x + 0.45 + ' ' + y + ' Q' + (cx + 0.65) + ' ' + cy + ' ' + (X + 0.7) + ' ' + Y,
          '#360e1c99',
          rng(0.23, 0.6),
        )
      }
      ctx.restore()
      line(outline, '#35111db5', 1.72)
    }
    fan(
      '15 -34 L28 -63 Q43 -113 76 -151 L118 -143 Q72 -106 66 -50 L44 -39Z',
      [30, -164],
      [137, -164],
      [12, -26],
      [78, -31],
      [-23, 2],
      60,
    )
    fan(
      '74 -34 Q78 -103 120 -139 L173 -145 L159 -51 L107 -3 L86 -1Z',
      [86, -151],
      [222, -126],
      [69, -13],
      [107, 22],
      [-24, -27],
      70,
    )
    fan(
      '52 31 L77 13 L108 6 L127 20 Q101 39 102 94 L71 115 L57 97 L55 71 L44 56Z',
      [36, 23],
      [142, -12],
      [60, 120],
      [114, 108],
      [-17, 3],
      60,
    )
    fan('22 28 L46 20 L72 10 L39 49Z', [73, 2], [85, 21], [14, 27], [39, 58], [-3, -3], 28)
    fan('8 106 L24 94 L45 94 L58 114 L38 133 L13 133Z', [4, 89], [55, 86], [17, 135], [67, 139], [-4, 2], 25)
    wash(90, 89, 40, 46, '#210f1da6')
    wash(53, -46, 20, 20, '#120e19bb')
    line(
      '18 -36 Q25 -79 70 -140 M74 -42 Q83 -106 119 -135 M48 32 L78 11 L111 5 M51 37 Q49 69 66 100',
      '#ffd78d9c',
      1.6,
    )
    plane('6 -42 L9 -84 L26 -124 L18 -79 L16 -54Z', '#5130379c')
    line('10 -38 L12 -56 L24 -99 M6 -83 L13 -102 L28 -125', '#fdd29c9c', 1.5)
    line('36 6 L60 2 L75 -6 L89 -7 M34 9 L54 8 L70 2', '#42181daa', 0.9)
    wash(53, 10, 22, 9, '#ffd99f9f')
    wash(41, -17, 52, 25, '#1d1014ff')
    wash(43, -13, 37, 16, '#140e12ff')
    wash(22, -39, 22, 10, '#ffce8c7a')
    plane('10 -21 Q 25 -23 46 -32 L78 -40 L67 -23 Q 48 -26 12 -7Z', '#2c1920b8')
    line('9 -19 L31 -23 L54 -31 L75 -35', '#32191be0', 2.3)
    line('14 -25 L31 -27 L52 -36 L75 -40', '#ffcf8c9b', 1.15)
    line('16 -10 Q 31 -22 49 -24 L69 -19 Q55 -8 31 -6 Z', '#190e13', 3.5)
    line('19 -4 Q 37 2 61 -7 L77 -16', '#33181a', 1.8)
    line('25 2 L47 3 L61 -3', '#ffce978e', 1.1)
    // Recessed orbital folds and short fibre insertions on the cheek plate.
    plane('18 -4 Q34 5 61 -6 L73 -13 L60 1 L38 6 L23 3 Z', '#3c171da1')
    line('19 -2 Q28 6 43 4 L63 -2 M54 4 L69 -3 L79 -13', '#37111aaf', 1.14)
    line('24 5 Q44 10 66 0 L76 -8 M21 -30 L44 -41 L59 -54', '#ffdc9caa', 0.85)
    line('19 -7 L14 3 L18 18 M13 -24 L8 -12 L9 6', '#3b1719cc', 0.94)
    for (let k = 0; k < 14; k++) {
      const x = 22 + k * 2.2
      line(x + ' ' + (31 - 0.43 * (x - 23)) + ' q-1 -6 2 -12', k % 3 ? '#35101a67' : '#ffd0949c', 0.63)
    }
    wash(37, -13, 20, 8, '#fe54132f')
    line('16 -2 Q22 22 12 26 M13 25 L18 29 L17 39', '#582e22c9', 1)
    plane('4 37 Q12 31 17 36 L11 39 Z', '#180f13')
    line('20 32 Q30 46 37 55 L47 71 L47 91', '#412521c7', 1.7)
    line('22 32 Q34 49 42 56 L52 74', '#efbc889f', 1.1)
    line('53 14 L73 4 L88 3 M52 19 L73 9 L80 10', '#603124bd', 1.04)
    line('3 -26 L7 -39 L6 -49 L14 -79 M12 -32 L14 -47 L29 -71', '#57332bd4', 1.35)
    for (let j = 0; j < 36; j++) {
      const x = rng(49, 91),
        y = rng(14, 66) - 0.4 * (x - 59)
      line(
        x + ' ' + y + ' l' + rng(-9, -2) + ' ' + rng(6, 18),
        j % 4 ? '#26141c69' : '#e4a16775',
        rng(0.25, 0.99),
      )
    }
    for (let j = 0; j < 22; j++) {
      const x = rng(21, 76)
      line(
        x + ' ' + (-46 - 0.38 * (x - 41)) + ' q-2 -9 ' + rng(4, 19) + ' ' + rng(-26, -63),
        j % 2 ? '#331c1e50' : '#ffdca360',
        rng(0.42, 1.24),
      )
    }
    for (let j = 0; j < 8; j++) {
      const x = rng(66, 118),
        y = rng(-95, 51)
      line(x + ' ' + y + ' l-3 7 l1 4 l-4 11', '#30151b98', 0.75)
    }
    const crack =
      side > 0
        ? '71 -143 L58 -117 L59 -101 L44 -86 L46 -71 L39 -64 L37 -45'
        : '93 -72 L80 -60 L83 -47 L70 -32 L77 -20 L74 -5 L85 4 L78 36 L67 47 L71 56 L59 76 L63 96'
    line(crack, '#3a1616d5', 3.1)
    line(crack, '#f67c2b', 1.38)
    line(crack, '#ffde88', 0.49)
    ctx.restore()
  }
  plane('-44 78 Q-26 65 -8 68 L0 69 L9 68 Q24 67 44 78 L32 77 Q2 72 -34 77Z', '#502522')
  line('-43 78 Q-17 70 0 72 Q24 69 44 78', '#1b0f11', 3.15)
  line('-29 81 Q0 77 30 81', '#e7ad739f', 1.27)
  line('-29 87 Q0 96 29 87', '#462024b4', 2)
  line('-25 101 Q-10 94 -3 99 M5 99 Q12 94 19 101', '#ffd1938f', 1.36)
  for (let j = 0; j < 19000; j++) {
    ctx.fillStyle = j % 2 ? '#210d1130' : '#fbeeb525'
    ctx.fillRect(rng(-140, 140), rng(-159, 136), 0.45, rng(0.31, 1.25))
  }
  return texture(ctx)
}

// Track bundles in the local coordinates of each sculpt. The flow changes at
// the collar, sternum and waist instead of sliding as the bones rotate.
export function muscleShader(shader) {
  shader.vertexShader =
    'attribute float joint; varying vec4 tissue;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\ntissue=vec4(position,joint);',
    )
  shader.fragmentShader =
    'varying vec4 tissue;\n' +
    shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
  #include <color_fragment>
  float muscle = step(.5,tissue.w);
  vec3 local=tissue.xyz;
  float x=abs(local.x), y=local.y, z=local.z;
  float shoulder=smoothstep(.505,.586,y-.09*x);
  float upper=smoothstep(.355,.399,y-.12*x);
  float neck=x-.72*(y-.55)+.065*sin(10.*y)+.29*z;
  float chest=(y-.468)*(1.+1.85*x)-1.1*x*x+.112*z+.016*sin(12.*x);
  float abdomen=x+.023*cos(19.*y+7.*x)-.31*z+.2*y;
  float side=step(1.5,tissue.w);
  float arc=atan(local.x,-z+.00001);
  float band=mix(mix(abdomen,chest,upper),neck,shoulder);
  float flow=mix(band*274.,arc*19.+sin(7.*arc+12.*y)*.53+5.*sin(y*10.+arc),side);
  flow+=.39*sin(73.*y+28.*x+57.*z)+.16*sin(164.*x-98.*y+72.*z);
  float fine=flow*4.13+.48*sin(flow*1.7)+.38*sin(215.*y+346.*x);
  float aa=1.-smoothstep(.8,3.6,fwidth(flow));
  float micro=aa*(1.-smoothstep(.68,3.2,fwidth(fine)));
  float cord=aa*(.21*sin(flow)+.12*sin(2.*flow+.68)+.07*cos(3.*flow));
  float fibre=micro*(.21*sin(fine)+.092*sin(2.8*fine)+.074*cos(fine*1.74));
  float tendon=aa*pow(max(0.,cos(flow*.417+.52*sin(32.*y))),12.);
  float relief=muscle*(cord+fibre*.51);
  diffuseColor.rgb *= 1.+muscle*(cord+fibre);
  diffuseColor.rgb += muscle*tendon*vec3(.113,.042,.023);
  `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
  #include <roughnessmap_fragment>
  roughnessFactor=mix(roughnessFactor,.435-.125*relief,muscle);
  `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
  #include <normal_fragment_maps>
  vec3 fibreDelta=dFdx(relief)*normalize(dFdx(-vViewPosition))+dFdy(relief)*normalize(dFdy(-vViewPosition));
  normal=normalize(normal-.42*fibreDelta);
  `,
      )
}
