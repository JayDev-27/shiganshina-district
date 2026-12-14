// Stage wave nine in the real scene with an unobstructed view of its route.
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
const siege = process.argv.includes('--siege')
const repair = process.argv.includes('--repair')
const duration = repair ? 14 : siege ? 16 : 20
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
let film
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e))
  await page.addInitScript(() => {
    const native = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (fn) => {
      if (window.world && fn.name === 'frame') {
        window.stepFrame = fn
        return 0
      }
      return native(fn)
    }
  })
  await page.goto(process.env.GAME_URL || 'http://localhost:5173')
  await page.waitForFunction(() => window.stepFrame, null, { timeout: 90000 })
  await page.evaluate(
    ({ siege, repair }) => {
      const { w, play } = world,
        { camera, fx, hunt: g } = w
      document.querySelector('#hunt').click()
      play.update(0.05)
      for (const type of ['keydown', 'keyup'])
        window.dispatchEvent(new KeyboardEvent(type, { code: 'Enter' }))
      play.update(0.032)
      for (const a of [g.hero, ...g.team]) a.pos.set(0, 0, 64)
      const advance = play.update
      if (repair) {
        // Film an uncontested repair after the last wave. Position the party
        // on the road outside and let them take their own routes to the gate.
        g.wave = 10
        g.hero.pos.set(-11, 0, 181)
        for (const t of g.live) {
          if (t.siege) {
            g.strike(g.hero, t, 'left', 2)
            g.strike(g.hero, t, 'right', 2)
          }
          g.strike(g.hero, t, 'nape', 100)
        }
        g.hero.pos.copy(g.repair.site)
        g.hero.vel.setScalar(0)
        g.hero.root.rotation.y = Math.PI
        for (const [i, b] of g.team.entries()) b.pos.set(-6 + i * 4, 0, 176)
        g.effects.clear()
        g.stop = g.cinema = g.shake = 0
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }))
      } else if (!siege) g.pack.spawn(9)
      else {
        // For this camera study, stage the vanguard farther into town so
        // the falling rock and the Garrison remain visible together.
        for (const t of g.live) if (!t.boss) t.pos.z -= 38
      }
      fx.quality(3, w.sun)
      let frame = 0,
        now = performance.now()
      play.update = () => {
        const sec = frame / 30
        const shot = (x, y, z, u, v, d, angle) => {
          camera.position.set(x, y, z)
          camera.lookAt(u, v, d)
          camera.fov = angle
          camera.updateProjectionMatrix()
          w.batch.update(x, y, z, 3, frame % 15 === 0, camera)
        }
        if (repair) {
          advance(1 / 30)
          advance(1 / 30)
          if (sec < 3.35) shot(-3 + sec, 4.3, 130, 0, 4.6, 152, 53)
          else if (sec < 6.45) shot(-5.85, 1.67, 150.3, -3 + 0.5 * (sec - 3.35), 1.28, 147, 63)
          else if (sec < 7.7) return false
          else shot(2.4 - 0.38 * (sec - 7.7), 5.4, 132 - 1.42 * (sec - 7.7), 0, 10, 154, 60)
          return false
        }
        if (siege) {
          if (sec < 2.65) shot(26 - sec * 3, 7 + sec * 2.8, 237 - sec * 2, -10, 26, 179, 58)
          else if (sec < 5.2)
            shot(-54 + sec, 12, 186, -24, 27 - 14 * Math.min(1, (sec - 2.65) / 1.58), 174, 69)
          else if (sec < 6.65) shot(-72, 28, 200, -19, 24 + 9 * (sec - 5.2), 178, 65)
          else if (sec < 10.4) {
            const pos = g.barrage.rock.position
            const u = (sec - 6.65) / 3.75
            shot(35, 45 + 14 * u, 123 + u * 21, pos.x, pos.y - 12 + 6 * u, pos.z, 58 - 12 * u)
          } else {
            const time = sec - 10.4
            const shock = sec > 12.13 ? Math.sin(time * 55) * 0.22 * Math.exp(-(sec - 12.13) * 4) : 0
            shot(-3 + 0.58 * time, 9 + shock, 111 + 0.68 * time, 15, Math.max(3, 16 - 4.1 * time), 126, 62)
          }
        } else if (sec < 5)
          shot(-6 - sec, 11 - sec * 0.48, 163, 21 - sec * 1.3, 1, 221 - sec * 3, 33 + sec * 1.5)
        else if (sec < 9.5)
          shot(-14, 10 - (sec - 5) * 0.95, 170 - (sec - 5) * 2, 8 - (sec - 5), 6, 196 - 3.5 * (sec - 5), 57)
        else if (sec < 14.5) shot(-2, 4, 132 - (sec - 9.5) * 5, 0, 6, 158 - (sec - 9.5) * 2, 43 + sec - 9.5)
        else shot(6, 18 + (sec - 14.5) * 1.5, 133 - (sec - 14.5) * 1.4, 0, 5, 162 - (sec - 14.5) * 1.5, 54)
        g.pack.step(1 / 30)
        g.barrage.update(1 / 30)
        g.effects.update(1 / 30)
        return false
      }
      window.takeFrame = () => {
        window.stepFrame((now += 1000 / 30))
        frame++
        return fx.renderer.domElement.toDataURL('image/jpeg', 0.964).split(',')[1]
      }
    },
    { siege, repair },
  )
  film = spawn(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'image2pipe',
      '-framerate',
      '30',
      '-i',
      'pipe:0',
      '-ss',
      '6',
      '-i',
      'release/The-Last-Belltower.mp3',
      '-af',
      'afade=t=in:d=0.4,afade=t=out:st=' + (duration - 1.5) + ':d=1.5',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-t',
      String(duration),
      '-movflags',
      '+faststart',
      repair ? 'release/Restoration.mp4' : siege ? 'release/Siege.mp4' : 'release/South-Road.mp4',
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  )
  const end = once(film, 'close')
  for (let i = 0; i < duration * 30; i++) {
    if (errors.length) throw errors[0]
    const image = await page.evaluate(() => window.takeFrame())
    if (repair && i === 211) await page.screenshot({ path: 'artifacts/repair-hud.png' })
    if (!film.stdin.write(Buffer.from(image, 'base64'))) await once(film.stdin, 'drain')
    if (i % 90 === 0) console.log(i)
  }
  if (repair && !(await page.evaluate(() => world.w.hunt.repair.sealed))) throw Error('Gate did not seal')
  film.stdin.end()
  if ((await end)[0]) throw Error('Road film encoding failed')
} finally {
  film?.stdin.end()
  await browser.close()
}
