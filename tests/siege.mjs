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
  const { images, ...result } = await page.evaluate(async () => {
    const { w, play } = world,
      g = w.hunt,
      { camera, fx } = w
    const { south, fieldHeight } = await import('/src/world/layout.js')
    const { squad, timers } = await import('/src/scouts/squad.js')
    const images = {}
    function shot(key, x, y, z, u, v, d, fov) {
      const p = camera.position.set(x, y, z)
      camera.lookAt(u, v, d)
      camera.fov = fov
      camera.updateProjectionMatrix()
      w.sky.position.copy(p)
      w.groundPatches.visible = true
      w.streamLand(p)
      w.batch.update(x, y, z, 3, true, camera)
      fx.draw(w.scene, camera, false)
      images[key] = fx.renderer.domElement.toDataURL('image/jpeg', 0.96).split(',')[1]
    }
    document.querySelector('#hunt').click()
    play.update(0.05)
    shot('gatehouse', -2, 4, 119, 0, 14, 154, 48)
    for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code: 'Enter' }))
    play.update(0.032)
    const boss = g.live.find((t) => t.boss)
    const a = g.hero,
      b = g.team[0],
      rocks = g.barrage
    const same = boss.root === g.intro.giant.rig.root && boss.root.visible
    const stores = () => g.props.filter((p) => p.store && p.col.on).length
    g.hurt(b, 200, a.pos, true)
    g.hurt(a, 30, b.pos, true)
    // Isolate bombardment, stagger and return timing from the street fight.
    for (const t of g.live)
      if (!t.boss) {
        t.stun = 120
        t.pos.set(29 + t.id * 2, 0, 93)
      }
    a.pos.set(0, 0, 93)
    a.vel.setScalar(0)
    let maxSlip = 0,
      contact = Infinity,
      held = 0,
      low = Infinity,
      down = null,
      restored = false
    const house = w.houses.find((h) => h.type === 'Garrison')
    const [cell, span] = [...house.structure.spans][0]
    const prior = cell.matrices[span.offset + 13]
    const origin = boss.ankles.map((v) => v.clone())
    const trace = [],
      impacts = [],
      vitals = []
    const dt = 1 / 30
    for (let i = 0; i < 820; i++) {
      const shots = rocks.shots,
        count = rocks.impacts
      g.elapsed += dt
      timers(a, dt)
      g.pack.step(dt)
      g.effects.update(dt)
      rocks.update(dt)
      squad(g, b, 0, dt)
      if ([149, 239, 341, 370].includes(i)) vitals.push([Math.round(a.hp), !!b.dead, b.hp, b.root.visible])
      if (i === 90) shot('stance', 17, 7, 234, -11, 25, 179, 59)
      if (boss.wind > 0.31 && boss.wind < 0.34) {
        contact = Math.min(contact, boss.pickup.distanceTo(boss.hand))
        low = Math.min(low, boss.eyes.y)
        if (!images.pickup) shot('pickup', -68, 10, 196, -20, 13, 175, 53)
      }
      if (rocks.gripped) {
        if (rocks.selected.col.on || rocks.selected.shade.visible || rocks.selected.visible)
          throw Error('duplicate carried rock')
        held = Math.max(held, boss.hand.distanceTo(rocks.rock.position))
        if (boss.wind > 0.62 && !images.cast) shot('cast', -72, 30, 200, -19, 36, 178, 65)
      }
      if (shots !== rocks.shots) {
        const { start, point, when } = rocks.flight
        trace.push({ start: start.toArray(), point: point.toArray(), when })
      }
      if (rocks.shots === 1 && rocks.flight && Math.abs(rocks.flight.time - 1.05) < 0.017)
        shot('arc', 46, 34, 119, -13, 54, 155, 61)
      if (rocks.shots === 1 && rocks.flight && Math.abs(rocks.flight.when - rocks.flight.time - 0.48) < 0.017)
        shot('warning', -2, 9, 112, 15, 11, 126, 65)
      if (rocks.impacts > count) impacts.push({ hp: a.hp, stores: stores(), at: rocks.last.toArray() })
      const fall = rocks.falls[0]
      if (fall && !down)
        down = {
          type: fall.house.type,
          count: fall.mesh.count,
          collapsed:
            house.destroyed &&
            house.structure.colliders.every((b) => !b.on) &&
            cell.matrices[span.offset + 13] === -2000,
        }
      if (fall && fall.age > 0.68 && !images.impact) shot('impact', -2, 9, 112, 15, 7, 126, 61)
      if (fall?.settled && !images.rubble) shot('rubble', 1, 9, 115, 15, 2, 126, 61)
      // Stop on the second impact, before the faster boss begins another pickup.
      if (rocks.impacts === 2 && !boss.wind) break
      for (let j = 0; j < 2; j++) maxSlip = Math.max(maxSlip, boss.ankles[j].distanceTo(origin[j]))
    }
    const returned = b.root.visible && !b.dead && b.hp > 0
    const before = rocks.shots
    boss.cool = 0
    for (let i = 0; i < 19; i++) g.pack.step(dt)
    if (boss.attack !== 'cast' || !boss.wind || rocks.gripped) throw Error('Expected reach before pickup')
    g.strike(a, boss, 'left', 2)
    for (let i = 0; i < 80; i++) {
      g.pack.step(dt)
      rocks.update(dt)
    }
    const stopped = before === rocks.shots && !rocks.rock.visible && !boss.wind
    // Check every pickup location and a mid-lift interruption.
    const contacts = []
    const { castPose } = await import('/src/titans/gate-pose.js')
    boss.legs.fill(0)
    boss.stun = boss.blind = 0
    boss.attack = 'cast'
    boss.struck = false
    boss.wind = 0.319
    boss.rig.kneel = 0
    for (const m of rocks.pile) {
      boss.pickup = m.position.clone()
      boss.rig.pose(boss, dt, camera)
      castPose(boss)
      contacts.push(boss.hand.distanceTo(m.position))
    }
    boss.pickup = rocks.pick()
    boss.wind = 0.48
    g.pack.step(dt)
    const carrying = rocks.gripped && rocks.rock.visible
    boss.stun = 4
    for (let j = 0; j < 100; j++) {
      g.pack.step(dt)
      rocks.update(dt)
    }
    const dropped =
      carrying && !rocks.gripped && !rocks.rock.visible && !rocks.flight && rocks.shots === before
    g.pack.enqueue(10)
    const unique = !g.pack.waiting.some((x) => x.type === 4) && g.live.filter((t) => t.boss).length === 1
    const settled = rocks.falls[0]?.settled
    g.toggle()
    restored =
      !house.destroyed &&
      house.structure.colliders.every((b) => b.on) &&
      cell.matrices[span.offset + 13] === prior &&
      !rocks.falls.length
    const cleared =
      rocks.pile.every((m) => !m.visible && !m.col.on) &&
      !rocks.warning.visible &&
      !rocks.rock.visible &&
      !rocks.scar.count &&
      !boss.root.visible
    return {
      images,
      contacts,
      dropped,
      low,
      contact,
      held,
      down,
      restored,
      settled,
      same,
      trace,
      impacts,
      maxSlip,
      stopped,
      returned,
      vitals,
      unique,
      cleared,
    }
  })
  for (const [key, img] of Object.entries(images))
    await writeFile('artifacts/' + key + '.jpg', Buffer.from(img, 'base64'))
  await writeFile('artifacts/siege.json', JSON.stringify(result, null, 2))
  console.log(JSON.stringify(result))
  assert.deepEqual(errors, [])
  assert.ok(result.same && result.unique && result.stopped && result.cleared)
  assert.ok(result.maxSlip < 0.005)
  assert.deepEqual(result.vitals, [
    [70, true, 0, false],
    [76, true, 0, false],
    [86, true, 0, false],
    [89, false, 100, true],
  ])
  assert.ok(result.returned)
  assert.ok(result.trace.length >= 2 && result.trace.every((t) => t.when > 3 && t.point[2] < 146))
  assert.ok(result.dropped && result.contacts.every((d) => d < 0.2))
  assert.ok(result.contact < 0.2 && result.held < 0.001 && result.low < 35)
  assert.ok(result.down?.collapsed && result.down.count > 200 && result.restored && result.settled)
  assert.ok(result.impacts[1].hp < 100)
} finally {
  await b.close()
}
