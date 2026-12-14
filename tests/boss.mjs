import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.setDefaultTimeout(90000)
  await page.goto(process.env.GAME_URL || 'http://localhost:5173')
  await page.waitForSelector('#hunt:visible')
  await page.click('#hunt')
  await page.keyboard.press('Enter')
  const cases = await page.evaluate(() => {
    const { w } = world,
      g = w.hunt,
      a = g.hero,
      ph = w.physics,
      log = []
    g.select(2)
    for (let i = 0; i < 6; i++) {
      g.pack.spawn(10, true)
      const boss = g.live[0]
      for (const other of g.live.slice(1)) {
        other.live = false
        other.root.visible = false
        for (const b of other.boxes) b.on = false
      }
      const out = { height: boss.h }
      a.gear.reset()
      const place = (p, x, y, z) => {
        a.pos.copy(p)
        a.pos.x += x
        a.pos.y += y
        a.pos.z += z
        ph.move(a.pos, 0, 0, 0)
        a.cool = 0
        a.vel.set(0, 0, -34)
        a.root.rotation.y = 0
        g.slash()
      }
      place(boss.nape, 0, -1.13, 1)
      out.protected = boss.live && boss.guard === 280 && boss.maxGuard === 280
      for (let j = 0; j < 2; j++) {
        const foot = boss.ankles[j]
        place(foot, (j ? 1 : -1) * boss.h * 0.055, -1, 0)
        for (let k = 0; k < 17; k++) g.pack.step(0.05)
      }
      out.legs = boss.legs.slice()
      const before = g.points
      for (let j = 0; j < 4 && boss.live; j++) place(boss.nape, 0, -1.13, 1.15)
      out.kill = !boss.live
      out.guard = boss.guard
      out.cinema = g.cinema
      out.score = g.points - before
      log.push(out)
    }
    return log
  })
  console.log(cases)
  assert.ok(
    cases.every(
      (o) => o.protected && o.legs.every((n) => n > 0) && o.kill && o.cinema === 0.4 && o.score > 0,
    ),
  )
  assert.deepEqual(errors, [])
  await writeFile('artifacts/boss.json', JSON.stringify(cases, null, 2))
} finally {
  await browser.close()
}
