import { canvas, texture, seeded, cos, sin, TAU } from '../core/math.js'

// Local soil damage is painted in world space so terrain LOD changes don't
// lift a decal off the hillside. The planting pass reads the same footprints.
export class Tracks {
  ctx = canvas(1024)
  map = texture(this.ctx, false)
  pressed = new Uint8Array(512 * 512)
  version = 0
  count = 0
  constructor() {
    this.map.flipY = false
    this.map.anisotropy = 1
  }
  clear() {
    if (!this.count) return
    this.ctx.clearRect(0, 0, 1024, 1024)
    this.pressed.fill(0)
    this.count = 0
    this.version++
    this.map.needsUpdate = true
  }
  contains(x, z) {
    if (!this.count || x < -64 || x >= 64 || z < 126 || z >= 254) return false
    return this.pressed[Math.floor((z - 126) * 4) * 512 + Math.floor((x + 64) * 4)]
  }
  stamp(x, z, yaw, width, length) {
    if (Math.abs(x) > 58 || Math.abs(z - 190) > 58) return
    const c = this.ctx,
      r = seeded(421 + this.count++),
      a = cos(yaw),
      b = sin(yaw)
    const px = (x + 64) * 4,
      pz = (z - 126) * 4
    const radius = 4 * (length + 1)
    for (let j = Math.floor(pz - radius); j <= pz + radius; j++)
      for (let i = Math.floor(px - radius); i <= px + radius; i++) {
        const dx = (i + 0.5 - px) / 4,
          dz = (j + 0.5 - pz) / 4
        const u = (dx * a - dz * b) / (width + 0.43),
          v = (dx * b + dz * a) / (length + 0.46)
        if (u * u + v * v < 1 + Math.max(0, -v) * 0.32) this.pressed[j * 512 + i] = 1
      }
    c.save()
    c.translate(px * 2, pz * 2)
    c.rotate(-yaw)
    c.scale(8, 8)
    // Rucked earth with a pale outer ridge and radial tension cracks.
    for (const [scale, color] of [
      [1.23, '#c4c4c48a'],
      [1.09, '#c8c8c8'],
      [1, '#686868'],
    ]) {
      c.fillStyle = color
      c.beginPath()
      for (let i = 0; i < 66; i++) {
        const t = (TAU * i) / 66,
          k = scale * r(0.91, 1.08)
        c.lineTo(width * cos(t) * k * (1 + Math.max(0, -sin(t)) * 0.21), length * sin(t) * k)
      }
      c.closePath()
      c.fill()
    }
    c.strokeStyle = '#1c1610'
    for (let i = 0; i < 23; i++) {
      const t = (TAU * (i + r(0, 1))) / 23
      let u = width * cos(t) * 0.87,
        v = length * sin(t) * 0.87
      for (let j = 0; j < 6; j++) {
        c.lineWidth = 0.17 - 0.024 * j
        c.beginPath()
        c.moveTo(u, v)
        u += 0.36 * cos(t) + r(-0.22, 0.22)
        v += 0.36 * sin(t) + r(-0.22, 0.22)
        c.lineTo(u, v)
        c.stroke()
      }
    }
    // Loose gravel and fine cracks break up the boundary of the tread.
    for (let i = 0; i < 460; i++) {
      const angle = r(0, TAU),
        k = r(0.24, 1.33)
      const u = width * cos(angle) * k,
        v = length * sin(angle) * k
      const size = r(0.04, 0.21)
      c.fillStyle = i % 3 ? '#25190fa0' : '#d9d9d985'
      c.fillRect(u, v, size, r(0.06, 0.23))
    }
    c.restore()
    this.version++
    this.map.needsUpdate = true
  }
}
