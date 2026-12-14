import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
await mkdir('artifacts', { recursive: true })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
const errors = []
try {
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => {
    console.error(e.stack)
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.log(m.text().slice(0, 260))
      errors.push(m.text())
    }
  })
  await page.addInitScript(() => {
    const native = requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (fn) => {
      if (window.world && fn.name === 'frame') {
        window.once = fn
        return 0
      }
      return native(fn)
    }
  })
  await page.goto(process.env.GAME_URL || 'http://localhost:5294')
  await page.waitForFunction(() => window.once, null, { timeout: 90000 })
  const result = await page.evaluate(async () => {
    const { w, play } = world,
      ph = w.physics
    const { vec } = await import('/src/core/math.js')
    const stats = { houses: w.houses.length, samples: 0, sunk: 0, floating: 0, worst: 0, misses: 0 }
    for (const h of w.houses) {
      const { W, D, yaw, H, rise } = h
      for (const fraction of [-1, -0.84, -0.55, -0.21, 0, 0.21, 0.55, 0.84, 1]) {
        const x = (fraction * W) / 2,
          z = D * 0.411
        const p = vec(
          h.x + x * Math.cos(yaw) + z * Math.sin(yaw),
          H + rise + 2,
          h.z + z * Math.cos(yaw) - x * Math.sin(yaw),
        )
        const surface =
          H + rise * (1 - Math.abs(fraction)) + (x === 0 ? 0.365 : 0.0925 * Math.hypot(1, (2 * rise) / W))
        const ray = ph.ray(p, p.clone().setY(0), 0)
        const ground = ph.ground(p.x, p.z, p.y)
        stats.samples++
        if (ground < surface - 0.01) stats.sunk++
        if (ground > surface + 0.05) stats.floating++
        stats.worst = Math.max(stats.worst, surface - ground)
        if (Math.abs(p.y - ray - surface) > 0.01) stats.misses++
      }
    }
    stats.landings = 0
    stats.crossings = 0
    stats.blocked = []
    for (const h of w.houses) {
      const { W, D, H, rise, yaw } = h
      const c = Math.cos(yaw),
        s = Math.sin(yaw),
        slope = (2 * rise) / W
      const tile = (u) => H + rise - slope * Math.abs(u) + 0.0925 * Math.hypot(1, slope)
      const spot = (x, y, z) => vec(h.x + x * c + z * s, y, h.z + z * c - x * s)
      for (const side of [-1, 1]) {
        const z = side * D * 0.47
        const p = spot(-W * 0.46, H + rise + 3, z)
        ph.move(p, 0, -20, 0)
        if (Math.abs(p.y - tile(-W * 0.46)) > 0.01) stats.blocked.push(['land', h.x, h.z, side])
        else stats.landings++
        for (let i = 0; i < 20; i++) {
          const dist = (W * 0.92) / 20
          ph.move(p, dist * c, -0.018, -dist * s)
          const dx = p.x - h.x,
            dz = p.z - h.z
          const u = dx * c - dz * s
          if (p.y < tile(u) - 0.01 || Math.abs(u - (-W * 0.46 + dist * (i + 1))) > 0.01) {
            stats.blocked.push(['walk', h.x, h.z, side, i, p.y, tile(u)])
            break
          }
          if (i === 19) stats.crossings++
        }
      }
    }
    const { camera, avatar } = w
    document.querySelector('#start').click()
    play.update(0.016)
    const h = w.houses.find((h) => h.type === 'Garrison')
    const { yaw, W, D, rise, H } = h,
      c = Math.cos(yaw),
      s = Math.sin(yaw)
    const local = (x, y, z) => vec(h.x + x * c + z * s, y, h.z + z * c - x * s)
    const hero = avatar.root
    const pos = hero.position
    const images = {}
    function capture(name, eye, aim) {
      const update = play.update
      play.update = () => false
      camera.position.copy(eye)
      camera.lookAt(aim)
      camera.fov = 48
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      w.batch.update(eye.x, eye.y, eye.z, 3, true, camera)
      window.once(performance.now())
      play.update = update
      images[name] = w.fx.renderer.domElement.toDataURL('image/jpeg', 0.92).split(',')[1]
    }
    const fall = (x, z) => {
      pos.copy(local(x, H + rise + 3, z))
      play.vel.set(0, -36, 0)
      play.s.grounded = false
      for (let j = 0; j < 70; j++) play.update(1 / 60)
      if (!play.s.grounded) throw Error('failed landing')
    }
    fall(W * 0.2, D * 0.37)
    hero.rotation.y = yaw
    for (let j = 0; j < 20; j++) avatar.update(1 / 60, 0, false, ph)
    capture('slope', local(W * 0.2 + 3.9, pos.y + 2.8, D * 0.37 - 3.6), pos.clone().add(vec(0, 0.81, 0)))
    fall(0, D * 0.36)
    capture('ridge', local(3.1, pos.y + 1.6, D * 0.36 - 3.2), pos.clone().add(vec(0, 0.91, 0)))
    const gear = w.hunt.hero.gear
    const target = local(-W * 0.26, H + rise * 0.48 + 0.0925 * Math.hypot(1, (rise * 2) / W), D * 0.4)
    camera.position.copy(target).y += 12
    camera.lookAt(target)
    camera.updateMatrixWorld()
    gear.fire(0)
    stats.hookError = gear.hooks[0].on ? gear.hooks[0].at.distanceTo(target) : 100
    gear.release()
    return { stats, images }
  })
  for (const [name, data] of Object.entries(result.images))
    await writeFile('artifacts/roof-' + name + '.jpg', Buffer.from(data, 'base64'))
  const stats = result.stats
  console.log({ ...stats, blocked: stats.blocked.slice(0, 6) })
  await writeFile('artifacts/roofs.json', JSON.stringify(stats, null, 2))
  assert.deepEqual(errors, [])
  assert.equal(stats.sunk + stats.floating + stats.misses, 0)
  assert.ok(stats.hookError < 0.02)
  assert.deepEqual(stats.blocked, [])
} finally {
  await b.close()
}
