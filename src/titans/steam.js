import { vec, seeded } from '../core/math.js'
const r = seeded(2139)
// Heat originates at the articulated neck, shoulders and ankles. The cool
// wisps that drift away from the source are safe to pass through.
export function vent(g, t, dt) {
  const phase = (t.ventClock = (t.ventClock + dt) % 6.4)
  const active = phase >= 2.6 && phase < 4.12 && !t.stun
  const opening = phase >= 1.72 && phase < 2.6 && !t.stun
  const emit = (t.jetTimer -= dt) <= 0
  if (emit) t.jetTimer = active ? 0.052 : 0.09
  const sources = [t.nape, ...t.ankles]
  for (const side of [-1, 1]) sources.push(t.rig.torso.localToWorld(vec(side * 0.225, 0.522, 0.015)))
  if (opening && !t.warning) {
    t.warning = true
    if (g.hero.pos.distanceTo(t.pos) < 70) {
      g.ui.notify('Steam building  ·  Pull away')
      if (g.audio.ctx) g.audio.noise('highpass', 1450, 0.23, 0.7)
    }
  } else if (!opening) t.warning = false
  if (emit) {
    for (const [i, p] of sources.entries()) {
      const leg = i === 1 || i === 2
      const direction = vec(i ? (i % 2 ? -1 : 1) : 0, leg ? 0.36 : 0.69, i === 0 ? 1 : r(-0.48, 0.48))
        .normalize()
        .applyQuaternion(t.root.quaternion)
      const origin = p.clone().addScaledVector(direction, leg ? 2.1 : 0.5)
      g.effects.emit(
        origin,
        'steam',
        active ? 4 : opening ? 3 : leg ? 1 : 2,
        (leg ? 3.7 : 5.6) * (active ? 1.46 : 1),
        direction.multiplyScalar(active ? 12 : 5),
      )
    }
  }
  for (const a of [g.hero, ...g.team]) {
    const chest = a.pos.clone()
    chest.y += 1
    const hot =
      !a.dead &&
      !a.held &&
      sources.some((p, i) => {
        const radius = (i === 1 || i === 2 ? 5.5 : 5) + (active ? 4.2 : 0)
        return chest.distanceToSquared(p) < radius * radius && g.clear(a.pos, p)
      })
    a.exposure = hot ? (a.exposure || 0) + dt : 0
    if (!hot || a.immune || a.exposure < (active ? 0.22 : 0.76)) continue
    const damage = active ? 13 : 5
    a.exposure = 0
    g.hurt(a, damage, t.pos, false, true)
    g.note('steam', a, t, { damage, active })
    if (a === g.hero) g.ui.notify('Scalded  ·  −' + damage + ' HP')
  }
}
