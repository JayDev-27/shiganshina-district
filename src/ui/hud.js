import { touchDevice } from './touch.js'
import { enlist, fieldHud, minimap } from './hunt.js'
import { landmarks, arcZ, R, north, lift, inside } from '../world/layout.js'
import { PI, vec, cos, sin, abs, hypot, clamp } from '../core/math.js'
const $ = (id) => document.querySelector(id)
const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const controls = [
  ['Move', 'W A S D'],
  ['Orbit or look', 'Mouse'],
  ['Free-roam portrait', 'C'],
  ['Sprint or boost', 'Shift'],
  ['Door, chapel bell or lift', 'E'],
  ['Reel left / right', 'Q / E or RMB'],
  ['Strike / reload', 'LMB / R'],
  ['Jump or hold for thrust', 'Space'],
  ['Lock / special', 'Tab / X'],
  ['Focus / regroup', 'T / Y'],
  ['Hold to repair or resupply', 'F'],
  ['Switch Scout', '1 – 6'],
  ['Start or leave hunt', 'J'],
  ['Drone view', 'V'],
  ['Descend or ascend in flight', 'Q / E'],
  ['Zoom or flight speed', 'Scroll'],
  ['Map and landmarks', 'M'],
  ['Time of day', 'L'],
  ['Breach or restore gate', 'B'],
  ['Performance', 'F3'],
  ['Settings', 'P'],
  ['Pause', 'Esc'],
]
const presets = ['Low', 'Medium', 'High', 'Ultra', 'Ultra 2×']
const modeText = [
  '<kbd>WASD</kbd> Move <kbd>Shift</kbd> Sprint <kbd>Space</kbd> Jump <kbd>V</kbd> Drone <kbd>M</kbd> Map <kbd>Esc</kbd> Menu',
  '<kbd>WASD</kbd> Fly <kbd>Q / E</kbd> Height <kbd>Shift</kbd> Boost <kbd>Scroll</kbd> Speed <kbd>V</kbd> Return <kbd>M</kbd> Map',
]
export function hud(w, play, audio) {
  const { camera, fx } = w,
    panel = $('#panel'),
    menu = $('#menu'),
    main = $('#hud'),
    presetsUI = [...$('#presets').children]
  const config = {
    padSize: 100,
    padOpacity: 90,
    invert: false,
    killCam: true,
    quality: touchDevice ? 1 : 3,
    sensitivity: 100,
    volume: 43,
    fov: 63,
  }
  try {
    Object.assign(config, JSON.parse(localStorage.getItem('district-845')))
  } catch {}
  const save = () => {
    try {
      localStorage.setItem('district-845', JSON.stringify(config))
    } catch {}
  }
  $('#killCam').checked = config.killCam
  $('#killCam').onchange = () => {
    config.killCam = $('#killCam').checked
    save()
  }
  $('#invert').checked = config.invert
  $('#invert').onchange = () => {
    config.invert = $('#invert').checked
    save()
  }
  const draw = enlist(w)
  queueMicrotask(() => draw(0))
  let hintTimer = 0,
    mode = -1,
    playing = false,
    started = false
  function notify(text) {
    $('#notice').textContent = touchDevice
      ? text
          .replace('hold F', 'hold Build')
          .replace('Tab to lock on', 'Tap Lock')
          .replace('R  ·  Replace blades', 'Actions › Reload')
      : text
    clearTimeout(hintTimer)
    hintTimer = setTimeout(() => ($('#notice').textContent = ''), 2300)
  }
  function soundIcon() {
    $('#sound').classList.toggle('silent', !audio.enabled || !config.volume)
  }
  function quality(q) {
    config.quality = q
    fx.quality(q, w.sun)
    presetsUI.forEach((button, i) => button.classList.toggle('active', i === q))
    save()
  }
  quality(config.quality)
  presetsUI.forEach((button, i) => (button.onclick = () => quality(i)))
  for (const key of ['volume', 'sensitivity', 'fov', 'padSize', 'padOpacity']) {
    const slider = $('#' + key)
    slider.value = config[key]
    slider.oninput = () => {
      config[key] = Number(slider.value)
      slider.previousElementSibling.value = config[key] + (key === 'fov' ? '°' : '%')
      if (key.startsWith('pad')) document.documentElement.style.setProperty('--' + key, config[key] / 100)
      if (key === 'volume') {
        audio.volume(config.volume / 100)
        soundIcon()
      }
      save()
    }
    slider.oninput()
  }
  $('#sound').onclick = () => {
    audio.create()
    audio.enabled = !audio.enabled
    if (!config.volume) {
      config.volume = 43
      $('#volume').value = 43
      $('#volume').oninput()
      audio.enabled = true
    }
    audio.volume(config.volume / 100)
    soundIcon()
  }
  $('#bindings').innerHTML = controls
    .map(([desc, key]) => '<div>' + desc + '<kbd>' + key + '</kbd></div>')
    .join('')
  const open = (settings = true) => {
    $('#options').hidden = !settings
    $('#bindings').hidden = settings
    $('h2').textContent = settings ? 'Settings' : 'Controls'
    panel.showModal()
  }
  $('#settings').onclick = () => open()
  $('#guide').onclick = () => open(false)
  $('#done').onclick = $('#close').onclick = () => panel.close()
  panel.onclick = (e) => {
    if (e.target === panel && e.clientX < panel.getBoundingClientRect().left) panel.close()
  }
  function pause() {
    if (!playing) return
    playing = false
    menu.hidden = false
    main.hidden = true
    $('#start span').textContent = 'Resume'
    play.pause()
    if (document.pointerLockElement) document.exitPointerLock()
    if (started) $('#title').style.transform = 'translateY(-50%) scale(.89)'
  }
  $('#hunt').onclick = () => begin(true)
  $('#colossus').onclick = () => begin('boss')
  $('#start').onclick = () => begin(false)
  function begin(battle) {
    playing = true
    audio.create()
    if (!started) play.start(battle)
    $('#enlist').hidden = true
    started = true
    menu.hidden = true
    main.hidden = false
    if (touchDevice) return
    try {
      $('#game')
        .requestPointerLock()
        ?.catch(() => notify('Drag to look · Esc to pause'))
    } catch {
      notify('Drag to look · Esc to pause')
    }
  }
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement) pause()
  })
  window.addEventListener('keydown', (e) => {
    if (e.repeat || panel.open) return
    if (e.code === 'F3') {
      e.preventDefault()
      $('#debug').hidden = !$('#debug').hidden
    }
    if (e.code === 'Enter' && !playing && e.target === document.body) $('#start').click()
    if (e.code === 'Escape') pause()
    if (e.code === 'KeyP') {
      pause()
      open()
    }
    if (playing && !w.hunt.intro.active && e.code === 'KeyM') $('#maps').hidden = !$('#maps').hidden
  })
  if (touchDevice) {
    document.body.classList.add('touch')
    const orientation = () => {
      const vertical = innerHeight > innerWidth
      $('#rotate').hidden = !vertical
      if (vertical) pause()
    }
    orientation()
    window.addEventListener('resize', orientation)
    window.addEventListener('blur', pause)
    window.addEventListener('pagehide', pause)
    document.addEventListener('freeze', pause)
    $('#bindings').innerHTML = [
      ['Move', 'Left stick'],
      ['Look', 'Drag anywhere'],
      ['Grab a surface', 'Hold L / R'],
      ['Target / release', 'Lock'],
      ['Attack', 'Strike'],
      ['Jump or thrust', 'Tap / hold Jump'],
      ['Break free', 'Tap Escape'],
      ['Dash', 'Hold Boost'],
      ['Rebuild or refill', 'Hold Build / Refill'],
      ['Orders, map and drone', 'Actions ☰'],
      ['Switch Scout', 'Actions › Scout'],
      ['Pause and settings', 'Ⅱ'],
    ]
      .map(([label, key]) => '<div>' + label + '<kbd>' + key + '</kbd></div>')
      .join('')
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  })
  const compass = $('#compass div')
  const ticks = Array.from({ length: 32 }, (_, i) => {
    const el = document.createElement('i')
    el.textContent = i % 4 ? '·' : directions[i / 4]
    compass.append(el)
    return el
  })
  const labels = landmarks.map(([name, x, z, y]) => {
    const el = document.createElement('span')
    el.textContent = name
    $('#labels').append(el)
    return { el, pos: vec(x, y, z) }
  })
  const ctx = $('#map').getContext('2d')
  function map(p, yaw) {
    ctx.resetTransform()
    ctx.clearRect(0, 0, 440, 400)
    ctx.translate(220, 191)
    ctx.scale(1.14, 1.14)
    ctx.beginPath()
    ctx.moveTo(-R, north)
    ctx.lineTo(R, north)
    ctx.arc(0, arcZ, R, 0, PI)
    ctx.closePath()
    ctx.lineWidth = 5
    ctx.strokeStyle = '#f2dcb1'
    ctx.stroke()
    ctx.fillStyle = '#5c979e'
    ctx.fillRect(-37, -124, 10, 202)
    ctx.fillStyle = '#ceb68e99'
    for (const h of w.houses) {
      if (h.destroyed) continue
      ctx.save()
      ctx.translate(h.x, h.z)
      ctx.rotate(-h.yaw)
      ctx.fillRect(-h.W * 0.5, -h.D * 0.5, h.W, h.D)
      ctx.restore()
    }
    ctx.fillStyle = '#ffcc68'
    camera.updateMatrixWorld()
    const occupied = []
    for (const { el, pos } of labels) {
      ctx.fillRect(pos.x - 3, pos.z - 3, 6, 6)
      const v = pos.clone().project(camera)
      el.hidden = v.z >= 1 || v.z < 0 || abs(v.x) > 0.96 || abs(v.y) > 0.96
      if (el.hidden) continue
      const width = el.textContent.length * 7.6 + 20
      const x = clamp((v.x + 1) * innerWidth * 0.5, width * 0.5 + 4, innerWidth - width * 0.5 - 4)
      const y = (1 - v.y) * innerHeight * 0.5
      let rise = 0
      while (occupied.some(([a, b, d]) => abs(a - x) < (d + width) * 0.5 + 4 && abs(b - y + rise) < 32))
        rise += 33
      if (rise > 132 || y - rise < 60) {
        el.hidden = true
        continue
      }
      el.style.left = x + 'px'
      el.style.top = y - rise + 'px'
      el.style.setProperty('--stem', rise + 'px')
      occupied.push([x, y - rise, width])
    }
    minimap(w, ctx)
    ctx.font = 'bold 20px Georgia'
    ctx.fillText('N', -7, -145)
    ctx.translate(clamp(p.x, -181, 181), clamp(p.z, -138, 163))
    ctx.rotate(yaw)
    ctx.beginPath()
    ctx.moveTo(0, -10)
    ctx.lineTo(7, 8)
    ctx.lineTo(0, 5)
    ctx.lineTo(-7, 8)
    ctx.closePath()
    ctx.fillStyle = '#fff'
    ctx.fill()
  }
  let frames = 0,
    prev = performance.now(),
    lastHint = '',
    lastArea = '',
    lastTime = ''
  function update(state) {
    frames++
    const now = performance.now()
    if (now - prev > 540) {
      const r = fx.renderer.info.render
      $('#debug').textContent =
        Math.round((1000 * frames) / (now - prev)) +
        ' FPS  ·  ' +
        presets[config.quality] +
        '\n' +
        r.calls +
        ' calls  ·  ' +
        r.triangles.toLocaleString() +
        ' tris\n' +
        fx.target.width +
        ' × ' +
        fx.target.height +
        ' px\n' +
        camera.position
          .toArray()
          .map((v) => v.toFixed(1))
          .join('   ') +
        ' m   ·   ' +
        (w.hunt?.live.length || 0) +
        ' Titans'
      frames = 0
      prev = now
    }
    if (!playing) return
    main.classList.toggle('opening', w.hunt.intro.active)
    if (w.hunt.intro.active) return
    const { drone, yaw, prompt, gas } = state,
      p = drone ? camera.position : state.pos
    fieldHud(w, state)
    const next = drone ? 1 : w.hunt.active ? 2 : 0
    if (next !== mode) {
      mode = next
      $('#hints').innerHTML =
        mode === 2
          ? '<kbd>Q / E</kbd> Reel <kbd>Tab</kbd> Lock <kbd>LMB</kbd> Strike <kbd>R</kbd> Replace <kbd>T / Y</kbd> Orders <kbd>V</kbd> Drone <kbd>J</kbd> Leave'
          : modeText[mode]
    }
    const area =
      landmarks.find(([, x, z]) => hypot(x - p.x, z - p.z) < 11)?.[0] ||
      (!inside(p.x, p.z, -8)
        ? 'Outer Valley'
        : p.y > 46
          ? 'Wall Maria'
          : abs(p.x + 32) < 9
            ? 'Canal Walk'
            : abs(p.z) < 23 && abs(p.x) < 22
              ? 'Market Plaza'
              : abs(p.x) < 9
                ? 'Gate Street'
                : p.z < -81
                  ? 'Garrison Quarter'
                  : p.x > 0
                    ? 'East Ward'
                    : 'West Ward')
    const zone = drone ? 'Drone · ' + Math.round(p.y) + ' m' : area
    const header = drone ? 'Wall Maria' : w.periodName
    if (zone !== lastArea) $('#location strong').textContent = lastArea = zone
    if (header !== lastTime) $('#location small').textContent = lastTime = header
    for (let i = 0; i < 32; i++) {
      const a = (i * PI) / 16 - yaw
      ticks[i].style.left = 142 + Math.atan2(sin(a), cos(a)) * 136 + 'px'
    }
    if (lastHint !== prompt) {
      $('#prompt').innerHTML = prompt ? '<kbd>E</kbd>  ' + prompt : ''
      lastHint = prompt
    }
    $('#gas').hidden = gas >= w.avatar.style.gas - 0.02 || drone || w.hunt.active
    $('#gas meter').max = w.avatar.style.gas
    $('#gas meter').value = gas
    if (!$('#maps').hidden) map(p, yaw)
  }
  return {
    config,
    notify,
    update,
    pause,
    get playing() {
      return playing
    },
    get started() {
      return started
    },
  }
}
