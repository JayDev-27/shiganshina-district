import { returnDelay } from '../scouts/squad.js'
import { south } from '../world/layout.js'
import { contact } from '../combat/rules.js'
import { roster } from '../scouts/roster.js'
import { names } from '../titans/pack.js'
import { openNape } from '../combat/rules.js'
import { vec, sin, cos, PI, clamp } from '../core/math.js'
const $ = (s) => document.querySelector(s)
export function enlist(w) {
  const draw = (id) => {
    const a = roster[id]
    w.hunt.select(id)
    for (const b of $('#cadets').children) b.setAttribute('aria-pressed', String(+b.dataset.id === id))
    $('#officer').textContent = a.name
    $('#rank').textContent = a.role + '   /   ' + a.special
    $('#ability').textContent = a.hint
    $('#numbers').textContent =
      'Gas ' +
      a.gas +
      '    ·    Agility ' +
      Math.round(a.speed * 100) +
      '    ·    Power ' +
      Math.round(a.damage * 100)
    w.avatar.root.rotation.y = 0.3
    w.fx.renderer.shadowMap.needsUpdate = true
  }
  for (const a of roster) {
    const b = document.createElement('button')
    b.dataset.id = a.id
    b.textContent = a.name.split(' ').at(-1)
    b.title = a.id + 1 + ' · ' + a.role
    b.onclick = () => draw(a.id)
    $('#cadets').append(b)
  }
  window.addEventListener('keydown', (e) => {
    if (!w.hunt?.ui.started && !$('#panel').open && /^Digit[1-6]$/.test(e.code) && w.hunt)
      draw(+e.code.at(-1) - 1)
  })
  return draw
}
export function minimap(w, ctx) {
  const g = w.hunt
  for (const { pos } of g.supplies) {
    ctx.fillStyle = '#91ffcd'
    ctx.fillRect(pos.x - 2, pos.z - 5, 4, 10)
    ctx.fillRect(pos.x - 5, pos.z - 2, 10, 4)
  }
  if (g.active)
    for (const a of [...g.team, ...g.live]) {
      ctx.fillStyle = a.gear ? '#7ad4ff' : '#ff7653'
      ctx.beginPath()
      ctx.arc(a.pos.x, a.pos.z, 3.8, 0, PI * 2)
      ctx.fill()
    }
}
export function fieldHud(w, s) {
  const g = w.hunt,
    a = g.hero,
    h = a.gear,
    c = $('#radar'),
    ctx = c.getContext('2d'),
    W = innerWidth,
    H = innerHeight
  const mobile = document.body.classList.contains('touch')
  const inHunt = g.active
  $('#hud').classList.toggle('hunting', inHunt)
  $('#readout').hidden = $('#mission').hidden = !inHunt
  $('#wound').style.opacity = clamp(1 - a.hp / 45, 0, 1)
  const help = $('#cue')
  help.textContent = a.dead
    ? 'Fallen   ·   Returning to supplies'
    : a.held
      ? (mobile ? 'Tap Escape   ' : 'Escape   ·   Tap SPACE   ') + a.escape + ' / 6'
      : g.supply && !s.drone
        ? g.fill >= 1
          ? 'Supplies full'
          : (mobile ? 'Hold Refill   ' : 'Hold F   ·   Resupply   ') + Math.round(g.fill * 100) + '%'
        : ''
  c.hidden = !inHunt
  if (!inHunt) return
  $('#readout').hidden = s.drone
  const bars = [a.hp, (h.gas / a.style.gas) * 100, ...h.wear]
  document.querySelectorAll('#readout i').forEach((m, i) => (m.style.width = bars[i] + '%'))
  const healing = !a.dead && !a.held && !a.recovery && a.hp < 100
  $('#readout').classList.toggle('healing', healing)
  $('#callsign').textContent =
    a.style.name + '   /   ' + Math.round(s.speed || 0) + ' m/s' + (healing ? '   + HP' : '')
  $('#reserve').textContent = h.reload ? 'Replacing…' : '∞ blade pairs'
  $('#power').textContent =
    (mobile ? '' : 'X   ') + a.style.special + (g.special ? '   ' + Math.ceil(g.special) + 's' : '   ◆')
  $('#wave').textContent = g.win
    ? 'District secured'
    : g.duel
      ? 'Colossus   /   South gate'
      : 'Wave ' + String(g.wave).padStart(2, '0') + ' / 10'
  const boss = g.live.find((t) => t.boss)
  const fighting = boss && (g.duel || g.lock === boss || a.pos.distanceTo(boss.pos) < 65)
  const incoming = g.live.filter((t) => t.marching)
  const distance = Math.round(Math.min(...incoming.map((t) => Math.max(0, t.pos.z - south))))
  const stone = g.barrage.flight
  if (fighting) {
    const hp = Math.ceil(boss.guard) + '/' + boss.maxGuard + ' HP'
    const prefix = g.duel ? '' : (mobile ? 'W' : 'Wave ') + g.wave + '  ·  '
    $('#wave').textContent = prefix + 'Colossus  ' + hp
  } else if (incoming.length && g.repair.active && !g.repair.sealed)
    $('#wave').textContent += '   ·   ' + incoming.length + ' inbound, ' + distance + ' m'
  const r = g.repair
  $('#construction').hidden = !r.ready
  if (r.ready) {
    $('#seal').value = r.progress
    $('#crew').textContent = r.sealed
      ? 'South gate sealed'
      : 'Gate  ·  ' + Math.floor(r.progress * 100) + '%   /   ' + r.helpers + ' helping'
    if (!r.sealed && r.near && !help.textContent && !s.drone)
      help.textContent = r.building
        ? mobile
          ? 'Hold Build   ·   Rebuilding'
          : 'Hold F   ·   Rebuilding'
        : mobile
          ? 'Stand still   ·   Hold Build'
          : 'Stand still   ·   Hold F to rebuild'
  }
  const danger = stone && a.pos.distanceTo(stone.point) < 10
  $('#task').textContent = danger
    ? 'Dodge   ·   Impact in ' + (stone.when - stone.time).toFixed(1) + 's'
    : g.win
      ? mobile
        ? 'Actions › Leave for free roam'
        : 'J   Return to free roam'
      : r.sealed
        ? 'Clear the district  ·  ' + g.live.length + ' left'
        : r.ready
          ? r.blocked
            ? 'Clear the arch to lower the gate'
            : r.near
              ? mobile
                ? 'Hold Build to repair the gate'
                : 'Hold F  ·  Rebuild the gate'
              : 'Return to the inner gate  ·  ' + Math.round(a.pos.distanceTo(r.site)) + ' m'
          : r.active
            ? !r.outside
              ? 'Go outside  ·  Defeat the Colossus'
              : g.live.some((t) => t.siege && openNape(t))
                ? 'Nape exposed  ·  Strike from behind'
                : 'Colossus  ·  Cripple both ankles'
            : g.intermission
              ? g.wave === 10
                ? 'Securing the district'
                : 'Reinforcements in ' + Math.ceil(g.intermission) + 's'
              : g.live.some((t) => t.boss && !openNape(t) && (g.lock === t || g.duel || g.live.length === 1))
                ? g.duel
                  ? g.lock
                    ? 'Strike both ankles, then the nape'
                    : mobile
                      ? 'Tap Lock to target an ankle'
                      : 'Tab to target an ankle'
                  : 'Cripple both legs outside the gate'
                : incoming.length
                  ? incoming.length + ' inbound  ·  ' + (distance ? distance + ' m to gate' : 'Entering gate')
                  : g.live.length + ' left   ·   Strike from behind'
  $('#tally').textContent =
    g.points.toLocaleString() + ' pts    /    ' + g.kills + ' kills    /    ×' + g.combo
  $('#allies').textContent = g.team
    .map(
      (b) =>
        b.style.name.split(' ').at(-1) +
        (g.win
          ? '  ' + b.record.kills + ' K'
          : b.work
            ? '  ⚒'
            : b.dead
              ? '  ↻ ' + Math.ceil(returnDelay - b.dead) + 's'
              : b.held
                ? '  !'
                : '  ' + Math.ceil(b.hp)),
    )
    .join('    ')
  if (c.width !== W || c.height !== H) {
    c.width = W
    c.height = H
  }
  ctx.clearRect(0, 0, W, H)
  w.camera.updateMatrixWorld()
  ctx.textAlign = 'center'
  ctx.font = 'bold 12px system-ui'
  ctx.shadowColor = '#15110d'
  ctx.shadowBlur = 4
  const labels = []
  const marker = (p, color, label, r = 5, edge = false) => {
    const v = p.clone().project(w.camera)
    let x = (1 + v.x) * W * 0.5,
      y = (1 - v.y) * H * 0.5
    if (v.z > 1 || v.z < -1 || x < 19 || x > W - 19 || y < 34 || y > H - 22) {
      if (!edge || s.drone) return
      const angle = Math.atan2(p.x - s.pos.x, s.pos.z - p.z) - s.yaw
      x = W * (0.5 + 0.458 * sin(angle))
      y = H * (0.5 - 0.392 * cos(angle))
      label = ''
      r = 4
    }
    ctx.lineWidth = 2
    ctx.strokeStyle = ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(x, y - r)
    ctx.lineTo(x + r, y)
    ctx.lineTo(x, y + r)
    ctx.lineTo(x - r, y)
    ctx.closePath()
    ctx.stroke()
    if (label) {
      let left = x,
        top = y - 13
      if (s.drone && label !== '+') {
        const shift = color === '#94dfef' ? -1 : 1
        if (label !== 'You') {
          left = clamp(x + shift * 114, 74, W - 74)
          for (
            let j = 0;
            j < 24 && labels.some(([a, b]) => Math.abs(a - left) < 105 && Math.abs(b - top) < 21);
            j++
          )
            top = clamp(y - 14 + (j % 2 ? -1 : 1) * (1 + (j >> 1)) * 23, 40, H - 45)
          ctx.strokeStyle = color
          ctx.lineWidth = 0.95
          ctx.globalAlpha = 0.71
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(left - 48 * shift, top - 4)
          ctx.stroke()
          ctx.globalAlpha = 1
          ctx.fillStyle = '#0a151cef'
          ctx.fillRect(left - 51, top - 15, 102, 20)
          ctx.fillStyle = color
        }
        labels.push([left, top])
      }
      ctx.strokeStyle = '#15161299'
      ctx.lineWidth = 3
      ctx.strokeText(label, left, top)
      ctx.fillText(label, left, top)
    }
  }
  if (r.ready && !r.sealed)
    marker(
      r.site.clone().add(vec(0, 2.6, 0)),
      '#ffdf98',
      'REBUILD  ·  ' + Math.floor(100 * r.progress) + '%',
      8,
      true,
    )
  if (stone) {
    const seconds = (stone.when - stone.time).toFixed(1)
    marker(stone.point, '#ff9555', 'IMPACT  ·  ' + seconds + 's', 8, true)
    if (!s.drone) marker(g.barrage.rock.position, '#ffb351', '', 6)
  }
  for (const t of g.live) {
    const locked = g.lock === t,
      marked = g.order === t || a.style.id === 3
    const show = s.drone || locked || marked || !!t.wind || t.captive
    const ankles = locked && t.boss && !openNape(t)
    const hit = locked && contact(a, t)
    const ready =
      locked && (ankles ? hit === (g.aim === t.ankles[0] ? 'left' : 'right') : t.window > 0 || hit === 'nape')
    const label = ready
      ? mobile
        ? 'STRIKE'
        : 'STRIKE  ·  LMB'
      : ankles
        ? mobile
          ? 'ANKLE  ·  L / R'
          : 'ANKLE  ·  Q / E'
        : t.captive
          ? 'RESCUE'
          : t.wind
            ? t.attack.toUpperCase()
            : names[t.type] + '  ' + Math.round(t.pos.distanceTo(s.pos)) + ' m'
    const p = (locked ? g.aim : t.nape).clone()
    if (!locked && !marked) p.y += t.h * 0.22
    marker(
      p,
      ready ? '#96ffca' : t.captive ? '#ffe29b' : locked ? '#fff1af' : '#ff9373',
      show ? label : '',
      locked ? 9 : 5,
      true,
    )
    if ((marked || t.boss) && !s.drone)
      for (let i = 0; i < 2; i++) if (!t.legs[i]) marker(t.ankles[i], '#ffc16e', '', 5)
  }
  for (const ally of g.team)
    if (!ally.dead) {
      const q = ally.pos.clone()
      q.y += 2.16
      marker(q, ally.held ? '#ffd685' : '#94dfef', s.drone || ally.held ? ally.style.name : '', 4)
    }
  if (s.drone) {
    marker(s.pos, 'white', 'You', 7)
    for (const q of g.supplies) marker(q.pos, '#96ffd8', '+', 4)
  }
}
