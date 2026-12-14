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
  await page.goto(process.env.GAME_URL || 'http://localhost:5173')
  await page.waitForFunction(() => window.once, null, { timeout: 90000 })
  const { images, ...result } = await page.evaluate(async () => {
    const { w, play } = world,
      g = w.hunt,
      { camera, fx } = w
    const { south, fieldHeight } = await import('/src/world/layout.js')
    document.querySelector('#hunt').click()
    play.update(0.05)
    for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code: 'Enter' }))
    play.update(0.032)
    const initial = g.live
    g.elapsed = 24.1
    g.reinforce(0.05)
    const overlap = [
      g.wave,
      g.live.length,
      initial.every((t) => t.live),
      g.live.filter((t) => t.marching && t.pos.z > 200).length,
      w.physics.dynamic.length,
    ]
    g.elapsed += 30
    g.reinforce(0.05)
    const capped = g.wave
    for (const t of initial.slice(0, 2)) g.strike(g.hero, t, 'nape', 100)
    g.reinforce(0.05)
    const fading = g.wave
    for (let i = 0; i < 45; i++) g.pack.step(0.05)
    g.reinforce(0.05)
    const pooled = [g.wave, g.live.length, g.pack.waiting.length, w.physics.dynamic.length]
    const images = {}
    const capture = (key, x, y, z, cx, cy, cz, fov) => {
      const p = camera.position.set(x, y, z)
      camera.lookAt(cx, cy, cz)
      camera.fov = fov
      camera.updateProjectionMatrix()
      w.sky.position.copy(p)
      w.groundPatches.visible = true
      w.streamLand(p)
      w.batch.update(p.x, p.y, p.z, 3, true, camera)
      for (const t of g.live) t.rig.pose(t, 0, camera)
      fx.draw(w.scene, camera, false)
      images[key] = fx.renderer.domElement.toDataURL('image/jpeg', 0.94).split(',')[1]
    }
    const routes = []
    for (const a of [g.hero, ...g.team]) a.pos.set(0, 0, 64)
    for (const wave of [2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      g.pack.spawn(wave)
      const walkers = g.live.filter((t) => !t.boss)
      const start = walkers.map((t) => t.pos.z - south)
      let crossings = [],
        error = 0
      for (let i = 1; i <= 1200; i++) {
        const now = i * 0.05
        if (wave === 9 && i <= 300) {
          g.pack.step(0.05)
          g.effects.update(0.05)
        } else
          for (const t of g.live)
            if (t.marching) {
              t.age += 0.05
              g.pack.brain(t, 0.05)
            }
        for (const t of walkers) {
          if (t.marching) error = Math.max(error, Math.abs(t.pos.y - fieldHeight(t.pos.x, t.pos.z)))
          if (t.pos.z < south && !crossings.some((c) => c.id === t.id))
            crossings.push({ id: t.id, x: +t.pos.x.toFixed(2), at: +now.toFixed(2) })
        }
        if (wave === 9 && i === 45) capture('march', -8, 10, 163, 19, 0, 220, 34)
        if (wave === 9 && i === 160) capture('road', -14, 8, 164, 7, 6, 185, 58)
        if (wave === 9 && i === 235) capture('invasion', -2, 4, 121, 0, 6, 158, 43)
        if (!g.live.some((t) => t.marching)) break
      }
      routes.push({
        wave,
        start,
        crossings,
        error,
        stuck: g.live.filter((t) => t.marching).map((t) => [t.id, t.pos.toArray()]),
      })
    }
    // Simulate a crowded run, freeing three slots at a time. Fast-forward
    // the dispatch clock while keeping normal dissolve and admission steps.
    g.toggle()
    g.toggle(false, true)
    g.intro.finish(true)
    const perWave = Array(10).fill(0)
    let maxVolumes = 0,
      maxWaiting = 0
    for (let batch = 0; batch < 35 && !g.win; batch++) {
      g.elapsed += 25
      g.reinforce(0.05)
      const oldest = g.live.sort((a, b) => a.wave - b.wave)
      for (const t of oldest.slice(0, 3)) {
        if (t.boss) {
          g.hero.pos.set(0, 0, 174)
          g.strike(g.hero, t, 'left', 2)
          g.strike(g.hero, t, 'right', 2)
        }
        g.strike(g.hero, t, 'nape', 100)
        if (!t.live) perWave[t.wave - 1]++
      }
      for (let i = 0; i < 45; i++) {
        g.pack.step(0.05)
        g.reinforce(0.05)
        maxVolumes = Math.max(maxVolumes, w.physics.dynamic.length)
        maxWaiting = Math.max(maxWaiting, g.pack.waiting.length)
      }
    }
    if (g.win || !g.repair.ready || g.live.length) throw Error('Gate must still need repair')
    // The fast-forward loop only ticks enemies. Run the full controller
    // again so a fallen or staggered Scout can recover before returning.
    for (let i = 0; i < 100; i++) play.update(0.05)
    g.hero.pos.copy(g.repair.site)
    g.hero.vel.setScalar(0)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }))
    for (let i = 0; i < 910 && !g.win; i++) play.update(0.05)
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }))
    if (!g.win)
      throw Error(
        JSON.stringify({
          hero: g.hero.pos.toArray(),
          hp: g.hero.hp,
          work: g.hero.work,
          ready: g.repair.ready,
          progress: g.repair.progress,
          grounded: g.hero.grounded,
          blocked: g.repair.blocked,
        }),
      )
    const pressure = { perWave, maxVolumes, maxWaiting, win: g.win }
    return { overlap, capped, fading, pooled, routes, images, pressure }
  })
  for (const [key, image] of Object.entries(images))
    await writeFile('artifacts/' + key + '.jpg', Buffer.from(image, 'base64'))
  await writeFile('artifacts/march.json', JSON.stringify(result, null, 2))
  console.log({
    ...result,
    routes: result.routes.map((r) => [r.wave, r.crossings.length, JSON.stringify(r.stuck)]),
  })
  assert.deepEqual(errors, [])
  assert.deepEqual(result.overlap, [2, 12, true, 3, 120])
  assert.equal(result.capped, 2)
  assert.equal(result.fading, 2)
  assert.deepEqual(result.pooled, [3, 12, 4, 120])
  assert.deepEqual(result.pressure.perWave, [9, 4, 5, 6, 7, 8, 9, 10, 11, 11])
  assert.equal(result.pressure.maxVolumes, 120)
  assert.ok(result.pressure.win && result.pressure.maxWaiting > 0)
  for (const r of result.routes) {
    assert.ok(r.start.every((x) => x >= 54))
    assert.ok(r.crossings.every((c) => Math.abs(c.x) < 8 && c.at > 6))
    assert.equal(r.crossings.length, r.start.length)
    assert.deepEqual(r.stuck, [])
    assert.equal(r.error, 0)
  }
} finally {
  await b.close()
}
