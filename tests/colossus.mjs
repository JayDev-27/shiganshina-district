import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('artifacts', { recursive: true })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  p.setDefaultTimeout(90000)
  await p.goto((process.env.PREVIEW_URL || process.env.GAME_URL || 'http://localhost:5173/') + '#colossus')
  await p.waitForSelector('#colossus:visible')
  await p.screenshot({ path: 'artifacts/boss-menu.png' })
  await p.click('#colossus')
  await p.waitForSelector('#wave:visible')
  await p.waitForTimeout(920)
  assert.match(await p.locator('#wave').innerText(), /colossus/i)
  await p.screenshot({ path: 'artifacts/boss-duel.png' })
  if (await p.evaluate(() => !!window.world)) {
    const info = await p.evaluate(() => {
      const g = world.w.hunt,
        t = g.live[0]
      return {
        count: g.live.length,
        boss: t.boss,
        height: t.h,
        wave: g.wave,
        eye: t.eyes.clone().project(world.w.camera).toArray(),
        pos: g.hero.pos.toArray(),
      }
    })
    console.log(info)
    assert.ok(info.boss && info.height > 50 && info.wave === 10 && info.count === 1)
    assert.ok(Math.abs(info.eye[0]) < 0.65 && Math.abs(info.eye[1]) < 0.92)
    await p.keyboard.press('Tab')
    await p.waitForTimeout(470)
    assert.ok(await p.evaluate(() => world.w.hunt.lock.ankles.includes(world.w.hunt.aim)))
    await p.keyboard.down('q')
    await p.waitForTimeout(170)
    assert.ok(await p.evaluate(() => world.w.hunt.hero.gear.active))
    await p.keyboard.up('q')
  }
  await p.keyboard.press('j')
  await p.waitForSelector('#mission', { state: 'hidden' })
  await p.keyboard.press('j')
  await p.waitForSelector('#gate-shot:visible')
  await p.keyboard.press('Space')
  await p.waitForSelector('#wave:visible')
  assert.match(await p.locator('#wave').innerText(), /01/)
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
