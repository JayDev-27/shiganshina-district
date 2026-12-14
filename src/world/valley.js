import { Tracks } from './tracks.js'
import { grove } from './groves.js'
import * as T from 'three'
import { sin, abs, mesh, canvas, texture, seeded, smoothstep } from '../core/math.js'
import { fieldHeight, noise, inside, plots } from './layout.js'
import { time } from '../materials/surfaces.js'

function understorey(w) {
  const ground = canvas(3072),
    map = texture(ground, false)
  const pen = canvas(64),
    g = pen.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, '#243322ac')
  g.addColorStop(0.54, '#353d2785')
  g.addColorStop(1, '#34463900')
  pen.fillStyle = g
  pen.fillRect(0, 0, 64, 64)
  w.paintGround = (sun) => {
    ground.fillStyle = '#fff'
    ground.fillRect(0, 0, 3072, 3072)
    const x = -sun.x / sun.y,
      z = -sun.z / sun.y
    const stamp = (u, v, h) => ground.drawImage(pen.canvas, 1536 + u * 2 - h, 1536 + v * 2 - h, 2 * h, 2 * h)
    for (const [u, v, h, , outside] of w.trees)
      if (outside) {
        stamp(u, v, h * 0.83)
        stamp(u + x * h * 0.63, v + z * h * 0.63, h * 1.19)
        stamp(u + x * h * 0.36, v + z * h * 0.36, h * 0.62)
      }
    for (const [u, v, h] of w.shrubs) stamp(u, v, h * 2.8)
    map.needsUpdate = true
  }
  return map
}
function fields() {
  const c = canvas(1024)
  const r = seeded(27361)
  c.translate(512, 512)
  c.scale(3, 3)
  c.translate(0, -390)
  for (const { x, z, w, d, c: cosine, s, color } of plots) {
    c.save()
    c.translate(x, z)
    c.rotate(-Math.atan2(s, cosine))
    c.fillStyle = '#' + new T.Color(color).getHexString()
    c.fillRect(-w, -d, 2 * w, 2 * d)
    for (let i = -w; i < w; i += 0.77) {
      c.fillStyle = i % 4 < 2 ? '#59330936' : '#f8d57e42'
      c.fillRect(i, -d, 0.34, 2 * d)
    }
    for (let i = 0; i < 2200; i++) {
      c.fillStyle = i % 2 ? '#54331533' : '#ffef9d44'
      c.fillRect(r(-w, w), r(-d, d), 0.33, 0.75)
    }
    c.restore()
  }
  return texture(c)
}
function soil(w) {
  const shade = understorey(w),
    farms = fields()
  const sample = (x, z, n) => {
    const a = (x * n) / 512,
      b = (z * n) / 512,
      u = Math.floor(a),
      v = Math.floor(b)
    const fx = smoothstep(a - u, 0, 1),
      fy = smoothstep(b - v, 0, 1)
    const line = (j) => noise(u, j) * (1 - fx) + noise((u + 1) % n, j) * fx
    return line(v) * (1 - fy) + line((v + 1) % n) * fy
  }
  const c = canvas(512),
    random = seeded(721)
  const pixels = c.createImageData(512, 512)
  for (let i = 0; i < 512 * 512; i++) {
    const x = i % 512,
      z = i >> 9
    const layer = (freq) => sample(x, z, freq)
    const grain = 119 + random(-51, 51) + layer(24) * 38 + layer(6) * 24
    pixels.data.set([grain, 128 + layer(3) * 60 + layer(5) * 34 + layer(14) * 23, random(0, 255), 255], 4 * i)
  }
  c.putImageData(pixels, 0, 0)
  const map = texture(c, false)
  map.wrapS = map.wrapT = T.RepeatWrapping
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    bumpMap: map,
    bumpScale: 0.019,
    roughness: 0.95,
  })
  mat.onBeforeCompile = (s) => {
    s.uniforms.clock = time
    s.uniforms.shade = { value: shade }
    s.uniforms.prints = { value: w.tracks.map }
    s.uniforms.farms = { value: farms }
    s.vertexShader =
      'varying vec3 local;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlocal=position;')
    s.fragmentShader =
      'varying vec3 local; uniform float clock;uniform sampler2D shade,farms,prints;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 p=local.xz;
      float t=abs(p.y)-(p.y>0.?154.:130.);
      float track=smoothstep(7.,110.,t)*(21.*sin(t*.026)+31.*sin(t*.009));
      vec2 warp=texture2D(bumpMap,p*.008).rg;
      vec3 n=texture2D(bumpMap,p*.113+warp*.29).rgb;
      float l=texture2D(bumpMap,p*.011).g;
      float cloud=texture2D(bumpMap,p*.0017+clock*vec2(.0013,.0003)).g;
      cloud=mix(cloud,texture2D(bumpMap,p*mat2(.00081,.00068,-.00068,.00081)+clock*.00082).g,.47);
      float distanceFromPath=abs(p.x-track+(n.g-.5)*.32);
      float road=(1.-smoothstep(2.66,3.95,distanceFromPath+(l-.5)*1.65+(n.r-.5)*1.6))*smoothstep(-3.,1.,t);
      float rut=1.-smoothstep(.09,.58,abs(distanceFromPath-1.03));
      vec3 dirt=mix(vec3(.28,.17,.078),vec3(.61,.44,.246),n.r)*(1.-.26*rut);
      vec3 herb=diffuseColor.rgb*(.62+n.r*.64+.39*(l-.5)+.37*(n.g-.5));
      herb=mix(herb,vec3(.31,.28,.068),smoothstep(.53,.91,n.g*.4+l*.6)*.67);
      vec2 fieldUV=vec2(.5)+(p-vec2(0.,390.))*vec2(3.,-3.)/1024.;
      vec4 crop=texture2D(farms,fieldUV);
      herb=mix(herb,crop.rgb*(.59+.43*l+.46*n.r),crop.a);
      float pasture=smoothstep(.46,.66,l*.41+n.g*.59);
      dirt=mix(dirt,herb,(1.-smoothstep(.18,.72,distanceFromPath))*pasture*.68);
      vec3 shadeColor=texture2D(shade,vec2(.5)+p*vec2(1.,-1.)/1536.).rgb;
      shadeColor=mix(shadeColor,vec3(1.),smoothstep(716.,757.,max(abs(p.x),abs(p.y))));
      float bank=smoothstep(.23,.47,1.-abs(dot(normalize(vNormal),mat3(viewMatrix)*vec3(0.,1.,0.)))+n.g*.24);
      herb=mix(herb,vec3(.22,.18,.113)*(.63+n.r*.77),bank*.73);
      vec3 surface=mix(herb,dirt,road);
      vec2 treadUV=(p-vec2(0.,190.))/128.+.5;
      if(all(lessThan(abs(treadUV-.5),vec2(.5)))) {
        vec4 printMask=texture2D(prints,treadUV);
        vec3 grain=texture2D(bumpMap,p*.39).rgb;
        vec3 soil=vec3(.36,.205,.097)*(.37+n.r*.67+l*.28+grain.b*.44);
        surface=mix(surface,soil*(.08+printMask.r*1.38),printMask.a);
      }
      diffuseColor.rgb=surface*(.67+.4*smoothstep(.24,.61,cloud))*shadeColor;
    `,
      )
  }
  return mat
}
// Six tiles across per level. The centre three by three tiles of the
// parent are always exactly covered by the finer ring, including for
// negative coordinates. The outermost edge lies beyond the far plane.
export function rings(x, z) {
  const result = []
  let inner = null
  for (const [level, count] of [64, 32, 24, 16, 12].entries()) {
    const span = 96 * 2 ** level
    const x0 = (Math.floor(x / (2 * span)) * 2 - 2) * span
    const z0 = (Math.floor(z / (2 * span)) * 2 - 2) * span
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 6; j++) {
        const u = x0 + i * span,
          v = z0 + j * span
        if (inner && u >= inner.x0 && u < inner.x1 && v >= inner.z0 && v < inner.z1) continue
        result.push({ key: level + '/' + u + '/' + v, x: u, z: v, span, count })
      }
    inner = { x0, z0, x1: x0 + 6 * span, z1: z0 + 6 * span }
  }
  return result
}
function patch({ x, z, span, count }) {
  const geo = new T.BufferGeometry()
  const n = count + 1,
    size = n * n + 4 * n,
    step = span / count
  const p = new T.BufferAttribute(new Float32Array(3 * size), 3)
  const rgb = new T.BufferAttribute(new Float32Array(3 * size), 3)
  const uv = new T.BufferAttribute(new Float32Array(2 * size), 2)
  const idx = [],
    low = new T.Color(0x365e33),
    high = new T.Color(0xadc45a),
    col = new T.Color()
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = x + i * step,
        v = z + j * step,
        k = j * n + i
      const city = inside(u, v, -4)
      const h = fieldHeight(u, v) - (city ? (abs(u + 32) < 9 && v < 84 && v > -144 ? 1.16 : 0.13) : 0.012)
      p.setXYZ(k, u, h, v)
      uv.setXY(k, u * 0.21, v * 0.21)
      const pigment =
        0.5 +
        0.24 * noise(u * 0.016, v * 0.016) +
        0.21 * noise(u * 0.046, v * 0.046) +
        0.06 * noise(u * 0.164, v * 0.164)
      col.lerpColors(low, high, pigment)

      rgb.setXYZ(k, col.r, col.g, col.b)
      if (i && j) idx.push(k - n - 1, k - 1, k, k - n - 1, k, k - n)
    }
  // Soft under-canopy shade beyond the static town atlas. Include the
  // neighbouring stands in every stamp to keep tile boundaries continuous.
  if (span <= 192 && (x < -672 || x + span > 672 || z < -672 || z + span > 672)) {
    for (let u = Math.floor((x - 19) / 96); u <= Math.floor((x + span + 19) / 96); u++)
      for (let v = Math.floor((z - 19) / 96); v <= Math.floor((z + span + 19) / 96); v++) {
        for (const tree of grove(u, v)) {
          const cx = (tree.x - x) / step,
            cz = (tree.z - z) / step,
            rad = (tree.h * 0.59) / step
          for (let j = Math.max(0, Math.ceil(cz - rad)); j <= Math.min(count, cz + rad); j++)
            for (let i = Math.max(0, Math.ceil(cx - rad)); i <= Math.min(count, cx + rad); i++) {
              const k = j * n + i,
                shade = 1 - 0.63 * (1 - smoothstep(((i - cx) ** 2 + (j - cz) ** 2) / (rad * rad), 0, 1))
              rgb.setXYZ(k, rgb.getX(k) * shade, rgb.getY(k) * shade, rgb.getZ(k) * shade)
            }
        }
      }
  }
  // Skirts overlap the adjacent sampling grid. Copy surface normals below
  // so the edge cannot leave a black line through grazing-angle sun.
  const border = [(i) => i, (i) => i * n + count, (i) => n * n - 1 - i, (i) => (count - i) * n]
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < n; i++) {
      const k = n * n + j * n + i,
        a = border[j](i)
      p.setXYZ(k, p.getX(a), p.getY(a) - Math.min(step * 1.7, 120), p.getZ(a))
      rgb.copyAt(k, rgb, a)
      uv.copyAt(k, uv, a)
    }
  geo.setAttribute('position', p)
  geo.setAttribute('color', rgb)
  geo.setAttribute('uv', uv)
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const normal = geo.attributes.normal
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < n; i++) {
      const k = n * n + j * n + i,
        a = border[j](i)
      normal.copyAt(k, normal, a)
      if (i) {
        const b = border[j](i - 1)
        idx.push(b, a, k, b, k, k - 1)
      }
    }
  geo.setIndex(idx)
  geo.computeBoundingSphere()
  return geo
}
export function valley(w) {
  w.tracks = new Tracks()
  const material = soil(w)
  const active = new Map()
  w.groundPatches = new T.Group()
  w.scene.add(w.groundPatches)
  let previous = ''
  w.streamLand = (eye) => {
    const location = Math.floor(eye.x / 192) + '/' + Math.floor(eye.z / 192)
    if (previous === location) return
    previous = location
    const tiles = rings(eye.x, eye.z)
    const wanted = new Set(tiles.map((t) => t.key))
    for (const [key, item] of active)
      if (!wanted.has(key)) {
        active.delete(key)
        w.groundPatches.remove(item)
        item.geometry.dispose()
      }
    for (const tile of tiles) {
      if (active.has(tile.key)) continue
      const chunk = mesh(w.groundPatches, patch(tile), material)
      chunk.receiveShadow = true
      active.set(tile.key, chunk)
    }
  }
}
