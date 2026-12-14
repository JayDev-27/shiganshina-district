// Render a deterministic camera tour directly from the live development scene.
// The video is an optional review artifact, independent of the playable build.
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
const fps = 24,
  shots = [
    [0, 2.7],
    [1, 3.0],
    [2, 2.1],
    [8, 2.7],
    [9, 2.6],
    [10, 2.75],
    [11, 2.4],
    [3, 1.9],
    [4, 1.95],
    [5, 3.3],
    [6, 2.5],
    [12, 3.55],
    [7, 3.4],
  ]
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
await mkdir('release', { recursive: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
await page.addInitScript(() => {
  const native = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = (fn) => {
    if (window.captureFrame && fn.name === 'frame') {
      window.advance = fn
      return 0
    }
    return native(fn)
  }
})
let film
try {
  await page.goto(process.env.GAME_URL || 'http://localhost:5173')
  await page.waitForFunction(() => window.world)
  await page.evaluate(() => {
    const { w, play, titleSet } = world
    document.querySelector('#menu').hidden = true
    titleSet.visible = false
    w.avatar.root.traverse((o) => (o.castShadow = false))
    w.avatar.root.rotation.y = 0
    w.avatar.root.position.set(2, 0, 16)
    play.ui.config.quality = 4
    w.fx.quality(4, w.sun)
    w.fx.renderer.shadowMap.needsUpdate = true
    const original = w.avatar.update
    w.avatar.update = (dt) => original(dt, window.pace ?? 0, window.airborne ?? false)
    window.captureFrame = true
  })
  await page.waitForFunction(() => window.advance)
  await page.evaluate((fps) => {
    let stamp = performance.now()
    const { w } = world
    const { camera, avatar, fx } = w
    window.take = (shot, t) => {
      const set = (x, y, z, X, Y, Z, fov, focus = 0) => {
        camera.position.set(x, y, z)
        camera.lookAt(X, Y, Z)
        camera.fov = fov
        camera.updateProjectionMatrix()
        fx.focusDistance.value = focus
      }
      window.pace = 0
      window.airborne = false
      avatar.root.visible = shot < 2 || shot === 5 || shot === 6
      if (shot === 0) {
        const a = -0.58 + 0.81 * t
        set(2 + 1.12 * Math.sin(a), 1.72 - 0.082 * t, 16 - 1.12 * Math.cos(a), 2, 1.574, 16, 32, 1.11)
      } else if (shot === 1) {
        const z = 20 - 5.71 * t
        window.pace = 1.93
        avatar.root.position.set(2, 0, z)
        set(2.8 + 0.27 * t, 1.45 + 0.21 * t, z + 2.93, 2.08, 1.017, z, 43, 3)
      } else if (shot === 2) {
        set(-6.21, 1.573, 13.56 + 0.71 * t, -7.49, 1.48, 14, 42, 1.3)
      } else if (shot === 3) {
        set(6.86 + 0.49 * t, 0.747 + 0.23 * t, 18.33, 7.19 + 0.39 * t, 0.511, 19.84, 36, 1.51)
      } else if (shot === 4) {
        set(16.33 + 1.3 * t, 1.11 + 1.68 * t, 21.58, 23, 2.56 + 1.77 * t, 14, 56)
      } else if (shot === 5) {
        const z = 104 - 23.4 * t,
          j = t * 2.92 - 0.72
        window.pace = 7.2
        window.airborne = j > 0 && j < 0.697
        avatar.root.position.set(1.91, Math.max(0, 7.25 * j - 10.4 * j * j), z)
        set(2.97 - 0.52 * t, 1.71 + avatar.root.position.y * 0.61, z + 4.63, 1.78, 1.29, z - 1, 47)
      } else if (shot === 6) {
        avatar.root.rotation.y = Math.PI
        avatar.root.position.set(1.83, w.physics.ground(1.83, 177, 0), 177)
        set(3.74 + 1.21 * t, 1.36 + 2.35 * t, 172.19 + 3 * t, 0.82, 1.18 + 2.48 * t, 182 + 22 * t, 54)
      } else if (shot === 8) {
        // Follow a walking resident from the side, keeping the camera on the road.
        if (!window.subject) {
          const people = w.walkers.filter(
            (a) => a.yaw === 0 && Math.abs(a.z) > 33 && Math.abs(a.z) < 101 && a.id % 2 === 0,
          )
          const remaining = (a) =>
            Math.abs(a.currentZ - a.z) < 9.4 ? 10 + (a.currentZ - a.z) * Math.cos(a.heading) : 0
          window.subject = people.sort((a, b) => remaining(b) - remaining(a))[0] || w.walkers[0]
        }
        const a = window.subject
        set(
          a.currentX - Math.sign(a.currentX) * 3.37,
          1.28 + 0.27 * t,
          a.currentZ - 1.46 * Math.cos(a.heading),
          a.currentX,
          1,
          a.currentZ,
          34,
          3.5,
        )
      } else if (shot === 9) {
        const a = 0.48 + 0.39 * t
        set(6.11 * Math.cos(a), 2.18 + 0.76 * t, 6.11 * Math.sin(a), 0, 2.19, 0, 47)
      } else if (shot === 10) {
        set(-33.85 + t * 1.26, 1.49 - t * 0.38, -7.1 - 2.6 * t, -31.21, 0.41, -17.92, 54)
      } else if (shot === 11) {
        set(-3.07 - 0.78 * t, 2.01 + 0.78 * t, 41.01 - 2.13 * t, -9.5, 3.39 + 0.81 * t, 36.45, 61)
      } else if (shot === 12) {
        set(39 + 26 * t, 88 + 15 * t, 204 + 45 * t, 8, 23, 416 + 12 * t, 61)
      } else {
        set(45 + 38 * t, 289 + 51 * t, 227 - 11 * t, 0, 3, 6, 66)
      }
      stamp += 1000 / fps
      window.advance(stamp)
      return fx.renderer.domElement.toDataURL('image/jpeg', 0.957).split(',')[1]
    }
  }, fps)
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
      '-an',
      '-c:v',
      'libx264',
      '-crf',
      '18',
      '-preset',
      'fast',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      'release/Valley-Tour.mp4',
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  )
  const closed = once(film, 'close')
  for (const [i, duration] of shots) {
    const n = Math.round(duration * fps)
    for (let frame = 0; frame < n; frame++) {
      if (errors.length) throw new Error(errors[0])
      const jpeg = await page.evaluate(([i, t]) => window.take(i, t), [i, frame / (n - 1)])
      if (!film.stdin.write(Buffer.from(jpeg, 'base64'))) await once(film.stdin, 'drain')
    }
    console.log('Shot', i + 1, n, 'frames')
  }
  film.stdin.end()
  if ((await closed)[0] !== 0) throw new Error('Video export failed')
} finally {
  film?.stdin.end()
  await browser.close()
}
