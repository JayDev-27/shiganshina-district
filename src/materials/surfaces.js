import * as T from 'three'
import { rnd, floor, clamp, lerp, sin, cos, TAU, min, max, abs, canvas, texture } from '../core/math.js'

// A repeating material array. R stores albedo with cavity occlusion, GB the
// tangent normal and A the local roughness. Tile periods are in metres.
export const S = {
  plain: 0,
  oak: 1,
  plaster: 2,
  wall: 3,
  tile: 4,
  paving: 5,
  dirt: 6,
  foundation: 7,
  field: 8,
  glass: 9,
  metal: 10,
  leaf: 11,
  light: 12,
  cloth: 13,
  water: 14,
}
const periods = [1, 2, 4, 16, 3.2, 4, 9, 3.6, 25, 2, 2, 3, 1, 1, 5]
const N = 512
function noise() {
  const values = Float32Array.from({ length: N * N }, () => rnd(-1, 1))
  return (u, v, n, m = n) => {
    u *= n
    v *= m
    const i = floor(u),
      j = floor(v),
      a = i % n,
      b = (i + 1) % n,
      c = (j % m) * N,
      d = ((j + 1) % m) * N
    let x = u - i,
      y = v - j
    x = x * x * (3 - 2 * x)
    y = y * y * (3 - 2 * y)
    return lerp(lerp(values[c + a], values[c + b], x), lerp(values[d + a], values[d + b], x), y)
  }
}
export function patterns() {
  const data = new Uint8Array(N * N * 4 * periods.length),
    f = noise()
  for (let layer = 0; layer < periods.length; layer++) {
    const ht = new Float32Array(N * N)
    const rows = [0, 0, 0, 13, 10, 19, 0, 12][layer]
    const cols = [0, 0, 0, 6, 14, 12, 0, 6][layer]
    const stones = Array.from({ length: rows || 0 }, () =>
      Array.from({ length: cols }, () => [rnd(-0.16, 0.13), rnd(-0.16, 0.16), rnd(0.005, 0.028)]),
    )
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const i = x + N * y,
          o = (i + layer * N * N) * 4,
          u = x / N,
          v = y / N
        const base = f(u, v, 4),
          grain = rnd(-1, 1),
          grit = f(u, v, 90),
          dust = f(u, v, 24)
        const mottled = base * 0.12 + dust * 0.09 + grit * 0.07 + grain * 0.043
        let a = 0.87 + mottled,
          h = grit * 0.16 + grain * 0.13,
          r = 0.86 + grain * 0.03
        if (rows) {
          const tile = layer === 4,
            cobble = layer === 5
          const jitter = tile ? 0 : cobble ? 0.049 : 0.023
          const yy = (v + 1) * rows + jitter * (grit + dust),
            row = floor(yy),
            sy = yy - row
          let xx = (u + 1) * cols + (row % 2) * 0.5 + jitter * (grit + base)
          let col = floor(xx),
            sx = xx - col,
            arr = stones[row % rows]
          if (!tile) {
            if (sx < arr[col % cols][1]) col--
            else if (sx >= 1 + arr[(col + 1) % cols][1]) col++
            const l = arr[col % cols][1],
              rr = arr[(col + 1) % cols][1]
            sx = (xx - col - l) / (1 + rr - l)
          }
          const cell = arr[col % cols]
          const dx = min(sx, 1 - sx),
            dy = min(sy, 1 - sy),
            k = cobble ? 0.145 : 0.068
          const edge = clamp(
            (min(dx * (tile ? 1 : 1.7), dy) - cell[2] - max(0, 0.14 - dx - dy) * 0.43) / k,
            0,
            1,
          )
          a = (0.84 + cell[0] + mottled) * (tile ? 0.5 + 0.5 * edge : 0.44 + 0.56 * edge)
          h += edge * 2.7 + cell[0] * 2
          if (tile) {
            h += cos((sx - 0.5) * TAU) * 1.95 - 3.4 * sy
            a *= 1 - 0.17 * sy + 0.07 * sin(TAU * sx)
            r = 0.72 + grit * 0.12
          } else {
            h += 0.6 * dust + 0.32 * grit
            a -= 0.115 * max(0, f(u, v, 30, 3) + dust * 0.47)
          }
        } else if (layer === 1) {
          const g = u + 0.018 * f(u, v, 8, 2) + 0.0025 * sin(v * TAU * 7)
          const veins = sin(TAU * 54 * g + f(u, v, 80, 8) * 2) + 0.5 * f(u, v, 200, 6)
          a = 0.77 + veins * 0.077 + f(u, v, 48, 2) * 0.15 + grain * 0.07
          h += veins * 0.38
        } else if (layer === 6 || layer === 8) {
          a = 0.82 + mottled * 1.7 + f(u, v, 9) * 0.08
          h += grit * 0.62 + grain * 0.24
        } else if (layer === 9) {
          a = 0.73 + 0.15 * f(u, v, 4, 1)
          h *= 0.02
          r = 0.12
        } else if (layer === 10) {
          r = 0.36 + 0.17 * mottled
        } else if (layer === 11) {
          a = 0.81 + grit * 0.2 + dust * 0.21 + grain * 0.13
          h += grit * 0.38
        } else if (layer === 14) {
          h = f(u, v, 12, 44) + f(u, v, 5, 10) * 1.3
          r = 0.15
          a = 0.87 + grit * 0.1
        } else if (layer !== 2) {
          a = 0.97 + grain * 0.035
          h *= 0.12
        }
        data[o] = clamp(a * 255, 0, 255)
        ht[i] = h
        data[o + 3] = clamp(r * 255, 0, 255)
      }
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const o = (x + N * (y + layer * N)) * 4
        const dx = ht[((x + N - 1) % N) + y * N] - ht[((x + 1) % N) + y * N],
          dy = ht[x + ((y + N - 1) % N) * N] - ht[x + ((y + 1) % N) * N]
        const l = 127 / Math.hypot(dx, dy, 3.25)
        data[o + 1] = 128 + dx * l
        data[o + 2] = 128 + dy * l
      }
  }
  const t = new T.DataArrayTexture(data, N, N, periods.length)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.generateMipmaps = true
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}
export const time = { value: 0 },
  night = { value: 0 }
