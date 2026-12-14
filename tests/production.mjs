import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
await mkdir('artifacts', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
const offline = process.argv.includes('--offline')
const url = offline
  ? pathToFileURL('release/Shiganshina.html').href
  : process.env.PREVIEW_URL || 'http://localhost:4173'
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = [],
    requests = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (request) => {
    if (!request.url().startsWith(url) && !request.url().startsWith('data:')) requests.push(request.url())
  })
  if (offline) await page.context().setOffline(true)
  page.setDefaultTimeout(90000)
  await page.goto(url)
  await page.waitForSelector('#start:visible')
  assert.ok(await page.evaluate(() => !window.world))
  await page.click('#settings')
  await page.getByRole('button', { name: 'Ultra', exact: true }).click()
  await page.click('#done')
  await page.setViewportSize({ width: 1920, height: 1080 })
  const shot = async (n) => {
    await page.waitForTimeout(450)
    await page.screenshot({ path: 'artifacts/' + (offline ? 'offline-' : '') + n + '.png' })
  }
  await shot('production')
  await page.click('#start')
  await shot('market-ultra')
  await page.keyboard.press('v')
  await page.waitForTimeout(2350)
  assert.match(await page.locator('#location strong').textContent(), /Drone/)
  await shot('flight-ultra')
  await page.keyboard.press('v')
  await page.waitForTimeout(2400)
  await page.keyboard.press('p')
  await page.getByRole('button', { name: 'High', exact: true }).click()
  await page.click('#done')
  await page.click('#start')
  await page.keyboard.press('m')
  await page.keyboard.press('b')
  await page.keyboard.press('t')
  await page.waitForTimeout(420)
  await page.keyboard.press('m')
  await page.keyboard.press('j')
  await page.waitForSelector('#gate-shot:visible')
  if (offline) {
    await page.waitForTimeout(630)
    await page.keyboard.press('p')
    await page.waitForSelector('#gate-shot', { state: 'hidden' })
    await page.click('#done')
    await page.click('#start')
    await page.waitForSelector('#gate-shot:visible')
    await page.waitForSelector('#gate-shot', { state: 'hidden' })
  } else {
    await page.keyboard.press('Enter')
  }
  await page.waitForSelector('#wave:visible')
  assert.match(await page.locator('#wave').textContent(), /01/)
  await page.keyboard.press('5')
  await page.keyboard.press('Tab')
  await page.keyboard.press('x')
  await page.waitForTimeout(240)
  assert.match(await page.locator('#callsign').textContent(), /Maren/)
  assert.match(await page.locator('#power').textContent(), /Net Launcher/)
  await shot('hunt-release')
  await page.keyboard.press('j')
  await page.waitForSelector('#mission', { state: 'hidden' })
  console.log({ errors, requests, location: await page.locator('#location').textContent() })
  assert.deepEqual(errors, [])
  assert.deepEqual(requests, [])
} finally {
  await browser.close()
}
