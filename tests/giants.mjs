import { chromium } from 'playwright'
import { writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
await mkdir('artifacts', { recursive: true })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
const errors = []
try {
  const p = await b.newPage({ viewport: { width: 576, height: 576 } })
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.stack)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.log(m.text().slice(0, 1200))
    }
  })
  await p.addInitScript(() => {
    const native = requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (fn) => {
      if (window.world && fn.name === 'frame') {
        window.renderOnce = fn
        return 0
      }
      return native(fn)
    }
  })
  await p.goto(process.env.GAME_URL || 'http://localhost:5173')
  await p.waitForFunction(() => window.renderOnce, null, { timeout: 90000 })
  await p.evaluate(async () => {
    window.hillAt = (await import('/src/world/layout.js')).fieldHeight
    document.querySelector('#hunt').click()
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }))
    const { w } = world,
      g = w.hunt
    g.pack.spawn(10)
    w.fx.quality(4, w.sun)
    w.groundPatches.visible = true
    w.avatar.root.visible = false
    for (const b of g.team) b.root.visible = false
    for (const t of g.live) t.root.visible = false
  })
  for (const [name, mode] of [
    ['giants', 0],
    ['anatomy', 1],
  ]) {
    const data = await p.evaluate((mode) => {
      const { w } = world,
        { hunt: g, camera, fx } = w,
        V = (...p) => new camera.position.constructor(...p)
      const proof = document.createElement('canvas')
      proof.width = 1728
      proof.height = 1152
      const c = proof.getContext('2d')
      for (const [j, i] of [1, 2, 3, 4, 5, 0].entries()) {
        const t = g.live[i],
          h = t.h,
          rig = t.rig
        t.root.visible = true
        t.root.rotation.y = 0
        t.pos.set(0, 0, i ? 181 : 245)
        t.pos.y = hillAt(0, t.pos.z)
        t.vel.set(0, 0, -2.4)
        t.look = 0
        t.turn = 0
        t.age = 1.23 + j * 0.45
        t.speed = mode ? 2.4 : 0
        t.wind = mode && j % 3 === 2 ? 0.41 : 0
        t.attack = mode ? 'swipe' : ''
        camera.position.copy(t.pos)
        for (let k = 0; k < 9; k++) rig.pose(t, 1 / 60, camera)
        const at = mode ? t.pos.clone().add(V(0, h * 0.49, 0)) : rig.head.localToWorld(V(0, -0.003, -0.042))
        const dist = mode ? h * 1.43 : h * 0.455,
          a = mode ? -0.18 + j * 0.086 : [-0.28, 0.02, 0.5, -0.52, 0.24, -0.1][j]
        camera.position
          .copy(at)
          .add(V(dist * Math.sin(a), mode ? -0.035 * h : -h * 0.024, -dist * Math.cos(a)))
        camera.lookAt(at)
        camera.fov = mode ? 48 : 32
        camera.updateProjectionMatrix()
        const p = camera.position
        w.streamLand(p)
        w.sky.position.copy(p)
        w.batch.update(p.x, p.y, p.z, 4, true, camera)
        fx.draw(w.scene, camera, false)
        c.drawImage(fx.renderer.domElement, (j % 3) * 576, Math.floor(j / 3) * 576, 576, 576)
        t.root.visible = false
      }
      return proof.toDataURL('image/jpeg', 0.965).split(',')[1]
    }, mode)
    await writeFile('artifacts/' + name + '.jpg', Buffer.from(data, 'base64'))
    console.log(name)
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
