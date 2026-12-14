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
    const { coordinate } = await import('/src/scouts/squad.js')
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

    for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code: 'Enter' }))
    play.update(0.032)
    const { fieldHud } = await import('/src/ui/hunt.js')
    const a = g.hero,
      r = g.repair,
      keys = new Set(['KeyF']),
      boss = g.live.find((t) => t.siege)
    const tests = []
    function check(ok, label) {
      if (!ok)
        throw Error(
          label +
            ' ' +
            JSON.stringify({
              progress: r.progress,
              helpers: r.helpers,
              team: g.team.map((b) => [b.pos.toArray(), b.hp, b.job?.x, b.grounded]),
              player: a.pos.toArray(),
            }),
        )
      tests.push(label)
    }
    const step = (seconds, buttons = keys) => {
      for (let j = 0; j < Math.round(seconds * 30); j++) g.update(1 / 30, buttons, false)
    }
    g.elapsed = 10
    coordinate(g)
    check(g.team.length === 4 && new Set(g.team.map((b) => b.target)).size >= 3, 'flanks assigned')
    g.order = g.live[0]
    coordinate(g)
    check(
      g.team.every((b) => b.target === g.order),
      'focus order',
    )
    g.regroup = 2
    g.order = null
    coordinate(g)
    check(
      g.team.every((b) => !b.target),
      'regroup order',
    )
    g.regroup = 0
    a.pos.copy(r.site)
    r.plan(keys)
    r.update(0.05)
    check(!r.progress && !r.building && !r.ready, 'boss locks repairs')
    g.strike(a, boss, 'left', 2)
    g.strike(a, boss, 'right', 2)
    g.strike(a, boss, 'nape', 100)
    check(boss.live && !r.ready, 'finish must be outside')
    a.pos.set(-9, 0, 182)
    g.strike(a, boss, 'nape', 100)
    check(!boss.live && r.ready, 'outside victory unlocks construction')
    for (const t of g.live) g.strike(a, t, 'nape', 100)
    g.wave = 10
    g.pack.waiting.length = 0
    a.pos.copy(r.site)
    a.vel.setScalar(0)
    for (const [i, b] of g.team.entries()) b.pos.set(-8 + i * 4, 0.1, 174)
    step(8)
    check(!g.win && r.helpers === 4 && r.progress > 0.24, 'four workers return through gate')
    const saved = r.progress
    step(1, new Set())
    check(!r.building && saved === r.progress, 'release saves progress')
    g.hurt(a, 10, a.pos, true)
    step(0.25)
    check(saved === r.progress, 'hit pauses work')
    a.vel.setScalar(0)
    for (const b of g.team) g.hurt(b, 200, a.pos, true)
    step(0.5)
    check(r.helpers === 0 && g.team.every((b) => b.dead), 'fallen crew cannot work')
    const solo = r.progress
    step(2)
    check(Math.abs(r.progress - solo - 0.05) < 0.001, 'solo rate')
    step(10)
    check(
      g.team.every((b) => !b.dead && b.hp === 100 && b.immune > 0),
      'simultaneous protected returns',
    )
    check(
      g.team.every((b, i) => g.team.slice(i + 1).every((c) => b.pos.distanceTo(c.pos) > 0.8)),
      'separate respawn points',
    )
    step(2)
    check(r.helpers === 4, 'crew resumes')
    fieldHud(w, { pos: a.pos, yaw: 0 })
    check(
      document.querySelector('#seal').value > 0.6 && !document.querySelector('#construction').hidden,
      'repair HUD',
    )
    shot('repairs', -0.4, 4, 128, 0, 8, 152, 55)
    const rate = r.progress
    step(1)
    check(Math.abs(r.progress - rate - 0.05) < 0.001, 'full crew doubles rate')
    g.pack.enqueue(2)
    const gate = g.live[0]
    for (const t of g.live) t.stun = 20
    gate.pos.set(0, 0, south)
    gate.marching = false
    g.pack.step(0.05)
    r.plan(keys)
    coordinate(g)
    check(
      g.team.filter((b) => b.target).length === 2 && g.team.filter((b) => b.job).length === 2,
      'two guards hold the worksite',
    )
    for (let i = 0; i < 450; i++) r.update(1 / 30)
    check(r.blocked && !r.sealed && w.breach, 'occupied threshold blocks closure')
    gate.pos.set(0, 0, 132)
    g.pack.waiting.push({ wave: 10, type: 2, rank: 1 })
    for (let j = 0; j < 60; j++) r.update(0.05)
    g.reinforce(0.05)
    check(
      r.sealed && !w.breach && w.gateCollider.on && w.gateCollider.base === 0 && w.door.visible,
      'closed gate collision',
    )
    check(!g.win && g.live.length === 1 && !g.pack.waiting.length, 'outside column cut off')
    const p = r.site.clone()
    for (let j = 0; j < 80; j++) w.physics.move(p, 0, 0, 0.2)
    check(p.z < south, 'physical crossing denied')
    g.pack.enqueue(8)
    check(g.live.length === 1 && !g.pack.waiting.length, 'sealed gate rejects later dispatch')
    g.hurt(a, 200, gate.pos, true)
    step(3.3)
    check(a.hp === 100 && a.pos.z < south, 'post-seal respawn stays in town')
    g.strike(a, gate, 'nape', 100)
    step(8)
    check(g.win && !g.live.length && !g.pack.waiting.length, 'mop-up victory')
    shot('restored-gate', 0, 5, 125, 0, 11, 154, 56)
    g.toggle()
    g.toggle(false, true)
    g.intro.finish(true)
    check(
      w.breach &&
        !w.gateCollider.on &&
        r.active &&
        !r.ready &&
        !r.sealed &&
        !r.progress &&
        g.live.length === 9,
      'restart',
    )
    return { images, tests }
  })
  for (const [key, img] of Object.entries(images))
    await writeFile('artifacts/' + key + '.jpg', Buffer.from(img, 'base64'))
  console.log(JSON.stringify(result))
  assert.deepEqual(errors, [])
  await writeFile('artifacts/rebuild.json', JSON.stringify(result, null, 2))
} finally {
  await b.close()
}
