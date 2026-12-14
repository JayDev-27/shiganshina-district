import { streetRig } from '../core/street.js'
import { articulate } from './motion.js'
import { muscleShader } from './colossus.js'
import { face } from './face.js'
import { trunk, longBone, hand, finger, basalt } from './anatomy.js'
import { hairLock } from '../player/portrait.js'
import * as T from 'three'
import { loft, Sculpt } from '../player/sculpt.js'
import { mesh, canvas, texture, cos, sin, clamp, seeded, PI } from '../core/math.js'
const skins = [0xc28163, 0x9f604b, 0xe6aa80, 0xae7556, 0x714a41, 0xd59a78]
const manes = [0x362623, 0x5c3a2e, 0xa78050, 0x282331, 0x713832, 0xb69e86]
const reticle = new T.MeshBasicMaterial({ color: 0xffae4a })
const farMat = new T.MeshLambertMaterial({ vertexColors: true })
const cage = new T.MeshBasicMaterial({ color: 0x86f7ed, wireframe: true, transparent: true, opacity: 0.48 })
let grain, veins, umbra
function shadowMat() {
  if (!umbra) {
    const c = canvas(128),
      g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#19101edb')
    g.addColorStop(0.46, '#140e1c81')
    g.addColorStop(1, '#11121a00')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
    umbra = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: texture(c) })
  }
  return umbra
}
function dermis(boss) {
  if (!grain) {
    const r = seeded(392),
      a = canvas(512),
      b = canvas(512)
    a.fillStyle = '#ffffff'
    a.fillRect(0, 0, 512, 512)
    b.fillStyle = '#808080'
    b.fillRect(0, 0, 512, 512)
    for (let j = 0; j < 12500; j++) {
      const x = r(0, 512),
        y = r(0, 512)
      b.fillStyle = r() > 0.5 ? '#ffffff34' : '#00000033'
      b.fillRect(x, y, 1, 2)
      a.fillStyle = '#a4493230'
      a.fillRect(x, y, 1.5, 1.5)
    }
    for (let i = 0; i < 24; i++) {
      const x = r(0, 512),
        y = r(0, 512),
        sign = r() < 0.5 ? 1 : -1
      for (const c of [a, b]) {
        c.beginPath()
        c.moveTo(x, y)
        c.quadraticCurveTo(x + 22 * sign, y + 30, x + 12 * sign, y + 47)
        c.bezierCurveTo(x + 9 * sign, y + 63, x + 47 * sign, y + 73, x + 41 * sign, y + 100)
        c.moveTo(x + 12 * sign, y + 47)
        c.lineTo(x + 31 * sign, y + 57)
        c.lineTo(x + 35 * sign, y + 73)
        c.lineWidth = 5
        c.strokeStyle = c === a ? '#7937321f' : '#dadada22'
        c.stroke()
        c.lineWidth = 1.4
        c.strokeStyle = c === a ? '#51343725' : '#dfdfdf80'
        c.stroke()
      }
    }
    grain = texture(b, false)
    veins = texture(a)
    grain.wrapS = grain.wrapT = veins.wrapS = veins.wrapT = T.RepeatWrapping
  }
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.61,
    map: veins,
    bumpMap: grain,
    bumpScale: 0.0014,
  })
  m.customProgramCacheKey = () => (boss ? 'colossus' : 'giant')
  m.onBeforeCompile = (s) => {
    if (boss) muscleShader(s)
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
 float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
 outgoingLight+=vec3(.69,.17,.013)*max(0.,diffuseColor.r-.68);
 outgoingLight+=diffuseColor.rgb*vec3(.37,.119,.069)*edge;
 outgoingLight*=1.-.29*smoothstep(.61,.99,edge);
 #include <opaque_fragment>`,
    )
  }
  return m
}
function joint(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}
function solid(parent, sculpt, mat) {
  const g = sculpt.build(),
    { position: p, uv } = g.attributes
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 2.5 + p.getZ(i) * 1.3, p.getY(i) * 1.8)
  const m = mesh(parent, g, mat)
  m.receiveShadow = true
  return m
}
const box = new T.BoxGeometry(),
  sphere = new T.SphereGeometry(1, 20, 12)
