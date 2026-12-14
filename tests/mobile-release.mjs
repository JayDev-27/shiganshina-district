import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await browser.newPage({
  isMobile: true,
  hasTouch: true,
  viewport: { width: 844, height: 390 },
  deviceScaleFactor: 3,
})
const client = await p.context().newCDPSession(p)
const errors = []
const tap = (selector) => p.locator(selector).tap()
const shot = (name) =>
  p.screenshot({ path: 'artifacts/mobile-release-' + name + '.jpg', quality: 90, scale: 'css' })
try {
  await mkdir('artifacts', { recursive: true })
  p.on('pageerror', (err) => errors.push(err.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-250))
  })
  await client.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 47, right: 47, bottom: 21 } })
  await p.goto(process.env.PREVIEW_URL || 'http://localhost:4294')
  await p.waitForSelector('#hunt:visible', { timeout: 90000 })
  assert.equal(await p.evaluate(() => !!window.world), false)
  await tap('#settings')
  await tap('#presets button:last-child')
  const slider = await p.locator('#padSize').boundingBox()
  await p.touchscreen.tap(slider.x + slider.width - 1, slider.y + slider.height / 2)
  assert.equal(await p.locator('#padSize').inputValue(), '112')
  await tap('#done')
  await tap('#colossus')
  await p.waitForSelector('#wave:visible')
  await p.waitForTimeout(800)
  await tap('[data-key="Tab"]')
  await shot('boss')
  for (const [width, height] of [
    [844, 390],
    [740, 320],
    [667, 310],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(450)
    const controls = await p.evaluate(() =>
      [...document.querySelectorAll('#stick,#pad button')].flatMap((el) => {
        const { x, y, width: w, height: h } = el.getBoundingClientRect()
        if (!w || !h) return []
        return !el.contains(document.elementFromPoint(x + w / 2, y + h / 2)) ||
          x < 46 ||
          x + w > innerWidth - 46 ||
          y < 0 ||
          y + h > innerHeight - 20
          ? [el.dataset.key || el.id]
          : []
      }),
    )
    await shot(width)
    assert.deepEqual(controls, [])
    const health = await p.locator('#readout').boundingBox()
    const boost = await p.locator('[data-key="ShiftLeft"]').boundingBox()
    assert.ok(health.y + health.height + 4 <= boost.y, 'Boost occludes the health panel')
  }
  await tap('[data-key="pause"]')
  await tap('#settings')
  await tap('#presets button:first-child')
  await tap('#done')
  await tap('#start')
  await tap('[data-key="menu"]')
  await tap('[data-key="KeyJ"]')
  await p.waitForSelector('#mission', { state: 'hidden' })
  for (const name of ['Rin', 'Captain Voss', 'Ori', 'Dr. Maren', 'Teo', 'Kael']) {
    await tap('[data-key="menu"]')
    await tap('[data-key="scout"]')
    await p.waitForFunction((name) => document.querySelector('#notice').textContent.startsWith(name), name)
  }
  assert.deepEqual(errors, [])
  console.log('PASS · Production mobile controls, safe area and quality switch')
} finally {
  await browser.close()
}
