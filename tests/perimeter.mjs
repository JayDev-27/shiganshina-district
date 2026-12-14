import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto(process.env.GAME_URL || 'http://localhost:5173')
  await page.waitForFunction(() => window.world)
  const result = await page.evaluate(() => {
    const { physics: ph, houses } = world.w
    const escaped = [],
      rays = []
    const chars = []
    for (const h of houses) chars.push([h.W, h.D, h.H, h.rise, h.yaw].join(','))
    function test(x, z, dx, dz) {
      const start = world.w.avatar.root.position.clone().set(x, 0, z)
      const end = start.clone().set(x + dx, 0, z + dz)
      const p = start.clone()
      ph.move(p, dx, 0, dz)
      const d = Math.hypot(p.x, Math.max(p.z + 20, 0))
      if (d > 174 || p.z < -130) escaped.push([x, z, p.x, p.z])
      start.y = end.y = 2.7
      if (ph.ray(start, end) >= start.distanceTo(end) - 0.0001) rays.push([x, z])
    }
    for (let i = 0; i < 720; i++) {
      const a = (i * Math.PI) / 720
      test(Math.cos(a) * 164, Math.sin(a) * 164 - 20, Math.cos(a) * 29, Math.sin(a) * 29)
    }
    for (const sign of [-1, 1]) for (let i = -120; i <= -20; i++) test(sign * 164, i, sign * 27, 0)
    for (let x = -163; x <= 163; x++) test(x, -119, 0, -30)
    return { houses: houses.length, distinct: new Set(chars).size, escaped, rays }
  })
  console.log(JSON.stringify(result).slice(0, 600))
  assert.equal(result.distinct, result.houses)
  assert.equal(result.escaped.length, 0)
  assert.equal(result.rays.length, 0)
  assert.equal(errors.length, 0)
} finally {
  await browser.close()
}
