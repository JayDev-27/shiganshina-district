import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
const context = await browser.newContext({
  viewport: { width: 844, height: 390 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
})
const p = await context.newPage()
const errors = [],
  report = { errors }
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(-350))
})
p.setDefaultTimeout(11000)
const shot = (name) => p.screenshot({ path: 'artifacts/mobile-' + name + '.jpg', quality: 90, scale: 'css' })
const tap = (sel) => p.locator(sel).tap()
const key = (k) => '#pad [data-key="' + k + '"]'
const button = (k) => tap(key(k))
const resize = async (width, height) => {
  await p.setViewportSize({ width, height })
  await p.waitForTimeout(250)
}
const center = async (sel, id) => {
  const { x, y, width, height } = await p.locator(sel).boundingBox()
  return { id, x: x + width / 2, y: y + height / 2 }
}
const client = await p.context().newCDPSession(p)
const touch = (type, ...touchPoints) =>
  client.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints })
const dimensions = [
  [568, 320],
  [667, 375],
  [932, 430],
  [1024, 768],
  [844, 390],
]
const bounds = async (selectors) =>
  p.evaluate(
    (selectors) =>
      [...document.querySelectorAll(selectors)].flatMap((el) => {
        const { x, y, width: w, height: h } = el.getBoundingClientRect()
        if (!w || !h) return []
        const target = document.elementFromPoint(x + w / 2, y + h / 2)
        return x < 0 || y < 0 || x + w > innerWidth + 1 || y + h > innerHeight + 1 || !el.contains(target)
          ? [[el.id || el.dataset.key || el.textContent, x, y, w, h, target?.id]]
          : []
      }),
    selectors,
  )
await mkdir('artifacts', { recursive: true })
try {
  await p.addInitScript(() => {
    window.movie = { played: false, seconds: 0 }
    document.addEventListener('playing', () => (window.movie.played = true), true)
    document.addEventListener(
      'timeupdate',
      (e) => {
        window.movie.seconds = Math.max(window.movie.seconds, e.target.currentTime)
      },
      true,
    )
  })
  await p.goto(process.env.GAME_URL || 'http://localhost:5294', { waitUntil: 'domcontentloaded' })
  await shot('loading')
  await p.waitForSelector('#hunt:visible', { timeout: 90000 })
  report.video = await p.evaluate(() => window.movie)
  console.log(report)
  for (const [w, h] of dimensions) {
    await resize(w, h)
    await shot('title-' + w)
    assert.deepEqual(await bounds('#menu button'), [])
  }
  await tap('#guide')
  await shot('guide')
  await tap('#close')
  await tap('#settings')
  await shot('settings')
  await tap('#invert')
  await tap('#padOpacity')
  await tap('#done')
  await tap('#cadets button:nth-child(2)')
  await tap('#hunt')
  await p.waitForSelector('#hud.opening')
  await shot('intro')
  await button('Enter')
  await p.waitForFunction(() => world.w.hunt.elapsed > 0.22)
  await button('Tab')
  await p.waitForTimeout(260)
  const l = await center(key('KeyQ'), 1),
    r = await center(key('KeyE'), 2)
  await touch('Start', l, r)
  await p.waitForFunction(() => world.w.hunt.hero.gear.hooks.every((h) => h.on), null, { timeout: 1200 })
  await p.waitForFunction(() => world.w.hunt.hero.pos.y > 1)
  report.hooks = true
  await shot('hooks')
  await touch('End')
  await button('strike')
  assert.ok(await p.evaluate(() => world.w.hunt.hero.cut > 0))
  await button('Tab')
  await button('KeyX')
  assert.ok(await p.evaluate(() => world.w.hunt.special > 0))
  await button('menu')
  await shot('actions')
  await button('KeyY')
  assert.ok(await p.evaluate(() => world.w.hunt.regroup > 0))
  await button('menu')
  await button('KeyM')
  assert.equal(await p.locator('#map').isVisible(), true)
  await shot('map')
  await button('menu')
  await button('KeyM')
  await button('menu')
  await button('KeyV')
  await p.waitForFunction(() => world.play.s.drone && world.w.camera.position.y >= 318)
  await shot('flight')
  const stick = await center('#stick', 1),
    pan = { id: 2, x: 365, y: 220 }
  const before = await p.evaluate(() => [world.w.camera.position.z, world.play.s.yaw])
  await touch('Start', stick, pan)
  await touch('Move', { ...stick, y: stick.y - 44 }, { ...pan, x: pan.x + 57 })
  await p.waitForTimeout(450)
  const after = await p.evaluate(() => [world.w.camera.position.z, world.play.s.yaw])
  assert.ok(
    Math.abs(after[0] - before[0]) > 0.2 && Math.abs(after[1] - before[1]) > 0.1,
    JSON.stringify([before, after]),
  )
  await touch('Cancel')
  report.moveAndLook = true
  await button('menu')
  await button('KeyV')
  await p.waitForFunction(() => world.w.camera.position.y < 60)
  await p.waitForTimeout(850)
  for (const [w, h] of dimensions) {
    await resize(w, h)
    await shot('hunt-' + w)
    assert.deepEqual(await bounds('#pad button,#stick'), [])
  }
  await button('pause')
  await shot('pause')
  await tap('#start')
  await resize(390, 844)
  await p.waitForSelector('#rotate:visible')
  await shot('rotate')
  await resize(844, 390)
  await p.waitForSelector('#start:visible')
  await tap('#start')
  await p.waitForFunction(() => world.play.ui.playing)
  // Playwright forces page focus. Disable that override before switching tabs.
  await client.send('Emulation.setFocusEmulationEnabled', { enabled: false })
  const other = await context.newPage()
  await other.bringToFront()
  await p.waitForSelector('#start:visible')
  assert.equal(await p.evaluate(() => world.play.ui.playing), false)
  await p.bringToFront()
  await other.close()
  report.focusPause = true
  await tap('#start')
  await button('menu')
  await button('KeyJ')
  await p.waitForFunction(() => !world.w.hunt.active)
  await button('menu')
  await button('scout')
  await p.waitForFunction(() => world.w.avatar.style.id === 2)
  const jump = await center(key('Space'), 1),
    boost = await center(key('ShiftLeft'), 2)
  await touch('Start', jump, boost)
  await p.waitForFunction(() => world.play.s.pos.y > 1.4)
  await touch('End')
  await shot('free')
  report.jump = true
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.reload()
  await p.waitForSelector('#hunt:visible', { timeout: 90000 })
  report.persisted = await p.evaluate(() => world.play.ui.config)
  assert.equal(report.persisted.invert, true)
  assert.ok(report.persisted.padOpacity < 90)
  assert.equal(await p.evaluate(() => window.movie.played), false)
  assert.ok(report.video.played && report.video.seconds > 0.15)
  assert.deepEqual(errors, [])
  report.dimensions = dimensions
  await writeFile('artifacts/mobile.json', JSON.stringify(report, null, 2))
  console.log('PASS', report)
} catch (e) {
  console.log(errors)
  await shot('problem')
  throw e
} finally {
  await browser.close()
}
