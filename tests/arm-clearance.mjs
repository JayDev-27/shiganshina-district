import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
  await p.goto(process.env.GAME_URL || 'http://localhost:5173')
  await p.waitForFunction(() => window.world, null, { timeout: 90000 })
  const results = await p.evaluate(async () => {
    document.querySelector('#colossus').click()
    const { w } = world,
      g = w.hunt,
      t = g.live.find((t) => t.boss)
    const { castPose } = await import('/src/titans/gate-pose.js')
    const { syncShell, clearHands } = await import('/src/titans/shell.js')
    const inverse = w.avatar.root.normalMatrix.clone()
    const out = {}
    for (const action of ['walk', 'stomp', 'cast', 'stunned']) {
      t.attack = action
      t.pickup = g.barrage.excavate(t)
      t.speed = action === 'walk' ? 3 : 0
      t.stun = action === 'stunned' ? 1 : 0
      for (let j = 0; j < 240; j++) {
        t.age += 1 / 60
        t.wind = ['cast', 'stomp'].includes(action) ? j / 240 : 0
        t.rig.limbs[0].arm.scale.set(0.94, 1.13, 1)
        t.rig.pose(t, 1 / 60, w.camera)
        if (action === 'cast') castPose(t)
        clearHands(t)
        syncShell(t)
        for (let i = 0; i < 2; i++)
          for (const a of t.boxes[8 + i].parts.slice(1))
            for (const c of t.boxes[0].parts) {
              const d = a.pos.clone().sub(c.pos).applyMatrix3(inverse.setFromMatrix4(c.inv)).length()
              const k = action + i
              if (!out[k] || out[k][0] > d)
                out[k] = [+d.toFixed(4), j, t.boxes[8 + i].parts.indexOf(a), t.boxes[0].parts.indexOf(c)]
            }
      }
    }
    return out
  })
  for (const [name, [d]] of Object.entries(results))
    assert.ok(d > 1.05, name + ' intersects torso at distance ' + d)
  console.log(results)
} finally {
  await b.close()
}
