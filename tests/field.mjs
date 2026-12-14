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
  const result = await page.evaluate(() => {
    const { w, play } = world,
      g = w.hunt
    document.querySelector('#hunt').click()
    play.update(0.05)
    const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
    key('Enter', true)
    key('Enter', false)
    play.update(0.032)
    const a = g.hero,
      boss = g.live.find((t) => t.siege),
      r = g.repair
    const report = { guard: [], ankles: [], timeline: [] }
    // Script only the approach. Use resolved hit volumes and normal slash.
    function pass(p, x, z) {
      a.pos.copy(p)
      a.pos.x += x
      a.pos.y -= 1.13
      a.pos.z += z
      w.physics.move(a.pos, 0, 0, 0)
      a.cool = 0
      a.vel.set(0, 0, -34)
      a.root.rotation.y = 0
      g.slash()
    }
    for (let j = 0; j < 2; j++) {
      pass(boss.ankles[j], (j ? 1 : -1) * boss.h * 0.055, 0)
      report.ankles.push(boss.legs[j] > 0)
      for (let k = 0; k < 17; k++) g.pack.step(0.05)
    }
    for (let j = 0; j < 4 && boss.live; j++) {
      pass(boss.nape, 0, 1.15)
      report.guard.push(boss.guard)
    }
    report.ready = r.ready
    if (!r.ready) return report
    a.pos.copy(r.site)
    a.vel.setScalar(0)
    key('KeyF', true)
    let guards = false,
      builders = 0,
      interrupted = false
    const hooks = new Set(),
      cuts = new Set()
    const moving = new Set()
    const hold = (code, on) => {
      if (moving.has(code) === on) return
      if (on) moving.add(code)
      else moving.delete(code)
      key(code, on)
    }
    for (let i = 0; i < 2400 && !r.sealed; i++) {
      // Return to the marker on foot if a hit knocks the player clear.
      if (a.held) {
        key('Space', true)
        key('Space', false)
      }
      const dx = r.site.x - a.pos.x,
        dz = r.site.z - a.pos.z
      const forward = dx * Math.sin(play.s.yaw) - dz * Math.cos(play.s.yaw)
      const side = dx * Math.cos(play.s.yaw) + dz * Math.sin(play.s.yaw)
      hold('KeyW', !a.dead && forward > 1.5)
      hold('KeyS', !a.dead && forward < -1.5)
      hold('KeyD', !a.dead && side > 1.5)
      hold('KeyA', !a.dead && side < -1.5)
      play.update(1 / 30)
      for (const [j, b] of g.team.entries()) {
        if (b.gear.active) hooks.add(j)
        if (b.cut) cuts.add(j)
      }
      if (r.helpers && g.team.some((b) => b.target)) guards = true
      builders = Math.max(builders, r.helpers)
      if (!r.building && r.progress > 0) interrupted = true
      if (i % 150 === 149)
        report.timeline.push({
          time: (i + 1) / 30,
          progress: r.progress,
          workers: r.helpers,
          hp: a.hp,
          alive: g.live.length,
          score: g.points,
        })
      if (![a, ...g.team, ...g.live].every((t) => Number.isFinite(t.pos.lengthSq())))
        throw Error('invalid movement')
    }
    for (const code of moving) key(code, false)
    key('KeyF', false)
    return {
      ...report,
      sealed: r.sealed,
      progress: r.progress,
      guards,
      builders,
      interrupted,
      hooks: [...hooks],
      cuts: [...cuts],
      hp: a.hp,
    }
  })
  console.log(JSON.stringify(result))
  assert.deepEqual(errors, [])
  assert.ok(result.ready && result.ankles.every(Boolean))
  assert.ok(result.progress > 0 && result.builders > 0 && result.guards)
  assert.ok(result.sealed)
  await writeFile('artifacts/field.json', JSON.stringify(result, null, 2))
} finally {
  await b.close()
}
