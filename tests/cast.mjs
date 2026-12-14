// Frame each resident design at its actual location. All cells are direct
// live renderer output with the game clock paused during the contact sheet.
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 440, height: 460 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.addInitScript(() => {
    const native = requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (fn) => {
      if (window.world && fn.name === 'frame') {
        window.repeatFrame = fn
        return 0
      }
      return native(fn)
    }
  })
  await page.goto(process.env.GAME_URL || 'http://localhost:5173')
  await page.waitForFunction(() => window.repeatFrame, null, { timeout: 35000 })
  const result = await page.evaluate(() => {
    const { w, titleSet, play } = world
    const { camera, fx } = w
    titleSet.visible = false
    w.avatar.root.visible = false
    play.ui.config.quality = 4
    fx.quality(4, w.sun)
    const stamp = performance.now()
    window.repeatFrame(stamp)
    w.water.clock.value = 10.89
    window.repeatFrame(stamp)
    const portraits = document.createElement('canvas')
    portraits.width = 4 * 440
    portraits.height = 3 * 460
    const c = portraits.getContext('2d')
    const rigs = w.scene.children.filter((m) => m.geometry?.attributes.gait).slice(0, 12)
    const visible = []
    for (let i = 0; i < 12; i++) {
      const actor = w.walkers.find((a) => a.id === i && Math.abs(a.currentX) > 2.4)
      const x = actor?.currentX ?? (i === 10 ? -4.47 : 4.47)
      const z = actor?.currentZ ?? -114
      const heading = actor?.heading ?? Math.PI
      const y = (actor?.h ?? 1) * 1.59 + 0.016
      const a = heading + (i % 2 ? 0.18 : -0.18)
      camera.position.set(x - 1.02 * Math.sin(a), y + 0.062, z - 1.02 * Math.cos(a))
      camera.lookAt(x, y, z)
      camera.fov = i >= 10 ? 33 : 30
      camera.updateProjectionMatrix()
      fx.focusDistance.value = 1.01
      window.repeatFrame(stamp)
      const rig = rigs[i]
      if (rig?.count) {
        const h = actor?.h ?? rig.instanceMatrix.array[5]
        const hip = rig.geometry.attributes.manner.getX(0)
        const dy = 0.048 + h * (1.58 - hip) - y
        camera.position.y += dy
        camera.lookAt(x, y + dy, z)
        camera.fov = 31
        camera.updateProjectionMatrix()
        window.repeatFrame(stamp)
      }
      visible.push(rigs[i]?.count > 0)
      c.drawImage(fx.renderer.domElement, (i % 4) * 440, Math.floor(i / 4) * 460, 440, 460)
    }
    return { visible, png: portraits.toDataURL('image/png').split(',')[1] }
  })
  await mkdir('artifacts', { recursive: true })
  await writeFile('artifacts/cast.png', Buffer.from(result.png, 'base64'))
  console.log('Resident designs captured', result.visible.filter(Boolean).length)
  assert.ok(result.visible.every(Boolean))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
