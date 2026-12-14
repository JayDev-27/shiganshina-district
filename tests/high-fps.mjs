import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => localStorage.setItem('district-845', JSON.stringify({ quality: 2 })))
  await page.goto(process.env.GAME_URL || 'http://localhost:5173')
  await page.waitForSelector('#start:visible', { timeout: 90000 })
  await page.click('#start')
  const samples = await page.evaluate(async () => {
    const { w, play } = world
    const tick = () => new Promise(requestAnimationFrame)
    const results = []
    async function measure(scene) {
      for (let i = 0; i < 90; i++) await tick()
      const start = await tick(),
        intervals = []
      let last = start,
        minWidth = Infinity
      for (let i = 0; i < 360; i++) {
        const t = await tick()
        intervals.push(t - last)
        last = t
        minWidth = Math.min(minWidth, w.fx.target.width)
      }
      intervals.sort((a, b) => a - b)
      results.push({
        scene,
        preset: play.ui.config.quality,
        fps: +(360000 / (last - start)).toFixed(2),
        p95: +intervals[341].toFixed(2),
        longFrames: intervals.filter((ms) => ms > 25).length,
        minWidth,
        calls: w.fx.renderer.info.render.calls,
        triangles: w.fx.renderer.info.render.triangles,
      })
    }
    w.avatar.root.position.set(-31.1, -1.13, 13.8)
    play.vel.setScalar(0)
    await measure('Canal')
    w.hunt.toggle()
    await measure('First wave')
    w.hunt.pack.spawn(10)
    w.hunt.wave = 10
    await measure('Boss wave')
    return results
  })
  console.table(samples)
  assert.ok(samples.every((s) => s.preset === 2))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
