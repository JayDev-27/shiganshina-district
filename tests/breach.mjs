import { fieldHeight } from '../src/world/layout.js'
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
  const summary = await page.evaluate(() => {
    const { w, play } = world,
      g = w.hunt,
      { intro } = g
    document.querySelector('#hunt').click()
    const c = document.createElement('canvas')
    c.width = 1920
    c.height = 6 * 270
    const context = c.getContext('2d')
    let n = 0
    const samples = [],
      selected = []
    const draw = () => {
      const { camera, fx } = w
      w.sky.position.copy(camera.position)
      w.groundPatches.visible = true
      w.streamLand(camera.position)
      fx.draw(w.scene, camera, false)
      const canvas = fx.renderer.domElement
      context.drawImage(canvas, (n % 4) * 480, Math.floor(n / 4) * 270, 480, 270)
      context.fillStyle = '#fff'
      context.fillText(intro.time.toFixed(2), (n % 4) * 480 + 5, Math.floor(n / 4) * 270 + 13)
      const { sole, support, eyes } = intro.giant.t
      const crown = intro.giant.rig.head.localToWorld(eyes.clone().set(0, 0.163, 0))
      const frame = [crown, support.clone(), sole.clone()].map((p) => p.project(camera).toArray())
      samples.push({
        frame,
        time: intro.time,
        gate: w.breach,
        door: w.door.visible,
        collision: w.gateCollider.on,
        sole: sole.toArray(),
        support: support.toArray(),
        eyes: eyes.toArray(),
        z: g.live.filter((t) => !t.boss).map((t) => t.pos.z),
        debris: intro.fragments.pieces.filter((p) => p.bounce > 0).length,
      })
      if ([3, 7, 9, 10, 11, 12, 13, 16, 19].includes(n))
        selected.push([n, canvas.toDataURL('image/jpeg', 0.97).split(',')[1]])
      n++
    }
    for (let frame = 0; frame <= 380; frame++) {
      play.update(frame === 0 ? 0 : 1 / 30)
      if (
        [
          0, 24, 48, 78, 84, 112, 137, 153, 162, 167, 171, 172, 177, 183, 191, 205, 231, 246, 271, 299, 324,
          344, 372, 380,
        ].includes(frame)
      )
        draw()
    }
    const end = {
      barricades: g.props.filter((p) => !p.house && !p.store && p.col.on).length,
      active: intro.active,
      giant: intro.giant.rig.root.visible,
      hp: g.hero.hp,
      elapsed: g.elapsed,
      live: g.live.length,
      gate: w.breach,
      boxes: w.physics.dynamic.length,
    }
    const tap = (code) => {
      for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code }))
    }
    tap('KeyJ')
    tap('KeyJ')
    play.update(0.05)
    const replay = intro.active && !w.breach
    tap('Enter')
    play.update(0.032)
    const skipped =
      !intro.active &&
      w.breach &&
      g.live.length === 9 &&
      g.live.every((t) => (t.boss ? t.pos.z > 160 : t.pos.z < 149))
    tap('KeyJ')
    tap('KeyJ')
    play.update(0.05)
    tap('KeyJ')
    const cancelled = !intro.active && !g.active && !intro.giant.rig.root.visible && w.breach
    return {
      samples,
      end,
      replay,
      skipped,
      cancelled,
      selected,
      sheet: c.toDataURL('image/jpeg', 0.96).split(',')[1],
    }
  })
  const { samples, end, selected, sheet, ...rest } = summary
  await writeFile('artifacts/breach-board.jpg', Buffer.from(sheet, 'base64'))
  for (const [id, data] of selected)
    await writeFile('artifacts/gate-' + id + '.jpg', Buffer.from(data, 'base64'))
  const report = { samples, end, ...rest, errors }
  await writeFile('artifacts/breach.json', JSON.stringify(report, null, 2))
  console.log(JSON.stringify({ before: samples[10], contact: samples[11], end, ...rest }))
  assert.deepEqual(errors, [])
  assert.ok(samples[3].eyes[1] > 51.2)
  for (const s of samples.slice(4, 8)) {
    for (const point of s.frame)
      assert.ok(
        point.every((n) => Math.abs(n) < 1),
        'Full figure is framed',
      )
  }
  for (const s of samples.slice(4, 13)) {
    assert.ok(
      Math.hypot(...s.support.map((v, i) => v - samples[4].support[i])) < 0.005 &&
        Math.abs(s.support[1] - fieldHeight(s.support[0], s.support[2]) - (60 * 0.061) / 1.8) < 0.18,
      'Support foot stays planted',
    )
  }
  assert.ok(samples[12].sole[2] < 151)
  assert.ok(samples[11].sole[1] > 12)
  assert.ok(samples.every((s) => s.gate === !s.door && s.door === s.collision))
  assert.ok(samples.slice(0, 11).every((s) => !s.gate && s.z.every((z) => z > 159)))
  assert.ok(samples.slice(11).every((s) => s.gate))
  assert.ok(samples[10].sole[2] > 154.63)
  assert.ok(Math.abs(samples[11].sole[2] - 154) < 0.7 && samples[11].sole[1] < 22)
  assert.ok(samples.at(-1).debris > 900)
  assert.ok(samples.at(-1).z.every((z) => z < 146))
  assert.equal(end.barricades, 0)
  assert.ok(
    !end.active && end.giant && end.hp === 100 && end.elapsed > 0 && end.live === 9 && end.boxes === 90,
  )
  assert.ok(rest.replay && rest.skipped && rest.cancelled)
} finally {
  await b.close()
}
