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
  await page.goto(process.env.GAME_URL || 'http://localhost:5294')
  await page.waitForFunction(() => window.once, null, { timeout: 90000 })
  await page.screenshot({ path: 'artifacts/modes.jpg', quality: 92 })
  const result = await page.evaluate(async () => {
    const { w, play } = world,
      g = w.hunt,
      ph = w.physics
    const { fieldHeight, north } = await import('/src/world/layout.js')
    const { vec } = await import('/src/core/math.js')

    const shots = {}
    function capture(name, from, aim, fov) {
      const c = w.camera,
        save = c.clone()
      w.groundPatches.visible = true
      w.streamLand(from)
      w.sky.position.copy(from)
      c.position.copy(from)
      c.lookAt(aim)
      c.fov = fov
      c.updateProjectionMatrix()
      w.batch.update(from.x, from.y, from.z, 3, false, null)
      w.fx.draw(w.scene, c, false)
      shots[name] = w.fx.renderer.domElement.toDataURL('image/jpeg', 0.92).split(',')[1]
      c.copy(save)
    }
    let gaps = 0,
      min = 0,
      wallTests = 0,
      lowX = 0
    for (let x = -1489; x <= 1489; x += 2) {
      if (Math.abs(x) < 180) continue
      const y = fieldHeight(x, north)
      if (y < min) {
        min = y
        lowX = x
      }
      const step = vec(x, fieldHeight(x, north + 9), north + 9)
      ph.move(step, 0, 0, -18)
      if (
        step.z < north ||
        !ph.nearby(x, north).some((b) => b.top >= 50 && b.base <= y && Math.abs(x - b.x) <= b.a)
      )
        gaps++
      wallTests++
    }
    capture('outer-foundation', vec(lowX - 28, 13, north + 45), vec(lowX, 5, north), 62)
    document.querySelector('#colossus').click()
    play.update(0.02)
    const t = g.live[0],
      l = t.rig.limbs[0],
      p = l.foot.localToWorld(vec(0, -0.031, -0.154))
    const q = p.clone()
    q.y -= 0.87
    ph.move(q, 0, 0, 0)
    const toe = q.distanceTo(p)
    const rayHit = {}
    ph.ray(l.foot.localToWorld(vec(0, -0.031, -0.34)), p, 0.22, rayHit)
    const high = [0, 0, 0, 0],
      reel = [0, 0, 0, 0]
    let minGrip = Infinity,
      launched = false,
      impact = false
    for (let i = 0; i < 480 && t.live; i++) {
      play.update(1 / 30)
      if (g.barrage.gripped) minGrip = Math.min(minGrip, t.pickup.distanceTo(t.hand))
      if (g.barrage.flight) launched = true
      if (g.barrage.impacts) impact = true
      g.team.forEach((b, k) => {
        high[k] = Math.max(high[k], b.pos.y - t.pos.y)
        if (b.gear.active) reel[k] = Math.max(reel[k], b.pos.y - t.pos.y)
      })
      if (i === 86) capture('duel-steam', vec(35, 13, 240), vec(0, 26, 180), 56)
      if (i > 105 && g.events.some((e) => e.part === 'nape') && !shots['duel-nape'])
        capture('duel-nape', t.nape.clone().add(vec(-9, 7, -22)), t.nape, 57)
    }
    const hits = g.events.filter((e) => e.action === 'hit' && e.slot > 0)
    const battle = { high, reel, guard: t.guard, hits, minGrip, launched, impact }
    g.toggle()
    g.toggle(true)
    const boss = g.live[0],
      hero = g.hero
    const at = boss.ankles[1].clone().add(vec(-3.8, -1, 0))
    ph.move(at, 0, 0, 0)
    boss.cool = 20
    hero.pos.copy(at)
    for (let i = 0; i < 27; i++) g.pack.step(1 / 30)
    const ambient = hero.hp
    hero.immune = 0
    boss.ventClock = 2.62
    for (let i = 0; i < 14; i++) g.pack.step(1 / 30)
    const burst = hero.hp
    hero.pos.set(26, 0, 249)
    hero.immune = 0
    for (let i = 0; i < 60; i++) g.pack.step(1 / 30)
    const safe = hero.hp
    const blocked = []
    for (const part of [boss.rig.head, boss.rig.torso, ...boss.rig.limbs.map((l) => l.calf)]) {
      const center = part.localToWorld(
        vec(0, part === boss.rig.torso ? 0.45 : part === boss.rig.head ? 0 : -0.21, 0),
      )
      for (let j = 0; j < 12; j++) {
        const d = vec(Math.cos((j * Math.PI) / 6), 0, Math.sin((j * Math.PI) / 6))
        const scout = center.clone().addScaledVector(d, 17)
        scout.y -= 0.9
        ph.move(scout, -17 * d.x, 0, -17 * d.z)
        if (scout.distanceTo(center) < 2) blocked.push([j, scout.toArray()])
      }
    }
    hero.pos.copy(boss.pos).add(vec(10, 0, 9))
    hero.pos.y = fieldHeight(hero.pos.x, hero.pos.z)
    hero.immune = 0
    hero.hp = 100
    boss.attack = 'stomp'
    boss.wind = 0.01
    boss.struck = false
    boss.victim = hero
    let delay = 0
    for (let i = 0; i < 52; i++) {
      g.pack.step(1 / 30)
      g.advanceShocks(1 / 30)
      if (hero.hp < 100 && !delay) delay = (i + 1) / 30
    }
    return {
      wallTests,
      gaps,
      min,
      lowX,
      toe,
      camera: rayHit.object?.bone === l.foot,
      blocked,
      battle,
      ambient,
      burst,
      safe,
      delay,
      shots,
    }
  })
  for (const [name, data] of Object.entries(result.shots))
    await writeFile('artifacts/' + name + '.jpg', Buffer.from(data, 'base64'))
  delete result.shots
  console.log(JSON.stringify(result), errors)
  assert.equal(result.gaps, 0)
  assert.ok(result.toe > 1.35 && result.camera)
  assert.deepEqual(result.blocked, [])
  assert.ok(result.battle.reel.filter((v) => v > 23).length >= 2)
  assert.ok(result.battle.hits.some((e) => e.part === 'nape'))
  assert.ok(result.battle.launched && result.battle.impact && result.battle.minGrip < 0.5)
  assert.ok(result.ambient < 100 && result.burst < result.ambient && result.safe === result.burst)
  assert.ok(result.delay > 0.73 && result.delay < 1.6)
  assert.deepEqual(errors, [])
  await writeFile('artifacts/duel.json', JSON.stringify(result, null, 2))
} finally {
  await b.close()
}
