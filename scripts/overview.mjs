// Render the looping map overview and its fallback poster from the development scene.
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
const fps = 30
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
await mkdir('release', { recursive: true })
await mkdir('public', { recursive: true })
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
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
    window.take = (frame) => {
      const phase = (frame * Math.PI * 2) / (fps * 8)
      const a = 0.18 * Math.sin(phase)
      camera.position.set(331 * Math.sin(a), 336 + 25 * Math.cos(phase), 331 * Math.cos(a))
      camera.lookAt(0, 8, 10)
      camera.fov = 44
      camera.setViewOffset(1920, 1080, -245, 0, 1920, 1080)
      fx.focusDistance.value = 0
      stamp += 1000 / fps
      window.advance(stamp)
      return fx.renderer.domElement.toDataURL('image/jpeg', 0.972).split(',')[1]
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
      '21',
      '-vf',
      'scale=1920:1080:flags=lanczos,eq=contrast=1.21:saturation=1.24:brightness=-0.047',
      '-maxrate',
      '6200k',
      '-bufsize',
      '6500k',
      '-preset',
      'fast',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      'release/Overview.mp4',
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  )
  const closed = once(film, 'close')
  for (let j = 0; j < fps * 8; j++) {
    if (errors.length) throw new Error(errors[0])
    const data = Buffer.from(await page.evaluate((j) => window.take(j), j), 'base64')

    if (!film.stdin.write(data)) await once(film.stdin, 'drain')
  }
  film.stdin.end()
  if ((await closed)[0] !== 0) throw new Error('Video export failed')
  await (await import('node:fs/promises')).copyFile('release/Overview.mp4', 'public/approach.mp4')
  const poster = spawn('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-i',
    'public/approach.mp4',
    '-frames:v',
    '1',
    '-q:v',
    '3',
    'public/approach.jpg',
  ])
  if ((await once(poster, 'close'))[0] !== 0) throw new Error('Poster export failed')
} finally {
  film?.stdin.end()
  await browser.close()
}
