import * as T from 'three'
import { sin, cos, seeded, TAU, vec } from '../core/math.js'
import { gravity, waterline, waveHeight } from './hydraulics.js'

// A tileable field of small capillary waves, light filaments and foam.
// Only the larger gravity waves displace the mesh or affect buoyancy.
export function currentMap() {
  const n = 256,
    k = 12,
    r = seeded(9305),
    data = new Uint8Array(4 * n * n)
  const cells = Array.from({ length: k * k }, () => [r(0.06, 0.94), r(0.06, 0.94)])
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = i / n,
        v = j / n
      const x = u * k + 0.32 * sin(TAU * (u + v * 3)) + 0.19 * sin(TAU * (u * 6 - v))
      const y = v * k + 0.41 * cos(TAU * (u * 2 + v)) + 0.13 * cos(TAU * (v * 5 + u * 4))
      let a = 2,
        b = 2
      for (let q = Math.floor(y) - 1; q <= Math.floor(y) + 1; q++)
        for (let p = Math.floor(x) - 1; p <= Math.floor(x) + 1; p++) {
          const f = cells[((q + k) % k) * k + ((p + k) % k)]
          const d = (p + f[0] - x) ** 2 + (q + f[1] - y) ** 2
          if (d < a) {
            b = a
            a = d
          } else if (d < b) b = d
        }
      const offset = (j * n + i) * 4
      data[offset] =
        128 + 53 * sin(x * TAU + 0.63 * sin(y * TAU)) + 36 * cos(TAU * (x + y)) + 29 * sin(TAU * (x * 3 + y))
      data[offset + 1] = 128 + 55 * cos(TAU * y) + 43 * sin(TAU * (x - y)) + 25 * cos(TAU * (2 * y + x))
      data[offset + 2] = 255 * Math.exp(-14 * (Math.sqrt(b) - Math.sqrt(a)))
      data[offset + 3] = 255 * Math.min(1, Math.sqrt(a) * 1.36)
    }
  const tex = new T.DataTexture(data, n, n)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = tex.needsUpdate = true
  return tex
}

export function disturbances(w, liquid) {
  const rings = Array.from({ length: 8 }, () => new T.Vector4(0, 0, -10, 0))
  const drops = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({
      color: 0xb8ecf5,
      roughness: 0.14,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    }),
    192,
  )
  liquid.add(drops)
  drops.frustumCulled = false
  drops.renderOrder = 1
  const particles = Array.from({ length: drops.instanceMatrix.count }, () => ({ t: -10, p: vec(), v: vec() }))
  const r = seeded(7238),
    o = new T.Object3D()
  let cursor = 0,
    index = 0
  w.wake = (pos, strength) => {
    const now = w.water.clock.value
    rings[cursor++ % rings.length].set(pos.x, pos.z, now, strength)
    for (let i = 0; i < 36 * strength; i++) {
      const p = particles[index++ % particles.length],
        ang = r(0, TAU),
        speed = r(0.48, 1.8) * Math.sqrt(strength)
      p.t = now
      p.p.set(pos.x + 0.24 * cos(ang), waterline + waveHeight(pos.x, pos.z, now), pos.z + 0.24 * sin(ang))
      p.v.set(cos(ang) * speed, r(1.1, 4.1) * Math.sqrt(strength), sin(ang) * speed)
      p.size = r(0.012, 0.038) * Math.sqrt(strength)
    }
  }
  return {
    rings,
    update(t) {
      drops.count = 0
      for (const p of particles) {
        const age = t - p.t
        if (age < 0 || age > (2 * p.v.y) / gravity) continue
        o.position.copy(p.p).addScaledVector(p.v, age)
        o.position.y -= 0.5 * gravity * age * age
        const s = p.size
        o.scale.set(s, s * (1.2 + Math.abs(p.v.y - gravity * age) * 0.46), s)
        o.rotation.z = -p.v.x * 0.28
        o.rotation.x = p.v.z * 0.28
        o.updateMatrix()
        drops.setMatrixAt(drops.count++, o.matrix)
      }
      if (drops.count) drops.instanceMatrix.needsUpdate = true
    },
  }
}

