import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const safari = process.argv.includes('--webkit')
const browser = await (safari ? webkit : chromium).launch(safari ? {} : { channel: 'chrome' })
try {
  await mkdir('artifacts', { recursive: true })
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 393, height: 852 },
    deviceScaleFactor: 3,
  })
  page.on('pageerror', (e) => console.log(e.message))
  await page.addInitScript(() => {
    const raf = requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (fn) => {
      if (!window.rotated && document.querySelector('#loading output')?.textContent === '27%') {
        window.resumeLoading = () => {
          window.rotated = true
          raf(fn)
        }
        return 0
      }
      return raf(fn)
    }
  })
  await page.goto(process.env.GAME_URL || 'http://localhost:5294')
  await page.waitForFunction(() => window.resumeLoading, null, { polling: 100, timeout: 25000 })
  await page.setViewportSize({ width: 784, height: 331 })
  await page.evaluate(() => window.resumeLoading())
  await page.waitForSelector('#start:visible', { timeout: 90000 })
  await page.locator('#start').tap()
  async function verify(label) {
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))),
    )
    const sizes = await page.evaluate(() => {
      const { camera, fx } = world.w
      const c = fx.renderer.domElement,
        rect = c.getBoundingClientRect()
      return [
        rect.width / rect.height,
        camera.projectionMatrix.elements[5] / camera.projectionMatrix.elements[0],
        c.width / c.height,
        fx.target.width / fx.target.height,
      ]
    })
    console.log(label, sizes)
    assert.ok(sizes.every((s) => Math.abs(s - sizes[0]) < 0.01))
  }
  await verify('rotate while loading')
  await page.screenshot({ path: 'artifacts/rotation-' + (safari ? 'webkit' : 'chrome') + '.jpg' })
  await page.setViewportSize({ width: 852, height: 393 })
  await verify('browser bars hidden')
  await page.locator('#game').evaluate((c) => (c.style.height = '320px'))
  await verify('canvas only')
  await page.locator('#game').evaluate((c) => (c.style.height = ''))
  await page.setViewportSize({ width: 393, height: 852 })
  await page.waitForSelector('#rotate:visible')
  await page.setViewportSize({ width: 784, height: 331 })
  await page.waitForSelector('#rotate', { state: 'hidden' })
  await verify('return to landscape')
} finally {
  await browser.close()
}
