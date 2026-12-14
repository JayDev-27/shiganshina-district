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

  const out = await page.evaluate(async () => {
    const { w, play } = world,
      g = w.hunt,
      h = g.hero
    const { contact } = await import('/src/combat/rules.js')
    const key = (code, up = false) =>
      window.dispatchEvent(new KeyboardEvent(up ? 'keyup' : 'keydown', { code, cancelable: true }))
    document.querySelector('#colossus').click()
    for (let j = 0; j < 20; j++) play.update(1 / 60)
    key('Tab')
    key('Tab', true)
    const t = g.lock,
      trace = []
    let max = 0,
      inside = 0,
      locked = 0
    for (let j = 0; j < 1200 && t.live; j++) {
      const aim = g.aim
      if (!aim) break
      if (!h.gear.active && j % 8 === 0) {
        key('KeyQ', true)
        key('KeyQ')
        if (h.gear.active) locked++
      }
      play.update(1 / 60)
      const near = contact(h, t)
      if (
        !h.cool &&
        (t.window || near === 'nape' || (aim !== t.nape && near === (aim === t.ankles[0] ? 'left' : 'right')))
      ) {
        window.dispatchEvent(new MouseEvent('mousedown', { button: 0 }))
        window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }))
      }
      max = Math.max(max, h.pos.y)
      if (j % 60 === 0)
        trace.push([
          j / 60,
          h.pos.toArray().map(Math.round),
          near,
          t.nape.toArray().map(Math.round),
          Math.round(h.gear.gas),
        ])
      if (t.live) {
        const eye = w.camera.position,
          ray = {}
        w.physics.ray(eye, eye.clone().addScalar(0.001), 0, ray)
        if (ray.object?.owner === t) inside++
      }
    }
    return {
      trace,
      max,
      inside,
      locked,
      attacks: g.events.filter((e) => e.slot === 0 && e.action === 'hit').map((e) => e.part),
    }
  })
  console.log(JSON.stringify(out), errors)
  assert.deepEqual(errors, [])
  assert.ok(out.max > 25 && out.locked >= 2 && out.attacks.includes('nape'))
  assert.equal(out.inside, 0)
  await writeFile('artifacts/duel-flight.json', JSON.stringify(out, null, 2))
} finally {
  await b.close()
}
