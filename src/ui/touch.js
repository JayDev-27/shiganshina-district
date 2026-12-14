export const touchDevice = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0
const icon = {
  pause: 'M8 5v14m8-14v14',
  menu: 'M4 6h16M4 12h16M4 18h16',
  aim: 'M12 2v5m0 10v5M2 12h5m10 0h5M12 4a8 8 0 1 1 0 16 8 8 0 1 1 0-16M11 12h2',
  strike: 'M3 21 19 5l2-2-1 6L8 18M4 13l7 7M4 4l6 6m4 4 7 7m-2-8-7 7',
  jump: 'M5 12l7-8 7 8m-14 7 7-8 7 8',
  boost: 'M4 6l7 6-7 6m9-12 7 6-7 6',
  skill: 'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z',
  reel: 'M12 3v18M5 8l7-5 7 5M5 14l7-5 7 5',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15',
}
const symbol = (name) => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + icon[name] + '"/></svg>'
const button = (k, label, img) =>
  '<button data-key="' +
  k +
  '" aria-label="' +
  label +
  '">' +
  (img ? symbol(img) : '') +
  '<span>' +
  label +
  '</span></button>'
export function controls(w, ui, state, look, slash) {
  if (!touchDevice) return null
  const hud = document.querySelector('#hud')
  const pad = document.createElement('div')
  pad.id = 'pad'
  hud.append(pad)
  pad.innerHTML =
    '<div id="stick"><i></i></div><div id="toolbar">' +
    button('pause', 'Pause', 'pause') +
    button('menu', 'Actions', 'menu') +
    '</div>' +
    button('KeyQ', 'L', 'reel') +
    button('KeyE', 'R', 'reel') +
    button('ShiftLeft', 'Boost', 'boost') +
    button('Space', 'Jump', 'jump') +
    button('Tab', 'Lock', 'aim') +
    button('strike', 'Strike', 'strike') +
    button('KeyX', 'Skill', 'skill') +
    button('KeyF', 'Use') +
    button('Enter', 'Skip') +
    '<div id="actions" hidden>' +
    [
      ['KeyT', 'Focus'],
      ['KeyY', 'Regroup'],
      ['KeyR', 'Reload'],
      ['KeyV', 'Drone'],
      ['KeyM', 'Map'],
      ['KeyL', 'Light'],
      ['KeyJ', 'Hunt'],
      ['scout', 'Scout'],
      ['KeyB', 'Gate'],
      ['full', 'Full screen'],
    ]
      .map((a) => button(...a))
      .join('') +
    '</div>'
  const find = (k) => pad.querySelector('[data-key="' + k + '"]')
  const stick = pad.querySelector('#stick'),
    actions = pad.querySelector('#actions'),
    fingers = new Map()
  const send = (code, down) =>
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, cancelable: true }))
  const axis = { x: 0, y: 0 }
  const move = (p, e) => {
    if (p.key === 'stick') {
      const r = stick.getBoundingClientRect(),
        x = e.clientX - r.left - r.width / 2,
        y = e.clientY - r.top - r.height / 2
      const len = Math.hypot(x, y),
        m = Math.max(len, r.width * 0.34)
      axis.x = len < 5 ? 0 : x / m
      axis.y = len < 5 ? 0 : -y / m
      stick.firstElementChild.style.transform =
        'translate(' + axis.x * r.width * 0.31 + 'px,' + -axis.y * r.width * 0.31 + 'px)'
    } else if (p.key === 'look') {
      look(e.clientX - p.x, e.clientY - p.y)
      p.x = e.clientX
      p.y = e.clientY
    }
  }
  function up(id) {
    const p = fingers.get(id)
    if (!p) return
    fingers.delete(id)
    p.button?.classList.remove('held')
    if (p.key === 'stick') {
      axis.x = axis.y = 0
      stick.firstElementChild.style.transform = ''
    } else if (p.code) send(p.code, false)
  }
  function clear() {
    for (const id of fingers.keys()) up(id)
    actions.hidden = true
  }
  pad.onpointerdown = (e) => {
    e.preventDefault()
    const button = e.target.closest('button'),
      key = button?.dataset.key || (stick.contains(e.target) ? 'stick' : 'look')
    if (button?.disabled) return
    if (key === 'pause') {
      clear()
      ui.pause()
      return
    }
    if (key === 'menu') {
      actions.hidden = !actions.hidden
      return
    }
    if (!actions.hidden) {
      actions.hidden = true
      if (key === 'look') return
    }
    if (key === 'full') {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
      else if (document.documentElement.requestFullscreen)
        document.documentElement.requestFullscreen().catch(() => ui.notify('Full screen unavailable'))
      else ui.notify('Full screen unavailable')
      return
    }
    if ([...fingers.values()].some((p) => p.key === key)) return
    pad.setPointerCapture(e.pointerId)
    const p = { key, button, x: e.clientX, y: e.clientY }
    fingers.set(e.pointerId, p)
    button?.classList.add('held')
    if (key === 'strike') slash()
    else if (key === 'stick' || key === 'look') move(p, e)
    else {
      p.code = key === 'scout' ? 'Digit' + (((w.avatar.style.id + 1) % 6) + 1) : key
      send(p.code, true)
    }
  }
  pad.onpointermove = (e) => {
    const p = fingers.get(e.pointerId)
    if (p) move(p, e)
  }
  pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = (e) => up(e.pointerId)
  pad.oncontextmenu = (e) => e.preventDefault()
  window.addEventListener('blur', clear)
  window.addEventListener('resize', clear)
  const label = (key, value) => {
    const span = find(key).querySelector('span')
    if (span.textContent !== value) span.textContent = value
  }
  function update() {
    const g = w.hunt
    if (pad.classList.contains('drone') !== state.drone) {
      pad.classList.toggle('drone', state.drone)
      for (const key of ['KeyT', 'KeyY', 'KeyR', 'KeyJ', 'scout']) find(key).disabled = state.drone
    }
    pad.classList.toggle('battle', g.active)
    label('KeyQ', state.drone ? 'Down' : 'L')
    label('KeyE', state.drone ? 'Up' : state.prompt ? 'Use' : 'R')
    label('Space', g.hero.held ? 'Escape' : 'Jump')
    label('KeyV', state.drone ? 'Return' : 'Drone')
    label('KeyJ', g.active ? 'Leave' : 'Hunt')
    label('KeyX', g.special ? Math.ceil(g.special) + 's' : 'Skill')
    label('KeyF', g.supply ? 'Refill' : 'Build')
    find('KeyF').hidden = state.drone || !(g.supply || (g.repair.ready && !g.repair.sealed && g.repair.near))
    find('Tab').classList.toggle('active', !!g.lock)
    for (const k of ['KeyQ', 'KeyE'])
      find(k).classList.toggle('active', g.hero.gear.hooks[+(k === 'KeyE')].on)
  }
  return { axis, clear, update }
}
