import { screenPack, restorePack } from './core/occlusion.js'
import { water } from './world/water.js'
import { inside } from './world/layout.js'
import * as T from 'three'
import { vec, PI, sin, cos } from './core/math.js'
import { pipeline } from './core/render.js'
import { surfaces, time } from './materials/surfaces.js'
import { Batch } from './core/batch.js'
import { Collision } from './player/collision.js'
import { company } from './scouts/roster.js'
import { waterfront } from './world/wharf.js'
import { terrain } from './world/terrain.js'
import { walls } from './world/walls.js'
import { residents } from './world/residents.js'
import { greenery } from './world/foliage.js'
import { district } from './world/district.js'
import { controller } from './player/controller.js'
import { atmosphere } from './world/air.js'
import { light } from './world/light.js'

const $ = (selector) => document.querySelector(selector)
const stage = async (n, label) => {
  $('#track div').style.width = n + '%'
  $('#loading span').textContent = label
  $('#loading output').textContent = n + '%'
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
}
async function init() {
  await stage(5, 'Preparing the district')
  const fx = pipeline($('#game')),
    { renderer } = fx
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(52, innerWidth / innerHeight, 0.13, 2200)
  const w = {
    scene,
    camera,
    fx,
    physics: new Collision(),
    door: new T.Group(),
    lift: new T.Group(),
    smoke: [],
    boats: [],
    wells: [],
    trees: [],
    shrubs: [],
    doors: [],
    houses: [],
  }
  scene.add(w.lift, w.door)
  await stage(13, 'Firing clay tiles')
  Object.assign(w, surfaces())
  w.batch = new Batch(scene, w.mat, true)
  await stage(27, 'Raising Wall Maria')
  terrain(w)
  walls(w)
  await stage(44, 'Building the old town')
  district(w)
  await stage(66, 'Dressing the streets')
  waterfront(w)
  w.batch.finish()
  w.actor = company(scene)
  const avatar = w.actor(0)
  w.avatar = avatar
  fx.quality(2)
  await stage(78, 'Lighting the valley')
  light(w, renderer)
  await stage(92, 'Opening the gates')
  const titleSet = new T.Group()
  scene.add(titleSet)
  const deck = new Batch(titleSet, w.mat)
  const f = deck.frame()
  for (let i = -8; i <= 8; i++) f.part('round', i * 1.5, -0.23, 0, 1.495, 0.45, 3, 0xb8a182, 7)
  deck.finish()
  function titlePose({
    x = 0,
    z = -89,
    y = 23,
    angle = 0.235,
    pitch = -0.03,
    fov = 48,
    dist = 3.69,
    offset = Math.min(1.92, 1.013 * camera.aspect),
    height = 1.4,
  } = {}) {
    camera.position.set(x, y, z)
    camera.fov = fov
    camera.updateProjectionMatrix()
    const forward = vec(sin(angle), 0, cos(angle))
    camera.lookAt(x + forward.x, y + Math.tan(pitch), z + forward.z)
    avatar.root.position.set(
      x + forward.x * dist - forward.z * offset,
      y - height,
      z + forward.z * dist + forward.x * offset,
    )
    titleSet.position.copy(avatar.root.position)
    titleSet.rotation.y = angle
    avatar.root.rotation.y = PI + angle + 0.135
    w.batch.update(x, y, z, 2)
  }
  titlePose()
  const air = atmosphere(w),
    play = controller(w, titleSet),
    town = residents(w)
  const grow = greenery(w),
    flow = water(w)
  let last = performance.now()
  function resize() {
    const aspect = fx.resize()
    if (camera.aspect === aspect) return
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    if (!play.ui.started) {
      titlePose()
      renderer.shadowMap.needsUpdate = true
    }
  }
  // Rotation can happen during the asynchronous loading stages. Sample the
  // final layout before drawing and follow canvas-only browser bar changes.
  resize()
  new ResizeObserver(resize).observe(renderer.domElement)
  window.addEventListener('resize', resize)
  window.addEventListener('pageshow', resize)
  function frame(now) {
    const dt = Math.min(0.055, (now - last) * 0.001)
    last = now
    time.value += dt
    if (play.ui.playing) fx.tune(dt)
    const drone = play.update(dt)
    air(time.value)
    const eye = camera.position
    w.groundPatches.visible = w.breach || eye.y > 32 || !inside(eye.x, eye.z, 12)
    if (drone && !w.hunt.active && eye.distanceToSquared(avatar.root.position) > 120 * 120)
      avatar.root.visible = false
    if (w.groundPatches.visible) w.streamLand(eye)
    town(time.value, play.ui.config.quality)
    grow(play.ui.config.quality)
    w.sky.position.copy(camera.position)
    renderer.info.reset()
    flow(play.ui.config.quality)
    if (w.hunt.active) screenPack(w.hunt.pack, eye)
    fx.draw(scene, camera, drone)
    restorePack()
    requestAnimationFrame(frame)
  }
  $('#game').addEventListener('webglcontextlost', () => {
    play.ui.pause()
    $('#start').disabled = true
    $('#start span').textContent = 'Restoring graphics…'
  })
  $('#game').addEventListener('webglcontextrestored', () => {
    renderer.shadowMap.needsUpdate = true
    $('#start').disabled = false
    $('#start span').textContent = play.ui.started ? 'Resume' : 'Free roam'
  })
  frame(last)
  const film = $('#arrival')
  film.classList.add('fade')
  setTimeout(() => {
    film.pause()
    film.removeAttribute('src')
    film.load()
    film.remove()
  }, 540)
  $('#loading').hidden = true
  $('#start').hidden = false
  $('#enlist').hidden = false
  if (import.meta.env.DEV) window.world = { w, titlePose, play, titleSet }
}
init().catch((err) => {
  console.error(err)
  $('#loading span').textContent = err.message
})
