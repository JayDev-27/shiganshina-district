import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
await mkdir('artifacts', { recursive: true })
const browser = await chromium.launch({
  headless: true,
  channel: 'chrome',
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling'],
})
const page = await browser.newPage({ viewport: { width: 1000, height: 720 } })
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
try {
  await page.goto(process.env.GAME_URL || 'http://localhost:5173')
  await page.waitForFunction(() => window.world, null, { timeout: 22000 })
  await page.evaluate(() => {
    const { w, titleSet } = world
    document.querySelector('#menu').hidden = true
    titleSet.visible = false
    w.avatar.root.position.set(2, 0, 16)
    w.avatar.root.rotation.y = 0
    world.play.ui.config.quality = 4
    w.fx.quality(4, w.sun)
  })
  async function pose(name, eye, aim, fov = 42) {
    await page.evaluate(
      ([eye, aim, fov]) => {
        const { camera } = world.w
        camera.position.set(...eye)
        camera.lookAt(...aim)
        camera.fov = fov
        camera.updateProjectionMatrix()
      },
      [eye, aim, fov],
    )
    await shot(name)
  }
  await pose('scout', [1.67, 1.68, 15.12], [2, 1.591, 16], 36)
  await pose('uniform', [2.56, 1.29, 13.55], [2, 0.94, 16], 43)
  await pose('mantle', [2.59, 1.63, 17.42], [2, 1.242, 16], 48)
  await page.evaluate(() => (world.w.avatar.root.visible = false))
  await pose('residents', [-6.12, 1.61, 13.68], [-7.49, 1.51, 14], 39)
  await pose('merchant', [6.24, 1.59, 14.17], [7.49, 1.477, 14], 41)
  await pose('crowd', [6, 1.745, 11.8], [10.26, 1.4, 7], 37)
  await pose('water', [-31, 1.47, 21], [-32, 0.11, 8], 56)
  assert.equal(await page.evaluate(() => world.w.water.live.value), 1)
  await pose('wharf', [-33.9, 1.83, -8], [-31, 0.26, -15], 52)
  await pose('fountain', [3.86, 2.29, 3.86], [0, 1.94, 0], 55)
  await pose('tree', [16.5, 2.45, 21.3], [23, 4.1, 14], 55)
  await pose('meadow', [1.7, 1.65, 171], [6, 3, 212], 57)
  await pose('verge', [5.1, 0.83, 175.7], [6.7, 0.44, 177], 48)
  await pose('garden', [6.89, 0.81, 18.32], [7.2, 0.54, 19.8], 42)
  await pose('facade', [-3.27, 2.44, 41.32], [-9.5, 3.83, 36.45], 61)
  await pose('valley', [45, 96, 205], [8, 16, 416], 61)
  await pose('farland', [3042, 127, 2573], [3151, 17, 2890], 58)
  const tiles = await page.evaluate(() => [
    world.w.groundPatches.children.length,
    world.w.wildStands.size,
    Array.from(world.w.wildStands.values()).reduce((n, c) => n + c.stand.length, 0),
  ])
  console.log('Remote terrain', tiles)
  assert.equal(tiles[0], 144)
  assert.ok(tiles[1] <= 441 && tiles[2] > 500)
  await pose('trail', [50.54, 4.39, 2400], [50.93, 3.81, 2424], 59)
  console.log(
    await page.evaluate(() => ({
      houses: world.w.houses.length,
      trees: world.w.trees.length,
      population: world.w.population,
      blooms: world.w.batch.flowers.length,
      shrubs: world.w.shrubs.length,
      render: [world.w.fx.target.width, world.w.fx.target.height],
    })),
  )
  await page.evaluate(() => {
    document.querySelector('#menu').hidden = false
    world.w.avatar.root.visible = true
  })
  await page.click('#start')
  await page.keyboard.press('c')
  await page.waitForTimeout(1100)
  assert.ok(await page.evaluate(() => world.w.fx.focusDistance.value > 0.75 && world.w.camera.fov < 37))
  await shot('portrait')
  await page.mouse.wheel(0, -124)
  await page.waitForTimeout(280)
  assert.ok(await page.evaluate(() => world.w.fx.focusDistance.value < 0.83))
  await page.keyboard.press('c')
  await page.waitForTimeout(1200)
  assert.ok(await page.evaluate(() => world.w.fx.focusDistance.value === 0 && world.w.camera.fov > 62))
  await page.keyboard.press('b')
  await page.evaluate(() => {
    world.play.s.pos.set(0, 0, 150)
    window.dispatchEvent(new MouseEvent('mousemove', { movementX: 1496 }))
  })
  await page.waitForTimeout(530)
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await page.waitForTimeout(3350)
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await page.waitForTimeout(570)
  const loc = await page.evaluate(() => world.play.s.pos.toArray())
  console.log('Gate exit', loc)
  assert.ok(loc[2] > 164)
  await shot('outskirts')
  // Exercise both controllers across their old numeric limits.
  await page.evaluate(() => {
    const { s, vel } = world.play
    s.pos.set(50.54448, 2.73, 2400)
    vel.set(0, 0, 0)
  })
  await page.waitForTimeout(740)
  await page.keyboard.down('w')
  await page.waitForTimeout(1100)
  await page.keyboard.up('w')
  const walk = await page.evaluate(() => world.play.s.pos.toArray())
  console.log('Remote walk', walk)
  assert.ok(walk[2] > 2401)
  await page.keyboard.press('v')
  await page.waitForTimeout(2500)
  await page.mouse.wheel(0, -1200)
  await page.keyboard.down('Shift')
  await page.keyboard.down('d')
  await page.waitForTimeout(3600)
  await page.keyboard.up('d')
  await page.keyboard.up('Shift')
  const fly = await page.evaluate(() => world.w.camera.position.toArray())
  console.log('Remote flight', fly)
  assert.ok(fly[0] > 900)
  await page.keyboard.press('v')
  await page.waitForTimeout(3100)
  assert.ok(await page.evaluate(() => !world.play.s.drone && world.play.s.pos.z > 2401))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