export class GiantRig {
  constructor(scene, id, boss = false) {
    const root = (this.root = joint(scene)),
      near = (this.near = joint(root)),
      r = seeded(id * 74041 + 137)
    this.shade = mesh(root, new T.PlaneGeometry(1.06, 0.62), shadowMat(), -0.085, 0.021, 0.06)
    this.shade.rotation.x = -PI / 2
    const skin = boss ? 0xad7555 : skins[id % 6],
      hair = boss ? 0x35303a : manes[(id * 5 + 3) % 6]
    const shade = (k) => new T.Color(skin).multiplyScalar(k),
      mat = (this.mat = dermis(boss))
    const torso = (this.torso = joint(near, 0, 0.895)),
      head = (this.head = joint(torso, 0, 0.728, -0.047))
    const girth = r(0.92, 1.12),
      gut = r(0.113, 0.174),
      bulk = boss ? 1.38 : girth
    head.scale.setScalar(r(0.93, 1.17))
    if (boss) {
      head.scale.set(0.698, 0.912, 0.867)
      head.position.set(0, 0.756, -0.051)
      torso.scale.z = 1.18
    }
    torso.scale.x = bulk
    this.stoop = boss ? 0.083 : r(0.04, 0.23)
    this.phase = r(0, 1)
    const build = boss ? 1.34 : [1.03, 0.65, 1.13, 0.91, 0.54, 1.22][id % 6]
    const muscle = boss ? 1.17 : 0.87 + 0.13 * build
    let b = new Sculpt()
    const chest = trunk(gut, build, boss)
    b.joint = boss ? 1 : 0
    b.add(boss ? basalt(chest, skin) : chest, boss ? 0xffffff : skin)
    b.joint = 0
    if (!boss) {
      b.add(
        loft(
          [
            [-0.225, 0.248, 0.195, 0, 0.068],
            [-0.13, 0.236, 0.177, 0, 0.038],
            [0.024, 0.21, 0.16, 0, 0.02],
            [0.124, 0.197, gut + 0.022, 0, 0.013],
          ],
          34,
          11,
          (v, a, j) => {
            if (!j) v.y += sin(a * 7) * 0.028 + sin(a * 17) * 0.019
            return 1
          },
        ),
        [0x46444c, 0x51463c, 0x3c4e51][id % 3],
      )
      for (let i = 0; i < 3; i++)
        b.add(
          loft(
            [
              [0.051 + i * 0.028, 0.208, gut + 0.038],
              [0.081 + i * 0.028, 0.206, gut + 0.037],
            ],
            36,
          ),
          i === 1 ? 0x51352a : 0x73503b,
        )
      b.add(box, 0xb18450, 0, 0.089, -gut - 0.035, 0.073, 0.074, 0.029)
    }
    solid(torso, b, mat)
    b = new Sculpt()
    this.expression = face(head, skin, hair, id, boss)
    for (const side of [-1, 1]) {
      b.oval(shade(0.91), side * 0.116, -0.009, 0.004, 0.025, 0.039, 0.019, 0, 0, -side * 0.19)
      b.oval(shade(0.49), side * 0.126, -0.006, -0.009, 0.013, 0.026, 0.008)
      b.line(shade(1.03), 0.004, [
        [side * 0.113, 0.014, -0.011],
        [side * 0.132, 0.016, -0.013],
        [side * 0.131, -0.002, -0.016],
        [side * 0.122, -0.012, -0.016],
      ])
    }
    if (!boss && id % 5 !== 3) {
      b.oval(hair, 0, 0.078, 0.028, 0.127, 0.096, 0.126)
      const hairLen = [0.086, 0.056, 0.196, 0.14, 0.17, 0.037][id % 6]
      const lockCount = 98
      for (let i = 0; i < lockCount; i++) {
        const a = (i * PI * 2) / lockCount,
          f = cos(a),
          x = sin(a),
          l = r(0.059, 0.134) + (1 - f) * hairLen * 0.57
        const shift = 0.015 * sin(id + i * 3.7)
        const flow = 0.019 * sin(id * 2 + 0.017 * i)
        const fringe = sin(3 * a + id)
        const curl = 0.019 * cos(5 * a + id)
        const tip = [0.127 * x + shift + flow * 0.41, 0.16 - l + curl, -0.142 * f + 0.018]
        if (f > 0.54) {
          tip[0] += 0.026 * sin(id + 3) + 0.017 * fringe
          tip[1] = Math.max(
            0.021,
            0.069 + shift + 0.027 * fringe + (id % 3 === 1 ? 0.018 : 0) + 0.014 * cos(5 * a),
          )
          tip[2] = -0.142 + 4.5 * tip[0] ** 2 + 0.003 * sin(9 * a)
        }
        b.add(
          hairLock(
            [
              [0.034 * x + flow, 0.166, 0.02 - 0.029 * f],
              [0.109 * x + flow * 0.61, 0.146 + shift * 0.69, 0.012 - 0.113 * f],
              [0.134 * x, 0.098 + shift, 0.011 - 0.14 * f],
              tip,
            ],
            r(0.006, 0.021),
            9,
          ),
          new T.Color(hair).multiplyScalar(r(0.72, 1.36)),
        )
      }
    }
    solid(head, b, mat)
    this.limbs = []
    for (const side of [-1, 1]) {
      const arm = joint(torso, side * 0.222, 0.485, 0),
        fore = joint(arm, 0, -0.327, 0),
        leg = joint(near, side * 0.118, 0.9),
        calf = joint(leg, 0, -0.424, 0),
        foot = joint(calf, 0, -0.42, 0)
      const length = 0.953 + (0.108 * (id % 3)) / 2
      arm.scale.y = boss ? 1.13 : length
      if (boss) {
        arm.position.set(side * 0.218, 0.48, 0)
        arm.scale.x = 0.94

        foot.scale.set(1.28, 1, 1.14)
      }
      const wrist = joint(fore, 0, -0.29, 0),
        fingers = joint(wrist, 0, -0.101, -0.01)
      const palm = new Sculpt(),
        tips = new Sculpt()
      palm.add(hand(side), skin)
      palm.oval(skin, -0.042 * side, -0.068, -0.023, 0.021, 0.053, 0.019, 0.37, 0, -0.54 * side)
      palm.oval(shade(0.96), -0.066 * side, -0.108, -0.048, 0.015, 0.031, 0.015, 0.67, 0, -0.15 * side)
      for (let j = 0; j < 4; j++) {
        const x = (j - 1.48) * 0.023,
          L = [0.098, 0.112, 0.1, 0.082][j]
        tips.add(finger(L, x, j + 1, side), skin)
        if (boss) {
          palm.oval(shade(1.1), x * side, -0.097, 0.009, 0.014, 0.016, 0.016)
          palm.line(shade(0.42), 0.0017, [
            [x * side * 0.53, -0.03, 0.027],
            [x * side * 0.91 - 0.003, -0.067, 0.022],
            [x * side - 0.005, -0.093, 0.016],
          ])
          tips.oval(shade(1.04), x * side * 1.09, -L * 0.46, -0.01, 0.011, 0.014, 0.014, 0.28)
        }
        tips.oval(shade(1.18), side * x * 1.17, -L * 0.935, -0.033, 0.008, 0.011, 0.003, 0.74)
        palm.line(shade(1.04), 0.0019, [
          [x * side * 0.54, -0.028, 0.028],
          [x * side * 0.93, -0.065, 0.021],
          [x * side, -0.096, 0.012],
        ])
      }
      if (boss)
        for (const surface of [palm, tips]) {
          for (let i = 0; i < surface.colors.length; i += 3) {
            surface.colors[i] *= 0.87
            surface.colors[i + 1] *= 0.36
            surface.colors[i + 2] *= 0.46
          }
        }
      solid(wrist, palm, mat)
      solid(fingers, tips, mat)
      for (const [part, L, kind] of [
        [arm, 0.327, 'arm'],
        [fore, 0.296, 'fore'],
        [leg, 0.424, 'leg'],
        [calf, 0.42, 'calf'],
      ]) {
        const q = new Sculpt()
        const shape = longBone(kind, L, side, muscle)
        q.joint = boss ? 2 : 0
        q.add(boss ? basalt(shape, skin, true) : shape, boss ? 0xffffff : skin)
        q.joint = 0
        if (!boss && part === leg) {
          const trousers = [0x46444c, 0x51463c, 0x3c4e51][id % 3]
          q.add(
            loft(
              [
                [-0.272, 0.113, 0.122, 0, 0.031],
                [-0.25, 0.121, 0.137, 0, 0.033],
                [-0.19, 0.122, 0.135, 0, 0.02],
                [-0.11, 0.13, 0.143, 0, 0.033],
                [0.018, 0.119, 0.127, 0, 0.015],
                [0.045, 0.088, 0.11],
              ],
              32,
              9,
              (v, a, j) => {
                if (!j) v.y += 0.019 * sin(a * 6)
                return 1
              },
            ),
            trousers,
          )
          q.add(
            loft(
              [
                [-0.238, 0.126, 0.139],
                [-0.221, 0.126, 0.14],
              ],
              26,
            ),
            0x786253,
          )
        }
        solid(part, q, mat)
      }
      const boot = new Sculpt()
      boot.joint = boss ? 2 : 0
      boot.add(
        loft(
          [
            [-0.061, 0.059, 0.104, -0.058],
            [-0.05, 0.067, 0.12, -0.06],
            [-0.024, 0.071, 0.119, -0.057],
            [0.004, 0.065, 0.092, -0.036],
            [0.036, 0.051, 0.06, -0.011],
            [0.074, 0.037, 0.044],
          ],
          boss ? 52 : 26,
          0,
          (v, a) => {
            if (!boss) return 1
            const heel = T.MathUtils.smoothstep(v.z, -0.11, 0.03)
            v.x *= 1 - 0.23 * heel
            const arch = Math.exp(-(((v.z + 0.054) / 0.047) ** 2))
            v.y += 0.013 * arch * Math.max(0, -side * sin(a)) ** 2
            return 0.84 + 0.15 * cos(a * 8) + 0.11 * sin(a * 14)
          },
        ),
        skin,
      )
      if (boss) {
        boot.joint = 0
        for (const edge of [-1, 1]) boot.oval(0xb3573a, edge * 0.038, 0.011, 0.002, 0.017, 0.026, 0.026)
        for (let j = 0; j < 5; j++) {
          const s = side * (j - 2),
            x = s * 0.027,
            length = 0.043 - 0.0026 * j
          boot.oval(0xb96039, x, -0.034, -0.164 + j * 0.006, 0.018 - 0.0012 * j, 0.028, length)
          boot.oval(
            0xeaba7c,
            x,
            -0.016,
            -0.163 + j * 0.006 - length * 0.66,
            0.011 - 0.0008 * j,
            0.004,
            0.014,
            0.36,
          )
          boot.line(0xe99457, 0.0028, [
            [s * 0.009, 0.055, -0.058],
            [s * 0.016, 0.026, -0.087],
            [s * 0.021, 0.003, -0.119],
            [x, -0.011, -0.159 + j * 0.006],
          ])
        }
      } else
        for (let j = 0; j < 5; j++)
          boot.oval(shade(1.06), side * (j - 2) * 0.028, -0.028, -0.157 + j * 0.006, 0.021, 0.025, 0.046)
      if (boss)
        for (let i = 0; i < boot.colors.length; i += 3) {
          boot.colors[i] *= 0.74
          boot.colors[i + 1] *= 0.49
          boot.colors[i + 2] *= 0.46
        }
      solid(foot, boot, mat)
      let contact
      if (boss) {
        contact = mesh(root, new T.PlaneGeometry(0.3, 0.49).rotateX(-PI / 2), shadowMat().clone())
      }
      this.limbs.push({ contact, side, arm, fore, leg, calf, foot, wrist, fingers })
    }
    this.mark = mesh(head, sphere, reticle, 0, -0.109, 0.144)
    this.mark.scale.set(0.101, 0.024, 0.026)
    this.net = mesh(near, new T.SphereGeometry(1, 12, 12), cage, 0, 0.97)
    this.net.scale.set(0.54, 0.93, 0.473)
    const low = new Sculpt(true)
    low.oval(skin, 0, 1.263, 0, 0.26, 0.4, 0.16)
    low.oval(skin, 0, 1.647, -0.067, 0.14, 0.16, 0.14)
    low.oval(hair, 0, 1.73, -0.042, 0.15, 0.105, 0.15)
    low.oval(0x463c40, 0, 0.884, 0, 0.237, 0.199, 0.18)
    for (const s of [-1, 1]) {
      low.oval(skin, s * 0.117, 0.46, 0, 0.089, 0.479, 0.1)
      low.oval(skin, s * 0.292, 1.08, 0, 0.082, 0.38, 0.091)
    }
    this.low = solid(root, low, farMat)
    this.distanceShell = streetRig(near, mat)
  }
  pose(t, dt, camera) {
    const { root, near, low, torso, head, limbs } = this
    const dist = root.position.distanceToSquared(camera.position)
    const far = dist > 10000 && !t.dying && !t.boss && !t.marching
    near.visible = !far
    low.visible = far
    this.net.visible = t.stun > 0
    this.mat.emissive.setRGB(t.flash * 3, t.flash * 1.3, t.flash * 0.3)
    this.shade.visible = !t.boss && !t.dying && t.leap < 0.08
    this.shade.position.y = 0.054 / t.h
    const fade = t.dying ? clamp(t.dying / 0.95, 0, 1) : 1
    this.mat.transparent = !!t.dying
    this.mat.opacity = fade

    const action = articulate(this, t, dt, far)
    if (!far) {
      const street = !t.dying && dist > (3.12 * t.h) ** 2
      this.distanceShell(street)
      this.expression(t, dt, action, fade, street)
    }
    this.mark.scale.x = 0.097 + 0.012 * sin(t.age * 6)
    this.mark.visible = !t.dying && (!t.boss || t.legs.every((x) => x > 0))
    this.mark.getWorldPosition(t.nape)
    head.localToWorld(t.eyes.set(0, 0.016, -0.141))
    for (let i = 0; i < 2; i++) limbs[i].foot.getWorldPosition(t.ankles[i])
    limbs[0].fore.localToWorld(t.hand.set(0, -0.34, 0))
  }
}
