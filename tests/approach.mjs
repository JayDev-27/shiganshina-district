import { chromium } from 'playwright'
import { writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
await mkdir('artifacts', { recursive: true })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
const errors = []
try {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } })
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.stack)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.log(m.text().slice(0, 1200))
    }
  })
  await p.addInitScript(() => {
    localStorage.setItem('district-845', JSON.stringify({ quality: 2 }))
    const native = requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (fn) => {
      if (window.world && fn.name === 'frame') {
        window.renderOnce = fn
        return 0
      }
      return native(fn)
    }
  })
  await p.goto(process.env.GAME_URL || 'http://localhost:5173')
  await p.waitForFunction(() => window.renderOnce, null, { timeout: 60000 })
  const { cases, jpg } = await p.evaluate(() => {
    const { w, play } = world,
      g = w.hunt,
      { camera, fx } = w
    document.querySelector('#hunt').click()
    const event = (code, up = false) =>
      window.dispatchEvent(new KeyboardEvent(up ? 'keyup' : 'keydown', { code }))
    const tap = (code) => {
      event(code)
      event(code, true)
    }
    const cases = []
    const sheet = document.createElement('canvas')
    sheet.width = 1920
    sheet.height = 1080
    const c = sheet.getContext('2d')
    const capture = (n) => {
      const p = camera.position
      w.sky.position.copy(p)
      w.batch.update(p.x, p.y, p.z, 3, true, camera)
      fx.draw(w.scene, camera, false)
      c.drawImage(fx.renderer.domElement, (n % 4) * 480, Math.floor(n / 4) * 270, 480, 270)
    }
    const f = g.hero
    for (const [j, hz] of [60, 60, 30, 30, 120, 120].entries()) {
      if (j) {
        tap('KeyJ')
        tap('KeyJ')
      }
      tap('Enter')
      const left = j % 2 === 0,
        side = left ? 'KeyQ' : 'KeyE',
        dt = 1 / hz
      for (let i = 0; i < hz * 0.32; i++) play.update(dt)
      tap('Tab')
      for (let i = 0; i < hz * 0.34; i++) play.update(dt)
      event(side)
      const t = g.lock
      let hitAt = 0,
        speed = 0,
        highest = 0,
        passing = 0,
        peak = 0,
        maxRoll = 0,
        angle = 0
      let sampled = 0
      const trace = []
      for (let i = 0; i < 2.8 * hz; i++) {
        const old = camera.quaternion.clone()
        play.update(dt)
        const z = f.pos.z - t.nape.z
        const d = f.pos.distanceTo(t.nape)
        peak = Math.max(peak, f.vel.length())
        highest = Math.max(highest, f.pos.y)
        angle = Math.max(angle, old.angleTo(camera.quaternion))
        maxRoll = Math.max(maxRoll, Math.abs(f.tilt))
        if (!hitAt) {
          if (z < 0)
            passing = left ? Math.max(passing, f.pos.x - t.pos.x) : Math.min(passing, f.pos.x - t.pos.x)
          if (z > 0.21 && d < 2) {
            speed = f.vel.clone().sub(t.vel).length()
            hitAt = (i + 1) * dt
            window.dispatchEvent(new MouseEvent('mousedown', { button: 0 }))
            window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }))
            event(side, true)
          }
        }
        if (!j && i % 3 === 0)
          trace.push(
            [i, f.pos.x, f.pos.y, z, d, f.vel.length(), f.tilt, old.angleTo(camera.quaternion), g.kills].map(
              (x) => +x.toFixed(2),
            ),
          )
        if (
          !j &&
          sampled < 16 &&
          ((sampled < 9 && (i * dt >= 0.24 + 0.082 * sampled || hitAt)) ||
            (sampled >= 9 && hitAt && i * dt >= hitAt + 0.057 * (sampled - 9)))
        )
          capture(sampled++)
        if (hitAt && i * dt > hitAt + 0.58) break
      }
      event(side, true)
      cases.push({ hz, side, hitAt, passing, speed, peak, highest, angle, maxRoll, kills: g.kills, trace })
    }
    return { cases, jpg: sheet.toDataURL('image/jpeg', 0.95).split(',')[1] }
  })
  await writeFile('artifacts/approach.jpg', Buffer.from(jpg, 'base64'))
  await writeFile('artifacts/approach.json', JSON.stringify(cases, null, 2))
  for (const r of cases) console.log(r.hz, r.side, r.kills, r.hitAt, r.speed, r.peak, r.passing, r.angle)
  for (const r of cases) {
    assert.equal(r.kills, 1)
    assert.ok(r.highest > 1.2)
    assert.ok(r.hitAt > 0 && r.hitAt < 2.8)
    assert.ok(r.angle * r.hz < 8.21)
    assert.ok(r.speed > 13)
    assert.ok(r.side === 'KeyQ' ? r.passing > 1 : r.passing < -1)
  }
  const release = await p.evaluate(() => {
    const { play, w } = world,
      a = w.hunt.hero
    function key(code, up = false) {
      window.dispatchEvent(new KeyboardEvent(up ? 'keyup' : 'keydown', { code }))
    }
    function mouse(button, up = false) {
      window.dispatchEvent(new MouseEvent(up ? 'mouseup' : 'mousedown', { button }))
    }
    function tick(n) {
      for (let k = 0; k < n; k++) play.update(1 / 60)
    }
    // Reset to the gate heading, then try free steering without a target lock.
    for (let j = 0; j < 3; j++) {
      key('KeyJ')
      key('KeyJ', true)
    }
    a.pos.set(0, 0, 104)
    a.vel.setScalar(0)
    mouse(0)
    window.dispatchEvent(new MouseEvent('mousemove', { movementY: Math.round((0.01 - 0.55) / 0.0021) }))
    mouse(0, true)
    tick(30)
    mouse(2)
    const anchored = a.gear.active,
      pitch = play.s.pitch
    tick(24)
    key('KeyA')
    tick(41)
    key('KeyA', true)
    const height = a.pos.y,
      before = a.vel.length(),
      lateral = a.pos.x
    mouse(2, true)
    const launch = a.vel.toArray()
    tick(1)
    return {
      anchored,
      pitch,
      height,
      before,
      lateral,
      launch,
      after: a.vel.length(),
      released: !a.gear.active,
      gas: a.gear.gas,
    }
  })
  console.log('Gate release', release)
  await writeFile('artifacts/release.json', JSON.stringify(release, null, 2))
  assert.ok(release.anchored && release.released)
  assert.ok(release.height > 0.7 && Math.abs(release.lateral) > 0.5)
  assert.ok(release.before > 10 && release.after > 0.92 * release.before)
  // Exterior inspection from the south road. The staged camera shows the
  // actual spawn, scale and gate in one frame without moving the boss.
  const views = await p.evaluate(() => {
    const { w } = world,
      { hunt: g, camera, fx } = w
    const V = (...args) => new camera.position.constructor(...args)
    g.toggle()
    g.hero.pos.set(0, 0, 216)
    g.wave = 10
    g.pack.spawn(10, true)
    const b = g.live.find((t) => t.boss)
    if (!b || b.pos.z < 155) throw Error('Missing exterior giant')
    camera.position.set(0, 7, 214)
    for (let k = 0; k < 48; k++) {
      g.pack.step(1 / 60)
      g.effects.update(1 / 60)
    }
    fx.quality(4, w.sun)
    const p = camera.position
    const result = []
    for (const [dx, dy, dz, targetY, fov] of [
      [-0.43, 0.19, 0.94, 0.48, 59],
      [0.18, 0.69, 0.52, 0.827, 44],
      [-0.19, 0.08, 1.06, 0.43, 53],
    ]) {
      p.copy(b.pos).addScaledVector(V(dx, dy, dz), b.h)
      camera.lookAt(b.pos.clone().add(V(0, b.h * targetY, 0)))
      camera.fov = fov
      camera.updateProjectionMatrix()
      g.effects.update(0)
      w.groundPatches.visible = true
      w.streamLand(p)
      w.sky.position.copy(p)
      w.batch.update(p.x, p.y, p.z, 4, true, camera)
      fx.draw(w.scene, camera, false)
      result.push(fx.renderer.domElement.toDataURL('image/jpeg', 0.969).split(',')[1])
    }
    return result
  })
  for (const [i, result] of views.entries())
    await writeFile('artifacts/behemoth-' + i + '.jpg', Buffer.from(result, 'base64'))
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
