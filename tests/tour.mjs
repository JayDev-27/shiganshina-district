import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
await mkdir('artifacts', { recursive: true })
const browser = await chromium.launch({
  headless: true,
  channel: 'chrome',
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e)
})
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') {
    console.log(m.type(), m.text().slice(0, 640))
    if (m.type() === 'error') errors.push(m.text())
  }
})
const shot = async (name) => {
  await page.waitForTimeout(265)
  await page.screenshot({ path: 'artifacts/' + name + '.png' })
}
const pause = (t) => page.waitForTimeout(t)
const press = (k) => page.keyboard.press(k)
const state = () =>
  page.evaluate(() => {
    const { play, w } = world
    return [
      play.s.pos.toArray(),
      play.s.grounded,
      play.s.prompt,
      play.s.drone,
      w.camera.position.toArray(),
      w.fx.renderer.info.render.calls,
      w.fx.renderer.info.render.triangles,
    ]
  })
const move = async (x, z, yaw = 0, y = 0, pitch = -0.12) => {
  await page.evaluate(
    ([x, z, yaw, y, pitch]) => {
      const { s, vel } = world.play
      s.pos.set(x, y, z)
      vel.set(0, 0, 0)
      window.dispatchEvent(
        new MouseEvent('mousemove', {
          movementX: Math.round((yaw - s.yaw) / 0.0021),
          movementY: Math.round((s.pitch - pitch) / 0.0021),
        }),
      )
    },
    [x, z, yaw, y, pitch],
  )
  await pause(300)
}
async function bench(label, frames = 155) {
  const result = await page.evaluate(async (n) => {
    const tick = () => new Promise(requestAnimationFrame)
    let start = await tick(),
      last = start,
      sizes = new Set(),
      a = []
    for (let i = 0; i < n; i++) {
      let now = await tick()
      sizes.add(world.w.fx.target.width + '×' + world.w.fx.target.height)
      a.push(now - last)
      last = now
    }
    a.sort((a, b) => a - b)
    return {
      sizes: [...sizes],
      fps: Math.round((n * 10000) / (last - start)) * 0.1,
      medianMs: a[n >> 1],
      p95Ms: a[Math.floor(n * 0.95)],
      calls: world.w.fx.renderer.info.render.calls,
      tris: world.w.fx.renderer.info.render.triangles,
    }
  }, frames)
  console.log(label, result)
  return result
}
const log = {}
try {
  await page.goto(process.env.GAME_URL || 'http://localhost:5173')
  await page.waitForFunction(() => window.world, null, { timeout: 45000 })
  await shot('title')
  await page.click('#guide')
  await page.click('#done')
  await page.click('#settings')
  await page.getByRole('button', { name: 'Ultra', exact: true }).click()
  await page.click('#done')
  await shot('ultra')
  await page.click('#settings')
  await page.getByRole('button', { name: 'High', exact: true }).click()
  await page.click('#done')
  log.hardware = await page.evaluate(() => {
    const g = world.w.fx.renderer.getContext()
    return [
      g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      g.drawingBufferWidth,
      g.drawingBufferHeight,
      world.w.houses.length,
      world.w.batch.count,
    ]
  })
  console.log(log.hardware)
  await page.click('#start')
  await pause(1650)
  log.locked = await page.evaluate(() => document.pointerLockElement?.id)
  console.log('start', log.locked, await state())
  await shot('plaza')
  log.high = await bench('Market')
  await press('F3')
  await shot('debug')
  await press('F3')
  await page.keyboard.down('w')
  await pause(710)
  await page.keyboard.down('Shift')
  await pause(985)
  assert.ok((await state())[0][2] < 18)
  console.log('run', await state())
  await press('Space')
  await pause(302)
  assert.ok((await state())[0][1] > 0.38)
  console.log('jump', await state())
  await shot('jump')
  await pause(1950)
  await page.keyboard.up('Shift')
  await page.keyboard.up('w')
  assert.ok((await state())[0][2] > 2.8)
  console.log('fountain', await state())
  await press('v')
  await pause(2300)
  await shot('drone')
  assert.ok((await state())[4][1] > 300)
  log.drone = await bench('Drone', 90)
  await press('m')
  await shot('labels')
  await press('m')
  await page.keyboard.down('e')
  await pause(232)
  await page.keyboard.up('e')
  console.log('fly', await state())
  await press('v')
  await pause(2360)
  await move(0, -119, 0)
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await pause(1860)
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await pause(410)
  log.gate = await state()
  assert.ok(log.gate[0][2] > -130 && log.gate[0][2] < -128)
  await move(-5.9, 36, -Math.PI / 2)
  assert.equal((await state())[2], 'Open door')
  console.log('home', await state())
  await shot('home')
  await press('e')
  await pause(520)
  await page.keyboard.down('w')
  await pause(3550)
  await page.keyboard.up('w')
  await pause(410)
  console.log('inside', await state())
  await shot('room')
  assert.ok((await state())[0][0] < -10)
  await move(-14.5, 38.04, -Math.PI / 2, 0.17)
  console.log('cellar', await state())
  await press('e')
  await pause(666)
  await shot('cellar')
  assert.equal((await state())[2], 'Close cellar')
  await move(-39.9, -34, -Math.PI / 2)
  assert.equal((await state())[2], 'Open door')
  await press('e')
  await pause(550)
  await page.keyboard.down('w')
  await pause(3300)
  await page.keyboard.up('w')
  await pause(300)
  assert.ok((await state())[0][0] < -44)
  await move(-32, 0, 0, 0.07)
  await shot('canal')
  await move(13, -10, Math.PI / 2)
  await press('e')
  await shot('chapel')
  console.log('bell', await state())
  await move(0, 117, Math.PI, 0, 0.087)
  await shot('gate')
  await press('b')
  await shot('breach')
  assert.ok(await page.evaluate(() => world.w.ruins.visible && !world.w.gateCollider.on))
  await press('b')
  await move(-142, -120, Math.PI / 2, 0, -0.14)
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await pause(3480)
  await shot('stairs')
  await pause(9110)
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await pause(330)
  log.stairs = await state()
  console.log('top', log.stairs)
  await shot('top')
  await page.keyboard.down('w')
  await page.evaluate(() => window.dispatchEvent(new MouseEvent('mousemove', { movementX: -748 })))
  await pause(3900)
  await page.keyboard.up('w')
  await pause(500)
  log.walk = await state()
  console.log('wall walk', log.walk)
  await move(24, -118.7, Math.PI)
  console.log('lift', await state())
  await press('e')
  await pause(5350)
  log.lift = await state()
  console.log('lift end', log.lift)
  await shot('lift')
  await press('e')
  await pause(5270)
  console.log('street return', await state())
  assert.ok((await state())[0][1] < 0.2)
  await move(0, 97, Math.PI, 0, 0.32)
  await page.mouse.down({ button: 'right' })
  await pause(1100)
  log.grapple = await state()
  console.log('grapple', log.grapple)
  await shot('grapple')
  await page.mouse.up({ button: 'right' })
  await move(3, 18, 0)
  await press('t')
  await pause(240)
  await press('t')
  await shot('sunset')
  await press('t')
  await shot('night')
  await press('t')
  await pause(240)
  await press('t')
  await press('p')
  await shot('settings')
  for (const q of ['Low', 'Ultra', 'Ultra 2×', 'Medium', 'High']) {
    await page.getByRole('button', { name: q, exact: true }).click()
    await pause(480)
    if (q === 'Ultra 2×') {
      const size = await page.evaluate(() => [world.w.fx.target.width, world.w.fx.target.height])
      assert.deepEqual(size, [2880, 1800])
      await shot('ultra2x-settings')
    }
    console.log(
      q,
      await page.evaluate(() => [
        world.play.ui.config.quality,
        world.w.sun.shadow.map.width,
        world.w.fx.renderer.domElement.width,
      ]),
    )
  }
  await page.click('#done')
  await page.click('#start')
  await pause(460)
  await move(2, 96, 0)
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  log.moving = await bench('Sprint', 480)
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await page.mouse.move(40, 80)
  await pause(220)
  log.errors = errors
  await writeFile('artifacts/metrics.json', JSON.stringify(log, null, 2))
  assert.equal(errors.length, 0)
  assert.equal(log.locked, 'game')
  assert.ok(log.stairs[0][1] >= 49.95)
  assert.ok(log.walk[0][1] >= 49.95 && log.walk[0][2] < -124)
  assert.ok(log.lift[0][1] >= 49.95)
  assert.ok(log.grapple[0][1] > 0.7)
} finally {
  await browser.close()
}
