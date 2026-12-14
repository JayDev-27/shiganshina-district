// Real-time play session. stdin accepts tactics and individual key presses.
// Page evaluation only observes state. All actions use browser input devices.
import { chromium } from 'playwright'
import { createInterface } from 'node:readline'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const path = 'artifacts/run'
await mkdir(path, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling'],
})
const errors = [],
  inputs = [],
  samples = [],
  events = [],
  commands = []
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e.message)
})
page.on('console', (e) => {
  if (e.type() === 'error') errors.push(e.text())
})
const kb = page.keyboard,
  held = new Set(),
  lines = createInterface({ input: process.stdin })
lines.on('line', (l) => commands.push(...l.trim().split(/\s+/)))
let tactic = 'hold',
  now = 0,
  wave = 0,
  last = 0,
  lastClick = -2,
  lastHook = -2,
  lastTab = -2,
  lastAbility = -2,
  previous,
  quit = false
const capture = async (name) => page.screenshot({ path: path + '/' + name + '.jpg', quality: 85 })
async function key(k, down) {
  if (held.has(k) === down) return
  inputs.push([now, down ? '+' : '-', k])
  if (down) {
    await kb.down(k)
    held.add(k)
  } else {
    await kb.up(k)
    held.delete(k)
  }
}
async function tap(k) {
  inputs.push([now, 'press', k])
  await kb.press(k)
}
async function slash() {
  lastClick = now
  inputs.push([now, 'click'])
  await page.mouse.click(638, 363)
}
async function observe() {
  return page.evaluate((n) => {
    const { w, play } = window.world,
      g = w.hunt,
      a = g.hero,
      h = a.gear,
      t = g.lock
    const actor = (b) => ({
      name: b.style.name,
      hp: Math.round(b.hp),
      dead: !!b.dead,
      held: b.held?.id,
      job: b.work,
      record: b.record,
      hook: b.gear.active,
    })
    const foes = g.live
      .map((b) => ({
        id: b.id,
        w: b.wave,
        dist: b.pos.distanceTo(a.pos),
        pos: b.pos.toArray(),
        nape: b.nape.toArray(),
        legs: b.legs,
        guard: b.guard,
        boss: b.siege,
      }))
      .sort((a, b) => a.dist - b.dist)
    return {
      time: +g.elapsed.toFixed(3),
      wave: g.wave,
      kills: g.kills,
      points: g.points,
      win: g.win,
      active: g.active,
      hero: actor(a),
      squad: g.team.map(actor),
      pos: a.pos.toArray(),
      velocity: a.vel.toArray(),
      yaw: play.s.yaw,
      boss: foes.find((b) => b.boss),
      near: foes[0],
      count: foes.length,
      waiting: g.pack.waiting.length,
      lock: foes.find((b) => b.id === t?.id),
      order: g.order?.id,
      aim: t?.footLock,
      legRange: t?.ankles.map((q) => Math.hypot(q.x - a.pos.x, q.y - a.pos.y - 1.13, q.z - a.pos.z)),
      reach: t?.window,
      gas: h.gas,
      wear: h.wear,
      reload: h.reload,
      hooks: h.hooks.map((k) => (k.on ? (k.b.owner?.id ?? -1) : null)),
      cool: a.cool,
      special: g.special,
      gate: g.repair.site.toArray(),
      ready: g.repair.ready,
      build: g.repair.progress,
      helpers: g.repair.helpers,
      sealed: g.repair.sealed,
      nearGate: g.repair.near,
      danger: g.barrage.flight?.point.distanceTo(a.pos),
      events: g.events.slice(n),
    }
  }, events.length)
}
const tactics = [
  'hold',
  'advance',
  'pursue',
  'fight',
  'boss',
  'gate',
  'repair',
  'station',
  'back',
  'left',
  'right',
  'move',
  'glide',
  'defend',
]
function status(s) {
  const t = s.lock || s.near
  console.log(
    now,
    tactic,
    'W' + s.wave,
    'K' + s.kills,
    s.count + '+' + s.waiting,
    s.pos.map(Math.round).join(','),
    'HP' + s.hero.hp,
    'gas' + Math.round(s.gas),
    s.hero.held != null ? 'HELD' : '',
    t
      ? (s.lock ? 'L' : 'N') +
          t.id +
          '@' +
          t.pos.map(Math.round).join(',') +
          ' d' +
          Math.round(t.dist) +
          ' G' +
          Math.round(t.guard)
      : '-',
    s.hooks.join('/'),
    s.boss
      ? 'legs ' + s.boss.legs.map(Math.ceil) + ' boss ' + Math.ceil(s.boss.guard)
      : 'gate ' + Math.floor(s.build * 100) + '% ' + s.helpers,
    s.squad.map((b) => b.hp + '(' + b.record.kills + ')').join(' '),
  )
}
try {
  await page.goto(process.env.GAME_URL || 'http://localhost:5294')
  await page.waitForSelector('#hunt:visible', { timeout: 90000 })
  await kb.press('3')
  await page.click('#hunt')
  await kb.press('Enter')
  await page.waitForFunction(() => window.world?.w.hunt.elapsed > 0)
  const started = Date.now()
  while (!quit) {
    const s = await observe()
    now = s.time
    if (now < last || !s.active || errors.length) throw Error('Session interrupted ' + errors.join())
    const next = s.events
    events.push(...next)
    delete s.events
    for (const e of next)
      if (!['hit', 'kill'].includes(e.action) || e.type === 4 || (e.slot === 0 && e.action === 'kill'))
        console.log(e.time, e.action, e.scout, e.saved ?? '', e.part ?? '')
    if (s.wave !== wave) {
      wave = s.wave
      await capture('wave-' + wave)
    }
    if (next.some((e) => e.action === 'rescue' && e.saved === 0)) await capture('rescue')
    if (s.build > 0.5 && previous?.build <= 0.5) await capture('repairs')
    if (now - last >= 2 || s.win || commands.length) {
      samples.push(s)
      status(s)
      last = now
      await writeFile(
        path + '/session.json',
        JSON.stringify({ seconds: (Date.now() - started) / 1000, samples, events, inputs, errors }),
      )
    }
    if (s.win) {
      await capture('victory')
      break
    }
    while (commands.length) {
      const cmd = commands.shift()
      if (tactics.includes(cmd)) {
        tactic = cmd
        inputs.push([now, 'tactic', cmd])
      } else if (cmd === 'quit') quit = true
      else if (cmd === 'click') await slash()
      else if (cmd === 'shot') await capture('view')
      else if (cmd === 'info') console.log(JSON.stringify(s))
      else if (cmd) await tap(cmd)
    }
    const down = new Set()
    const walk = (dx, dz, threshold = 1.2) => {
      const ahead = dx * Math.sin(s.yaw) - dz * Math.cos(s.yaw),
        across = dx * Math.cos(s.yaw) + dz * Math.sin(s.yaw)
      if (Math.abs(ahead) > threshold) down.add(ahead > 0 ? 'w' : 's')
      if (Math.abs(across) > threshold) down.add(across > 0 ? 'd' : 'a')
    }
    const goal = tactic === 'boss' ? s.boss : s.near
    if (!s.hero.dead && s.hero.held == null) {
      if (tactic === 'gate' || tactic === 'repair') {
        if (s.lock) await tap('Tab')
        const dx = s.gate[0] - s.pos[0],
          dz = s.gate[2] - s.pos[2]
        walk(dx, dz)
        if (tactic === 'repair' && s.nearGate) down.add('f')
      }
      if (tactic === 'advance') walk(s.gate[0] - s.pos[0], Math.max(12, s.gate[2] - s.pos[2]))
      if (tactic === 'move') down.add('w')
      if (tactic === 'back') down.add('s')
      if (tactic === 'left') down.add('a')
      if (tactic === 'right') down.add('d')
      if (tactic === 'glide') {
        down.add('Space')
        down.add('w')
      }
      const attack = ['fight', 'boss', 'pursue', 'defend'].includes(tactic)
      if (attack && goal) {
        const t = s.lock
        if (!t && goal.dist < 52 && now - lastTab > 0.36) {
          await tap('Tab')
          lastTab = now
        }
        if (tactic === 'boss' && t && !t.boss && goal.dist < s.near.dist + 1 && now - lastTab > 1) {
          await tap('Tab')
          lastTab = now
        }
        if (tactic === 'pursue' || tactic === 'boss' || (tactic === 'defend' && goal.dist < 24)) {
          if (!t || t.dist > 35 || s.gas < 5 || (!s.hero.hook && t.dist > 9))
            walk(goal.pos[0] - s.pos[0], goal.pos[2] - s.pos[2])
          if (t && t.dist < 59 && s.gas > (s.hero.hook ? 1 : 23)) {
            const hooked = s.hooks.includes(t.id)
            if (hooked || now - lastHook > 0.45) {
              down.add('q')
              down.add('e')
              if (!held.has('q')) lastHook = now
            }
            if (held.has('q') && !hooked && now - lastHook > 0.22) {
              down.delete('q')
              down.delete('e')
            }
          }
        }
        if (t) {
          const legs = t.boss && !t.legs.every(Boolean)
          if (
            !s.reload &&
            s.cool < 0.1 &&
            now - lastClick > 0.29 &&
            (s.reach > 0 ||
              (legs && s.legRange.some((d, i) => !t.legs[i] && d < 5.35)) ||
              (!legs &&
                Math.hypot(t.nape[0] - s.pos[0], t.nape[1] - s.pos[1] - 1.1, t.nape[2] - s.pos[2]) < 1.85))
          )
            await slash()
          if (t.boss && !legs && s.pos[2] > s.gate[2] + 13 && s.special === 0 && now - lastAbility > 1) {
            await tap('x')
            lastAbility = now
          }
        }
      }
      if (tactic === 'station') down.add('f')
      if (Math.min(...s.wear) < 25 && !s.reload) await tap('r')
    }
    for (const k of [...held]) if (!down.has(k)) await key(k, false)
    for (const k of down) await key(k, true)
    previous = s
    await page.waitForTimeout(74)
  }
  if (!quit) {
    const log = { seconds: (Date.now() - started) / 1000, samples, events, inputs, errors }
    await writeFile(path + '/session.json', JSON.stringify(log))
    const final = samples.at(-1)
    assert.equal(final.wave, 10)
    assert.ok(final.sealed && final.win)
    assert.equal(final.kills, 80)
    assert.equal(events.filter((e) => e.action === 'kill').length, 80)
    assert.ok(events.some((e) => e.action === 'rescue' && e.saved === 0 && e.slot > 0))
    assert.ok(final.squad.every((b) => b.record.kills && b.record.work))
    assert.deepEqual(errors, [])
    console.log('PASS')
  }
} finally {
  lines.close()
  await browser.close()
}
