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
  const { images, ...result } = await page.evaluate(async () => {
    const { w, play } = world,
      ph = w.physics
    const { vec } = await import('/src/core/math.js')
    const { immersion } = await import('/src/world/hydraulics.js')
    const { camera, fx } = w
    const images = {},
      a = w.avatar.root.position
    document.querySelector('#start').click()
    play.update(0.016)
    const tick = (n) => {
      for (let i = 0; i < n; i++) {
        w.water.clock.value += 1 / 60
        play.update(1 / 60)
      }
    }
    function shot(name, from, to, fov = 56) {
      const update = play.update
      play.update = () => false
      camera.position.copy(from)
      camera.lookAt(to)
      camera.fov = fov
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      w.batch.update(from.x, from.y, from.z, 3, true, camera)
      window.once(performance.now())
      play.update = update
      images[name] = fx.renderer.domElement.toDataURL('image/jpeg', 0.94).split(',')[1]
    }
    const key = (code, down = true) =>
      window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
    a.set(-25.6, 0, 13.8)
    play.vel.setScalar(0)
    tick(6)
    shot('canal-bank', vec(-34, 4, 4), vec(-31, -0.14, 12))
    key('KeyA')
    let wet = 0
    for (let j = 0; j < 260; j++) {
      tick(1)
      if (immersion(a, w.water.clock.value) > 0.3) {
        wet = j
        break
      }
    }
    tick(6)
    shot('canal-entry', vec(-31, 1.8, 16), a.clone().add(vec(0, 0.84, 0)))
    tick(70)
    key('KeyA', false)
    const wading = a.toArray(),
      depth = immersion(a, w.water.clock.value)
    shot('canal-wade', vec(-32.4, 1.56, 17.6), a.clone().add(vec(0, 0.84, 0)))
    const ripples = w.water.wakes.value.filter((v) => v.w > 0).length
    key('KeyD')
    tick(150)
    key('Space')
    tick(4)
    key('Space', false)
    tick(67)
    key('KeyD', false)
    const exit = a.toArray()
    shot('canal-boats', vec(-33.9, 2.6, -7), vec(-31.65, 0.24, -15))
    shot('canal-long', vec(-31, 1.47, 21), vec(-32, 0.11, 8))
    const live = w.water.live.value
    const bridges = [-90, -30, 0, 30, 70].map((z) => ph.ground(-32, z, 0))
    return { images, live, wet, wading, depth, ripples, exit, bridges }
  })
  console.log(result)
  for (const [name, data] of Object.entries(images))
    await writeFile('artifacts/' + name + '.jpg', Buffer.from(data, 'base64'))
  assert.deepEqual(errors, [])
  assert.equal(result.live, 1)
  assert.ok(result.wet && result.depth > 0.9 && result.depth < 1.1 && result.ripples > 1)
  assert.ok(result.exit[0] > -27 && result.exit[1] >= 0)
  assert.ok(result.bridges.every((y) => y === 0.07))
  await writeFile('artifacts/canal.json', JSON.stringify(result, null, 2))
} finally {
  await b.close()
}