export function surfaces() {
  const map = patterns(),
    cloudTexture = { value: null }
  const ctx = canvas(2048)
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, 2048, 2048)
  ctx.translate(1024, 1024)
  ctx.scale(5, 5)
  const occlusion = texture(ctx, false)
  function footprint(x, z, w, d, angle = 0, intensity = 1) {
    ctx.save()
    ctx.translate(x, z)
    ctx.rotate(-angle)
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = 'rgba(35,29,24,' + intensity * (0.06 + i * 0.04) + ')'
      const p = 1.3 * (1 - i / 6) ** 2
      ctx.fillRect(-w / 2 - p, -d / 2 - p, w + 2 * p, d + 2 * p)
    }
    ctx.restore()
  }
  const mat = new T.MeshStandardMaterial({ roughness: 1 })
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      layers: { value: map },
      drift: cloudTexture,
      uTime: time,
      uNight: night,
      groundAO: { value: occlusion },
    })
    const common = 'varying vec3 pat; varying vec3 wp; varying vec3 windowUV; uniform float uTime;\n'
    shader.vertexShader =
      common +
      'attribute vec2 finish;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vec2 span=abs(normal.y)>.9?size.xz:(abs(normal.x)>.9?size.zy:size.xy);
        vec3 pos=instanceMatrix[3].xyz;
        windowUV=vec3(uv,fract(dot(pos,vec3(.378,.612,.776))));
        pat=vec3(uv*span*finish.y+fract(pos.xy*.337+pos.z*.219),finish.x);
        if(finish.x==4. && abs(instanceMatrix[0].y)>.15 && normal.y>.95)
          pat.xy=pat.yx*vec2(1.,sign(instanceMatrix[0].y));
        if(finish.x==11. || finish.x==13.) {
          float wind=sin(pos.x*.8+pos.z*.3+uTime*2.+position.y*2.)*.6+sin(uTime*3.+pos.z+position.z*4.)*.4;
          transformed.x+=wind*(finish.x==11.? .041*(position.y+.65):.115*(.5-position.y));
        }
        wp=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;`,
      )
    shader.fragmentShader =
      common +
      'uniform highp sampler2DArray layers; uniform sampler2D groundAO,drift; uniform float uNight;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        float kind=floor(pat.z+.5);
        vec2 st=pat.xy;
        if(kind==14.)st+=uTime*vec2(.043,.019);
        vec4 surface=texture(layers,vec3(st,kind));
        diffuseColor.rgb*=surface.r;
        float cloud=texture2D(drift,(wp.xz+wp.y*vec2(.88,.62))*.0033+vec2(.2+uTime*.00091,.52)).r;
        diffuseColor.rgb*=1.055-.33*smoothstep(.46,.63,cloud);
        if(kind==5.||kind==6.||kind==8.){
          float wear=texture(layers,vec3(wp.xz*.066,6.)).r;
          float moss=smoothstep(.1,.55,1.-wear);
          diffuseColor.rgb*=mix(vec3(1.04,1.02,1.),vec3(.53,.48,.28),moss*.52);
          if(kind==5.){
            float rut=1.-smoothstep(.07,.54,abs(abs(wp.x+sin(wp.z*.18)*.23)-2.1));
            diffuseColor.rgb*=1.-rut*.18;
          }
        }
        if(kind==9.){
          vec2 pane=windowUV.xy;
          float gather=.103+.169*pow(abs(pane.y-.46)*1.8,1.71);
          float fold=.69+.19*cos(97.*pane.x+sin(pane.y*4.8)*2.7)+.081*sin(210.*pane.x);
          float hanging=step(.34,windowUV.z)*(1.-smoothstep(gather-.007,gather+.005,min(pane.x,1.-pane.x)));
          vec3 back=mix(vec3(.016,.033,.046),vec3(.085,.142,.151),pane.y);
          back=mix(back,vec3(.46,.354,.229)*fold,hanging);
          float glint=smoothstep(.955,.995,cos((pane.x-pane.y*.67)*10.+windowUV.z*2.));
          float wear=smoothstep(.0,.068,min(min(pane.x,1.-pane.x),min(pane.y,1.-pane.y)));
          diffuseColor.rgb=(back+glint*vec3(.034,.041,.048))*(.61+.39*wear);
        }
        if(kind==2.){
          float dirt=texture(layers,vec3(wp.xz*.26+wp.y*vec2(.021,.045),6.)).r;
          diffuseColor.rgb*=mix(vec3(.42,.29,.15),vec3(1.),smoothstep(.0,.96,wp.y*.17+.67*dirt));
        }
        if(wp.y<1.8 && max(abs(wp.x),abs(wp.z))<202.){
          float ao=texture2D(groundAO,wp.xz*vec2(1.,-1.)/409.6+.5).r;
          diffuseColor.rgb*=mix(ao,1.,smoothstep(.0,1.8,wp.y));
        }
        if(kind==3.){
          float stain=texture(layers,vec3(wp.xz*.022+vec2(wp.y*.002),6.)).r;
          float grime=clamp((1.-stain)*.88+(.56-.56*smoothstep(0.,8.,wp.y)),0.,.83);
          float seams=texture(layers,vec3(wp.xz*.012+vec2(wp.y*.008),6.)).r;
          grime+=.46*smoothstep(.14,.57,1.-seams);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.39,.43,.33),grime);
          diffuseColor.rgb*=.81+.19*smoothstep(.1,4.,abs(wp.y-46.));
        }
      `,
        )
        .replace(
          '#include <fog_fragment>',
          `
        #include <fog_fragment>
        #ifdef USE_FOG
          vec3 ray=wp-cameraPosition;
          vec3 center=wp-ray*.5;
          float bank=texture2D(drift,center.xz*.003+uTime*.00041).r;
          float haze=(1.-exp(-length(ray)*.00138))*exp(-max(0.,center.y)*.014);
          vec3 air=mix(vec3(.84,.78,.63),vec3(.046,.076,.135),uNight);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,air,haze*(.22+.58*bank)*(1.-fogFactor));
        #endif
      `,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=surface.a;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=kind==10.?.57:(kind==9.?.32:0.);')
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition);
        vec2 uv0=dFdx(st),uv1=dFdy(st);
        vec3 t=cross(q1,normal)*uv0.x+cross(normal,q0)*uv1.x;
        vec3 b=cross(q1,normal)*uv0.y+cross(normal,q0)*uv1.y;
        vec2 n=(surface.gb-.502)*2.;
        normal=normalize(normal+(t*n.x+b*n.y)*inversesqrt(max(1.e-12,max(dot(t,t),dot(b,b))))*.89);
        if(kind==3. || kind==2. || kind==1. || kind==5. || kind==6. || kind==7.){
          vec2 lamp=vec2(abs(wp.x)-6.45,mod(wp.z+119.,16.)-8.);
          float lightPool=max(0.,1.-length(vec3(lamp,wp.y-3.2))/8.);
          totalEmissiveRadiance+=vec3(.9,.345,.068)*uNight*lightPool*lightPool*(.94+.06*sin(uTime*4.3))*surface.r;
        }
        if(kind==9.){
          vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          float sky=smoothstep(.018,.35,ray.y);
          float clouds=texture2D(drift,ray.xz*.27+ray.y*.12+uTime*.00076).r;
          vec3 glass=mix(vec3(.018,.03,.038),vec3(.092,.174,.248)*(.47+clouds),sky);
          totalEmissiveRadiance=glass*(1.-uNight)+vec3(1.,.43,.109)*uNight*(.061+step(.37,windowUV.z)*(.7+surface.r*.35));
        }
        if(kind==12.)totalEmissiveRadiance=diffuseColor.rgb*(1.4+uNight*4.);
      `,
        )
  }
  return { mat, footprint, cloudTexture }
}
export const period = (s) => 1 / periods[s]
