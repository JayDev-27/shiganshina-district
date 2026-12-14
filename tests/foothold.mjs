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
    const { fieldHeight } = await import('/src/world/layout.js')
    const { vec } = await import('/src/core/math.js')
    const { fieldHud } = await import('/src/ui/hunt.js')
    const images = {},
      runs = []
    const f = g.footfalls,
      tracks = w.tracks
    const west = g.props.find((p) => p.house && p.pos.x < 0)
    const east = g.props.find((p) => p.house && p.pos.x > 0)
    const trunk = f.wood.find((b) => b.tag === 'tree' && Math.abs(b.x + 11) < 1 && Math.abs(b.z - 177) < 1)
    const rails = () => w.rails.filter((b) => !b.on).length
    const spans = w.rails.flatMap((b) =>
      Array.from(b.spans, ([cell, { offset, length }]) => cell.matrices.subarray(offset, offset + length)),
    )
    const original = spans.map((a) => a.slice())
    function check(ok, name) {
      if (!ok) throw Error(name)
    }
    function shot(key, from, aim, fov) {
      const original = camera.clone(),
        update = play.update
      camera.position.copy(from)
      camera.lookAt(aim)
      camera.fov = fov
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      w.batch.update(from.x, from.y, from.z, 3, true, camera)
      // Render the full scene including LOD sweeps without advancing the simulation.
      play.update = () => false
      window.once(performance.now())
      images[key] = fx.renderer.domElement.toDataURL('image/jpeg', 0.94).split(',')[1]
      play.update = update
      camera.copy(original)
    }
    function clean() {
      g.toggle()
      check(!west.col.on && !east.col.on && !west.root.visible && !east.root.visible, 'quest props disabled')
      check(
        !f.falls.length && !f.timber.count && !f.broken.length && trunk.on && !rails(),
        'trees and debris reset',
      )
      check(!tracks.count && !tracks.pressed.some(Boolean), 'no stale prints')
      check(
        spans.every((a, i) => a.every((n, j) => n === original[i][j])),
        'rail matrices restored',
      )
    }
    document.querySelector('#hunt').click()
    for (const [step, skip] of [
      [1 / 30, 13],
      [1 / 60, 9.2],
      [1 / 20, 0],
      [1 / 20, 13],
      [1 / 60, 13],
    ]) {
      if (!g.active) g.toggle(false, true)
      const intro = g.intro
      check(intro.active && west.col.on && east.col.on, 'outposts intact before sidestep')
      let started = null,
        slip = 0,
        prev = null,
        hook = false
      while (intro.active && intro.time < skip) {
        if (!hook && intro.time > 8.1 && west.col.on) {
          g.hero.pos.set(-17, 0, 162)
          hook = g.hero.gear.attach(0, west.pos.clone().add(vec(0, 3, 0)), west.col)
        }
        play.update(step)
        if (!west.col.on && started === null) {
          started = intro.time
          check(!g.hero.gear.hooks[0].on, 'destroyed anchor released')
        }
        const feet = intro.giant.rig.limbs.map((l) => l.foot.getWorldPosition(vec()))
        if (prev && intro.time > 8.2)
          slip = Math.max(slip, Math.min(...feet.map((p, i) => p.distanceTo(prev[i]))))
        prev = feet
        if (!runs.length && started && intro.time - started >= 0.23 && !images['west-impact'])
          shot('west-impact', vec(-24, 3, 162), vec(-17, 1.6, 172), 52)
      }
      if (intro.active) intro.finish(true)
      for (let i = 0; i < 60; i++) f.update(1 / 30)
      const boss = g.live.find((t) => t.siege)
      check(boss?.guard === 280, 'health on spawn')
      check(
        !west.col.on && !west.root.visible && east.root.visible && east.col.on,
        'only contacted house breaks',
      )
      check(f.falls.length === 1 && f.falls[0].settled, 'one settled building')
      check(!trunk.on && rails() > 0, 'tree and fence crushed')
      check(w.physics.ground(-17, 171, 10) === fieldHeight(-17, 171), 'no invisible rooftop')
      check(tracks.contains(-17, 171) && !tracks.contains(17, 167), 'soil damage stays local')
      check(
        boss.boxes.slice(2, 4).every((b) => b.parts.every((p) => tracks.contains(p.pos.x, p.pos.z))),
        'both footprints cover toes',
      )
      if (!runs.length) {
        check(hook && started > 8 && slip < 0.005, 'sidestep maintains support')
        shot('west-after', vec(-17, 2.3, 162.5), vec(-17, 1.55, 172), 57)
        shot('west-overview', vec(-35, 19, 161), vec(-13, 1, 174), 54)
      }
      g.hero.pos.set(-11, 0, 166)
      fieldHud(w, play.s)
      check(document.querySelector('#wave').textContent.includes('280/280'), 'boss HUD')
      g.strike(g.hero, boss, 'nape', 2)
      check(boss.guard === 280, 'armor intact')
      for (const part of ['left', 'right']) g.strike(g.hero, boss, part, 2)
      g.strike(g.hero, boss, 'nape', 1, 34)
      check(boss.guard > 0 && boss.guard < 280, 'damage persists')
      g.strike(g.hero, boss, 'nape', 100)
      check(!boss.live && g.repair.ready && boss.guard === 0, 'outside kill unlocks repair')
      for (let i = 0; i < 65; i++) g.pack.step(1 / 30)
      check(!west.col.on && !trunk.on && f.falls.length === 1, 'ruins stay after boss death')
      fieldHud(w, play.s)
      check(!document.querySelector('#wave').textContent.includes(' HP'), 'no stale boss HUD')
      // Probe the actual capsule and cable queries after the body has dissolved.
      let paths = 0
      for (const site of [west.col, trunk]) {
        for (let i = 0; i < 24; i++) {
          const a = (i * Math.PI) / 12,
            dx = 4.2 * Math.cos(a),
            dz = 4.2 * Math.sin(a)
          const start = vec(site.x - dx, 0, site.z - dz)
          start.y = fieldHeight(start.x, start.z)
          const end = vec(site.x + dx, 0, site.z + dz)
          end.y = fieldHeight(end.x, end.z)
          const scout = start.clone()
          w.physics.move(scout, 2 * dx, end.y - start.y, 2 * dz)
          check(Math.hypot(scout.x - end.x, scout.z - end.z) < 0.01, 'blocked rubble path ' + i)
          start.y += 1.1
          end.y += 1.1
          check(w.physics.ray(start, end, 0.03) >= start.distanceTo(end) - 0.01, 'invisible anchor ' + i)
          paths++
        }
      }
      if (!runs.length) shot('west-cleared', vec(-21, 11, 164), vec(-14, 0, 176), 64)
      runs.push({
        step,
        skip,
        started,
        slip,
        rails: rails(),
        pieces: f.falls[0].mesh.count,
        tracks: tracks.count,
        paths,
        guard: boss.maxGuard,
      })
      clean()
    }
    g.toggle(false, true)
    play.update(0.05)
    clean()
    g.toggle(true)
    const duel = g.live[0]
    check(duel.guard === 280 && west.col.on && east.col.on, 'duel protects untouched homes')
    for (let j = 0; j < 90; j++) play.update(1 / 30)
    clean()
    return { images, runs }
  })
  console.log(JSON.stringify(result))
  assert.deepEqual(errors, [])
  for (const [name, data] of Object.entries(images))
    await writeFile('artifacts/' + name + '.jpg', Buffer.from(data, 'base64'))
  await writeFile('artifacts/foothold.json', JSON.stringify(result, null, 2))
} finally {
  await b.close()
}
