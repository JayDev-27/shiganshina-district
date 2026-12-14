import * as T from 'three'
import { Sky } from 'three/addons/objects/Sky.js'
import { rnd, canvas, texture, sin } from '../core/math.js'
import { time, night } from '../materials/surfaces.js'
function cloudTexture() {
  const c = canvas(1024)
  c.fillStyle = '#808080'
  c.fillRect(0, 0, 1024, 1024)
  c.imageSmoothingQuality = 'high'
  for (let j = 0; j < 8; j++) {
    const n = 4 << j,
      b = canvas(n),
      pad = canvas(n + 2)
    for (let i = 0; i < n * n; i++) {
      const v = rnd(0, 256) | 0
      b.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'
      b.fillRect(i % n, Math.floor(i / n), 1, 1)
    }
    c.globalAlpha = 0.91 / (1 + j * 1.39)
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) pad.drawImage(b.canvas, 1 + n * i, 1 + n * k)
    c.drawImage(pad.canvas, 1, 1, n, n, 0, 0, 1024, 1024)
  }
  const tex = texture(c, false)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  return tex
}
const skies = [
  ['Late morning', -0.94, 0.84, -0.47, 0xffdfb2, 4.24, 0xa1caff, 0xe8ad7f, 1.21, 0xa2b8cb, 0, 0.26],
  ['High noon', -0.31, 1, 0.22, 0xfff3d4, 3.97, 0xc0ddff, 0xe2b692, 1.63, 0xbecfdc, 0, 0.36],
  ['Golden hour', -0.85, 0.33, 0.39, 0xff9d51, 4.6, 0xb4b8ee, 0xd5916b, 1.29, 0xe1b194, 0, 0.28],
  ['Night', 0.6, 0.85, 0.39, 0x93bafa, 0.81, 0x6883cd, 0x78658a, 0.67, 0x34405f, 1, 0.066],
  ['Dawn', 0.34, 0.26, 0.78, 0xffb675, 3.3, 0xb5c7ec, 0xe99c69, 1.24, 0xf6c8ac, 0, 0.22],
]
export function light(w, renderer) {
  const { scene } = w
  const sky = new Sky(),
    u = sky.material.uniforms
  sky.scale.setScalar(3600)
  sky.renderOrder = 20
  scene.add(sky)
  u.rayleigh.value = 1.62
  u.turbidity.value = 3.7
  u.mieCoefficient.value = 0.004
  u.mieDirectionalG.value = 0.82
  u.clock = time
  u.night = night
  u.cloud = { value: cloudTexture() }
  u.sunset = { value: 0 }
  w.cloudTexture.value = u.cloud.value
  const horizon = { value: new T.Color() }
  u.horizon = horizon
  sky.material.fragmentShader =
    'uniform vec3 horizon; uniform sampler2D cloud; uniform float clock,night,sunset;\n' +
    sky.material.fragmentShader.replace(
      'gl_FragColor = vec4( retColor, 1.0 );',
      `
    float h=max(.012,direction.y);
    vec2 p=direction.xz/(h+.065)*.052+vec2(.27+clock*.0012,.22+clock*.00039);
    float n=texture2D(cloud,p).r*.81+texture2D(cloud,p*3.51).r*.19;
    float f=smoothstep(.493,.551,n)*smoothstep(.01,.135,h);
    float k=texture2D(cloud,p-vec2(.001,.014)).r;
    float lightness=smoothstep(-.06,.136,n-k+.025);
    vec3 cumulus=mix(vec3(.65,.74,.88),vec3(3.3,3.12,2.67),lightness);
    cumulus*=mix(vec3(1.),vec3(1.,.52,.23),sunset);
    vec3 skyBlue=mix(vec3(1.1,1.24,1.32),vec3(.033,.215,.563),smoothstep(.01,.315,h));
    vec3 day=mix(skyBlue,retColor,.19)+pow(max(0.,cosTheta),14.)*vec3(1.,.82,.45);
    day=mix(day,vec3(2.4,.73,.27),sunset*pow(1.-h,5.)*.72);
    float star=step(.998,fract(sin(dot(floor(direction.xz/(h+.12)*417.),vec2(73.3,95.7)))*3761.12));
    vec3 dark=vec3(.009,.021,.064)*(1.-h*.8)+vec3(.86)*star+vec3(1.4)*pow(max(0.,cosTheta),800.);
    vec3 highSky=mix(mix(day,cumulus,f*.94),dark+cumulus*f*.012,night);
    gl_FragColor=vec4(mix(horizon,highSky,smoothstep(-.011,.116,direction.y)),1.);
  `,
    )
  scene.fog = new T.FogExp2(0x9bb6cb, 0.00246)
  const key = new T.DirectionalLight(),
    fill = new T.HemisphereLight(),
    pm = new T.PMREMGenerator(renderer)
  scene.add(key, fill, key.target)
  key.castShadow = true
  key.shadow.mapSize.set(4096, 4096)
  Object.assign(key.shadow.camera, { near: 1, far: 850, left: -226, right: 226, bottom: -212, top: 212 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.00019
  key.shadow.normalBias = 0.061
  key.shadow.radius = 2
  const atmosphere = new T.Scene(),
    copy = new Sky()
  copy.material = sky.material
  copy.scale.setScalar(180)
  atmosphere.add(copy)
  let env
  function set(index) {
    const [name, x, y, z, sun, power, upper, lower, bounce, fog, dark, reflections] = skies[index]
    w.period = index
    w.periodName = name
    key.color.set(sun)
    key.intensity = power
    fill.color.set(upper)
    fill.groundColor.set(lower)
    fill.intensity = bounce
    key.position.set(x, y, z).normalize().multiplyScalar(413)
    w.paintGround(key.position)
    scene.fog.color.set(fog)
    horizon.value.copy(scene.fog.color)
    u.sunPosition.value.copy(key.position)
    u.sunset.value = +(index === 2 || index === 4)
    night.value = dark
    env?.dispose()
    env = pm.fromScene(atmosphere, 0.025, 0.1, 350, { size: 128 })
    scene.environment = env.texture
    scene.environmentIntensity = reflections
    renderer.shadowMap.needsUpdate = true
  }
  set(0)
  w.sun = key
  w.setTime = set
  w.sky = sky
}