export const canalShader = `
uniform sampler2D mirror,current;
uniform float dark,live,density;
uniform vec3 sun,sky,lightColor;
uniform vec4 wakes[8];

float hull(vec2 q){
  vec2 d=abs(q)-vec2(1.24,3.45);
  return length(max(d,vec2(0.)))+min(max(d.x,d.y),0.);
}

void main(){
  vec2 p=point.xz;
  vec3 view=cameraPosition-point;
  float dist=length(view);
  vec3 eye=view/dist;
  float t=clock;
  vec3 h=surface(p);
  float bank=4.73-abs(p.x+32.);
  float side=min(hull(p-vec2(-32.92,52.)),hull(p-vec2(-31.08,-16.)));
  side=min(side,min(hull(p-vec2(-31.08,-58.)),hull(p-vec2(-32.92,-109.))));
  float edge=max(0.,min(side,bank));
  float fine=1.-smoothstep(9.,55.,dist);
  vec4 micro=texture2D(current,p*vec2(.16,.21)+vec2(.008,-.048)*t);
  vec4 crossflow=texture2D(current,p.yx*vec2(.29,-.34)+micro.rg*.038+vec2(-.024,.009)*t);
  vec2 ripple=(micro.rg+crossflow.gr-1.);
  h.yz=h.yz*.66+ripple*.067*fine;
  float churn=0., crest=0.;
  for(int i=0;i<8;i++){
    vec4 w=wakes[i];
    float age=t-w.z;
    if(age<0.||age>2.||w.w<=0.)continue;
    vec2 delta=p-w.xy-vec2(0.,age*.17);
    float d=length(delta);
    float front=d-.16-age*1.82;
    float amp=w.w*(1.-smoothstep(.04,2.,age))*exp(-abs(front)*4.);
    h.yz+=delta/max(.025,d)*amp*(.34*cos(front*24.)+.15*sin(front*41.+age*5.));
    crest+=amp*smoothstep(.18,.96,cos(front*24.))*(.54+micro.a);
    churn+=amp*(.33+micro.b)+w.w*(1.-smoothstep(0.,.65,age))*(1.-smoothstep(.12,.66,d));
  }
  vec3 n=normalize(vec3(-h.y,1.,-h.z));
  float ndv=max(0.,dot(n,eye));
  vec3 ray=reflect(-eye,n);
  float fresnel=.026+.90*pow(1.-ndv,4.7);
  vec3 reflection=sky*(.36+.6*max(ray.y,0.));
  if(live>.001){
    vec2 uv=projected.xy/projected.w*.5+.5;
    vec2 slope=(mat3(viewMatrix)*vec3(h.y,0.,h.z)).xy;
    vec2 shift=(slope*vec2(.052,.083)+vec2(h.z,h.y)*.044)*(1.+.5*fine);
    vec2 e=min(uv,1.-uv);
    float fade=smoothstep(0.,.046,min(e.x,e.y));
    vec3 image=texture2D(mirror,clamp(uv+shift*fade,.002,.998)).rgb;
    // Compress the HDR cloud layer before mixing with transmitted light.
    image/=1.+.51*max(image.r,max(image.g,image.b));
    reflection=mix(reflection,image,fade*live);
  }
  // Refract the light pattern onto the submerged cobbles. Long paths
  // absorb warm light first, particularly along the dark retaining wall.
  vec3 through=refract(-eye,n,.7502);
  float path=(.982+h.x)/max(.28,-through.y);
  vec2 bed=p+through.xz*path;
  vec4 light1=texture2D(current,bed*.109+vec2(.014,-.027)*t+ripple*.024);
  vec4 light2=texture2D(current,bed.yx*.143+vec2(-.015,-.013)*t);
  float caustic=pow(min(light1.b,light2.b)+.27*max(light1.b,light2.b),1.1);
  float light=1.-.92*dark;
  float occlusion=mix(.37,1.,smoothstep(0.,1.45,edge));
  float shade=mix(.55,1.,smoothstep(-.08,1.1,dot(normalize(sun),vec3(0.,1.,0.))));
  vec3 body=mix(vec3(.008,.145,.143),vec3(.008,.074,.09),smoothstep(1.,1.67,path));
  body*=.76+.31*light1.a+.17*light2.a;
  body+=vec3(.38,.56,.37)*caustic*.48*shade*fine;
  body*=light*occlusion;
  float shine=max(0.,dot(ray,normalize(sun)));
  vec3 glint=lightColor*(pow(shine,850.)*4.6+pow(shine,100.)*.24)*light;
  float lace=1.-smoothstep(.01,.22,edge+(.5-micro.a)*.23+h.x);
  float foam=clamp(lace*(.055+.54*micro.b+.31*crossflow.b)+churn*(.51+.66*crossflow.b),0.,.96);
  float blend=clamp(fresnel+.059,0.,.95);
  vec3 col=mix(body,reflection*mix(.7,1.,occlusion),blend)+glint;
  col+=light*vec3(.35,.54,.61)*crest;
  col+=light*vec3(.52,.75,.80)*smoothstep(.125,.195,h.y*.78+h.z*.67)*fine;
  col=mix(col,vec3(.8,.98,.96)*light,foam);
  float alpha=clamp(.73+.34*blend+.31*foam+.3*glint.r+.18*dark,.62,1.);
  gl_FragColor=vec4(mix(sky,col,exp(-density*density*dist*dist)),alpha);
}`
