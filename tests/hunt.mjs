import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling'],
})
const errors = [],
  report = {}
await mkdir('artifacts', { recursive: true })
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  p.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text().slice(-420))
      errors.push(m.text())
    }
  })
  const press = (k) => p.keyboard.press(k)
  const shot = async (n) => p.screenshot({ path: 'artifacts/' + n + '.png' })
  await p.addInitScript(() => localStorage.setItem('district-845', JSON.stringify({ quality: 2 })))
  p.setDefaultTimeout(90000)
  await p.goto(process.env.GAME_URL || 'http://localhost:5173')
  await p.waitForSelector('#hunt:visible', { timeout: 90000 })
  await shot('roster')
  for (let j = 6; j > 0; j--) {
    await press(String(j))
    assert.equal(await p.evaluate(() => world.w.avatar.style.id), j - 1)
  }
  report.roster = await p.locator('#cadets button').allTextContents()
  console.log('Roster', report.roster)
  await p.click('#hunt')
  await p.waitForFunction(() => world.w.hunt.elapsed > 0.23)
  await shot('breach-hunt')
  await press('Tab')
  await p.waitForTimeout(260)
  await p.keyboard.down('q')
  await p.keyboard.down('e')
  report.dual = await p.evaluate(() => world.w.hunt.hero.gear.hooks.map((h) => !!h.on))
  assert.deepEqual(report.dual, [true, true])
  await p.waitForFunction(() => world.w.hunt.hero.pos.y > 1.2, null, { timeout: 6000 })
  await p.waitForFunction(
    () => {
      const g = world.w.hunt
      return g.lock && g.hero.pos.z > g.lock.nape.z + 0.21 && g.hero.pos.distanceTo(g.lock.nape) < 2
    },
    null,
    { timeout: 4000 },
  )
  await p.mouse.click(740, 455)
  await p.keyboard.up('q')
  await p.keyboard.up('e')
  await p.waitForFunction(() => world.w.hunt.kills > 0, null, { timeout: 2300 })
  report.firstKill = await p.evaluate(() => {
    const g = world.w.hunt
    return { elapsed: g.elapsed, gas: g.hero.gear.gas, wear: g.hero.gear.wear, score: g.points }
  })
  console.log('First strike', report.firstKill)
  assert.ok(report.firstKill.wear.some((v) => v < 100))
  await press('r')
  await p.waitForFunction(
    () => world.w.hunt.hero.gear.wear.every((v) => v === 100) && !world.w.hunt.hero.gear.reload,
    null,
    { timeout: 3000 },
  )
  await press('t')
  assert.ok(await p.evaluate(() => !!world.w.hunt.order))
  await press('y')
  assert.ok(await p.evaluate(() => world.w.hunt.regroup > 0))
  await press('v')
  await p.waitForFunction(() => world.w.camera.position.y > 308)
  await p.waitForTimeout(520)
  await shot('scout-map')
  report.drone = await p.evaluate(() => [
    world.play.s.drone,
    !document.querySelector('#radar').hidden,
    world.w.hunt.team.length,
    world.w.hunt.live.length,
  ])
  assert.deepEqual(report.drone.slice(0, 3), [true, true, 4])
  assert.equal(report.drone[3] + (await p.evaluate(() => world.w.hunt.kills)), 9)
  await press('v')
  await p.waitForTimeout(2260)
  await press('j')
  await press('j')
  await p.waitForFunction(() => world.w.hunt.active && world.w.hunt.elapsed > 0.3)
  report.perf = await p.evaluate(async () => {
    const w = world.w,
      g = w.hunt
    const measure = async () => {
      const times = [],
        tick = () => new Promise(requestAnimationFrame)
      let start = await tick(),
        last = start
      for (let i = 0; i < 180; i++) {
        const t = await tick()
        times.push(t - last)
        last = t
      }
      times.sort((a, b) => a - b)
      return {
        fps: +(180000 / (last - start)).toFixed(2),
        p95: +times[171].toFixed(2),
        calls: w.fx.renderer.info.render.calls,
        tris: w.fx.renderer.info.render.triangles,
        width: w.fx.target.width,
        height: w.fx.target.height,
        active: g.live.length,
      }
    }
    const ctx = w.fx.renderer.getContext()
    const gpu = ctx.getParameter(ctx.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    const first = await measure()
    g.pack.spawn(10)
    g.wave = 10
    await new Promise((r) => setTimeout(r, 1900))
    const lastWave = await measure()
    return { gpu, first, lastWave }
  })
  console.log('High at 1440×900', report.perf)
  await press('F3')
  await p.waitForTimeout(680)
  assert.match(await p.locator('#debug').innerText(), /Titans/)
  await press('F3')
  // The remaining tests use controlled positions and clocks to cover late combat states.
  report.exercise = await p.evaluate(() => {
    const { w } = world,
      g = w.hunt,
      a = g.hero,
      keys = new Set(),
      checks = []
    function check(ok, label) {
      if (!ok) throw Error(label)
      checks.push(label)
    }
    const advance = (n, dt = 0.05) => {
      for (let j = 0; j < n; j++) g.update(dt, keys, false)
    }
    g.toggle()
    g.toggle()
    const t = g.live[0]
    g.strike(a, t, 'left')
    g.strike(a, t, 'eyes')
    check(t.blind >= 8 && t.legs[0] >= 8 && t.live, 'blind and cripple')
    for (let j = 0; j < 302; j++) g.pack.step(0.05)
    check(!t.blind && !t.legs[0], 'regeneration')
    g.toggle()
    g.toggle()
    for (let i = 0; i < 6; i++) {
      g.select(i)
      check(new Set([a, ...g.team].map((u) => u.style.id)).size === 5, 'unique team ' + i)
      g.special = 0
      g.lock = g.live[0]
      g.command('KeyX')
      check(g.special > 0, 'special ' + i)
      if (i === 2) check(g.kills === 1, 'precision')
      if (i === 4) check(g.lock.stun === 5, 'net')
      if (i === 5)
        check(
          g.shots.some((s) => s.target && s.mesh.visible),
          'projectile',
        )
    }
    g.select(0)
    const grab = g.live[0]
    a.held = grab
    grab.captive = a
    a.escape = 0
    for (let j = 0; j < 6; j++) g.escape()
    check(!a.held && !grab.captive, 'grab escape')
    a.pos.copy(g.supplies[0].pos)
    a.pos.x += 1.5
    a.gear.gas = 0
    a.gear.wear.fill(0)
    a.hp = 31
    keys.add('KeyF')
    advance(20)
    keys.clear()
    check(a.hp === 100 && a.gear.gas === 110 && a.gear.wear.every((v) => v === 100), 'crate resupply')
    g.hurt(a, 110, grab.pos, true)
    advance(3)
    check(a.dead && a.fall.every(Number.isFinite), 'ragdoll')
    advance(60)
    check(a.hp === 100 && a.immune > 0 && !a.dead, 'respawn')
    g.toggle()
    g.toggle()
    for (let wave = 1; wave <= 10; wave++) {
      check(g.wave === wave && g.live.length === (wave === 1 ? 8 : wave + 2), 'wave ' + wave)
      for (const titan of g.live) {
        if (titan.boss) {
          g.strike(a, titan, 'nape', 100)
          check(titan.live, 'armoured nape')
          g.strike(a, titan, 'left', 2)
          g.strike(a, titan, 'right', 2)
          check(titan.legs.every(Boolean), 'both legs')
          g.throwStone(titan, a)
          g.shock(titan.pos)
        }
        g.strike(a, titan, 'nape', 100)
      }
      check(g.live.length === 0, 'cleared ' + wave)
      advance(82)
    }
    check(g.win && g.kills === 80 && g.points > 0, 'victory')
    return { checks, total: g.kills, score: g.points }
  })
  console.log('Checks', report.exercise.checks.length, 'Kills', report.exercise.total)
  await press('j')
  await press('j')
  await p.waitForFunction(() => world.w.hunt.wave === 1 && world.w.hunt.live.length === 9)
  await press('p')
  await p.locator('#killCam').uncheck()
  assert.equal(await p.evaluate(() => world.play.ui.config.killCam), false)
  await p.click('#done')
  await p.click('#start')
  report.errors = errors
  assert.deepEqual(errors, [])
  await writeFile('artifacts/hunt.json', JSON.stringify(report, null, 2))
} finally {
  await browser.close()
}
