// Deterministic game capture. The shot list uses staged camera positions,
// accelerated wave changes and the same player input events as the game.
import { recordBreach, makeClips } from './breach-reel.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
const fps = 30,
  still = process.argv.includes('--stills')
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
const errors = []
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
p.on('pageerror', (e) => errors.push(e.stack))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
let film, track
try {
  await mkdir('artifacts', { recursive: true })
  await p.addInitScript(() => {
    const native = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (fn) => {
      if (window.capture && fn.name === 'frame') {
        window.nextFrame = fn
        return 0
      }
      return native(fn)
    }
  })
  p.setDefaultTimeout(90000)
  await p.goto(process.env.GAME_URL || 'http://localhost:5173')
  await p.waitForFunction(() => window.world)
  await p.evaluate(() => (window.capture = true))
  await p.waitForFunction(() => window.nextFrame)
  await p.evaluate((fps) => {
    let stamp = performance.now()
    const { w, play, titleSet } = world,
      { fx, camera, avatar, hunt: g } = w
    const V = (...args) => new camera.position.constructor(...args)
    const event = (code, up = false) =>
      window.dispatchEvent(new KeyboardEvent(up ? 'keyup' : 'keydown', { code }))
    const focus = (p, to, fov, blur = 0) => {
      camera.position.copy(p)
      camera.lookAt(to)
      camera.fov = fov
      camera.updateProjectionMatrix()
      w.batch.update(p.x, p.y, p.z, 3, false, camera)
      w.sky.position.copy(p)
      fx.focusDistance.value = blur
      fx.draw(w.scene, camera, false)
    }
    document.querySelector('#menu').style.display = 'none'
    fx.quality(3, w.sun)
    let subject,
      slashed = false
    window.beginShot = (i) => {
      if (i < 6) {
        g.select(i)
        avatar.root.rotation.y = 0.28
      } else if (i === 6) {
        document.querySelector('#hunt').click()
      } else if (i === 7 || i === 12) {
        slashed = false
        if (i === 12) {
          for (let k = 0; k < 2; k++) {
            event('KeyJ')
            event('KeyJ', true)
          }
          event('Enter')
          event('Enter', true)
          g.select(1)
        }
        event('Tab')
        event('Tab', true)
        subject = g.lock
      } else if (i === 8) {
        event('KeyQ', true)
        event('KeyE', true)
        g.toggle()
        g.toggle()
        g.wave = 5
        g.pack.spawn(5)
        subject = g.live[0]
        subject.marching = false
        subject.pos.set(0, 0, 111)
      } else if (i === 9) {
        g.team.forEach((ally, j) => {
          ally.pos.set(1 + j, 2, 104 + j)
          ally.cool = 4
        })
        g.order = subject
      } else if (i === 10) {
        g.toggle()
        g.toggle(true)
        subject = g.live[0]
      } else if (i === 11) {
        g.strike(g.hero, subject, 'left', 2)
        g.strike(g.hero, subject, 'right', 2)
      }
    }
    window.frameAt = ([shot, frame, n]) => {
      if (shot === 6) window.audioFrame = frame
      const u = frame / (n - 1)
      if (shot === 7 || shot === 12) {
        if (frame === 10) {
          if (shot === 7) event('KeyQ')
          event('KeyE')
        }
        const rel = g.hero.pos.clone().sub(subject.nape)
        if (!slashed && (subject.window > 0 || (rel.z > 0.2 && rel.length() <= 2.04))) {
          slashed = true
          window.dispatchEvent(new MouseEvent('mousedown', { button: 0 }))
          window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }))
          event('KeyQ', true)
          event('KeyE', true)
        }
      }
      stamp += 1000 / fps
      window.nextFrame(stamp)
      if (shot < 6) {
        const p = avatar.root.position
        const phi = 0.04 + u * 0.6
        focus(
          p.clone().add(V(-1.31 * Math.sin(phi), 1.6 + 0.068 * u, -1.31 * Math.cos(phi))),
          p.clone().add(V(0, 1.563, 0)),
          27,
          1.28,
        )
      } else if (shot === 12 && frame > 10) {
        const at = g.hero.pos.clone().add(V(0, 1.1, 0))
        const goal = subject.nape.clone().lerp(at, 0.64)
        const distance = at.distanceTo(subject.nape)
        const a = -0.91 - u * 1.51
        const radius = 3.68 + distance * 0.41
        const eye = goal.clone().add(V(Math.sin(a) * radius, -0.61 + 1.17 * u, Math.cos(a) * radius))
        focus(eye, goal, 46, radius)
      } else if (shot === 8) {
        const eye = subject.eyes.clone(),
          h = subject.h
        const angle = -0.41 + 0.75 * u
        focus(
          eye.clone().add(V(Math.sin(angle) * h * 0.42, -h * 0.063, -Math.cos(angle) * h * 0.42)),
          eye.add(V(0, -h * 0.039, 0)),
          36,
          h * 0.43,
        )
      } else if (shot === 9) {
        const base = subject.pos.clone()
        focus(
          base.clone().add(V(5.5, subject.h * 0.72 + u * 2, -12 + u * 6)),
          base.add(V(0, subject.h * 0.61, 0)),
          69,
        )
      } else if (shot === 10) {
        const v = subject.pos.clone()
        const t = u * u * (3 - 2 * u),
          h = subject.h
        const eye = v.clone().add(V(-19 + 32 * t, h * (0.14 + 0.66 * t), h * (1.02 - 0.58 * t)))
        const focusPoint = v.lerp(subject.eyes, t).add(V(0, h * (0.49 * (1 - t) - 0.024 * t), 0))
        focus(eye, focusPoint, 58 - 21 * t)
      } else if (shot === 11) {
        const v = subject.nape.clone()
        focus(v.clone().add(V(-10 + u * 16, 5, -17 + 5 * u)), v.add(V(0, -2, 0)), 60)
      }
      return fx.renderer.domElement.toDataURL('image/jpeg', 0.965).split(',')[1]
    }
  }, fps)
  let end
  const durations = [0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 12.67, 2.05, 2.25, 2.2, 4.2, 1.25, 1.86],
    total = durations.reduce((a, b) => a + b)
  if (!still) {
    film = spawn(
      'ffmpeg',
      [
        '-v',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-framerate',
        String(fps),
        '-i',
        'pipe:0',
        '-i',
        'release/The-Last-Belltower.mp3',
        '-af',
        'afade=t=out:st=' + (total - 1.4) + ':d=1.4',
        '-c:v',
        'libx264',
        '-crf',
        '17',
        '-preset',
        'fast',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-shortest',
        '-movflags',
        '+faststart',
        'release/Hunt.mp4',
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] },
    )
    end = once(film, 'close')
  }
  for (const [i, seconds] of durations.entries()) {
    if (!still && i === 6) await p.evaluate(recordBreach, fps)
    await p.evaluate((i) => window.beginShot(i), i)
    const count = Math.round(seconds * fps)
    for (let j = 0; j < count; j++) {
      if (errors.length) throw Error(errors[0])
      const keyframe = j === Math.floor(count * (i === 7 ? 0.52 : i === 12 ? 0.76 : i === 6 ? 0.193 : 0.5))
      if (still && !keyframe && i < 6) continue
      const jpg = Buffer.from(await p.evaluate((a) => window.frameAt(a), [i, j, count]), 'base64')
      if (keyframe) await writeFile('artifacts/hunt-' + i + '.jpg', jpg)
      if (!still && !film.stdin.write(jpg)) await once(film.stdin, 'drain')
    }
    if (!still && i === 6) {
      track = Buffer.from(await p.evaluate((n) => window.breachTrack(n), count), 'base64')
    }
    const result = await p.evaluate(() => [world.w.hunt.wave, world.w.hunt.kills])
    console.log('Captured', i, result)
    if ((i === 7 || i === 12) && !result[1]) throw Error('Missed the filmed pass at shot ' + i)
  }
  if (film) {
    film.stdin.end()
    if ((await end)[0]) throw Error('Video encoding failed')
    makeClips(durations, fps, track)
  }
} finally {
  film?.stdin.end()
  await browser.close()
}
