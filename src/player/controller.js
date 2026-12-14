import { immersion, inCanal, waterline } from '../world/hydraulics.js'
import { controls } from '../ui/touch.js'
import { setGate } from '../combat/breach.js'
import { pursuit, steer, bank } from '../odm/flight.js'
import { Hunt } from '../combat/hunt.js'
import { pose } from '../scouts/squad.js'
import * as T from 'three'
import {
  vec,
  canvas,
  texture,
  mesh,
  clamp,
  damp,
  smoothstep,
  abs,
  hypot,
  min,
  max,
  sin,
  cos,
  PI,
} from '../core/math.js'
import { time } from '../materials/surfaces.js'
import { cobbles, lift, fieldHeight } from '../world/layout.js'
import { Ambience } from '../audio/ambience.js'
import { hud } from '../ui/hud.js'

export function controller(w, titleSet) {
  const { avatar, physics: ph, scene, camera, fx } = w
  const audio = new Ambience(),
    keys = new Set(),
    pos = avatar.root.position
  const s = { pos, yaw: 0, pitch: -0.13, drone: false, gas: 100, prompt: '', grounded: true }
  const vel = vec(),
    dPos = vec()
  let yaw = 0,
    pitch = -0.116,
    speed = 43,
    transition = null,
    steps = 0,
    riding = null,
    ring = 0,
    action = null,
    jumpAge = 0,
    drag = false
  const target = new T.PerspectiveCamera(),
    start = vec(),
    end = vec()
  const c = canvas(128),
    grad = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, '#000000b5')
  grad.addColorStop(1, '#00000000')
  c.fillStyle = grad
  c.fillRect(0, 0, 128, 128)
  const shade = mesh(
    scene,
    new T.PlaneGeometry(1.43, 1.13),
    new T.MeshBasicMaterial({ map: texture(c), transparent: true, depthWrite: false }),
  )
  const footSupport = {},
    up = vec(0, 0, 1),
    normal = vec()
  shade.rotation.x = -PI / 2
  shade.position.copy(pos)
  shade.position.y += 0.017
  const cast = shade.clone()
  cast.scale.set(0.58, 2.7, 1)
  cast.material = shade.material.clone()
  cast.visible = false
  scene.add(cast)
  function release() {
    gear.release()
  }
  function pause() {
    pad?.clear()
    keys.clear()
    release()
    drag = false
  }
  function play(battle = false) {
    avatar.root.traverse((o) => (o.castShadow = false))
    titleSet.visible = false
    pos.set(1.92, 0.04, 22.2)
    avatar.root.rotation.y = 0
    fx.renderer.shadowMap.needsUpdate = true
    if (battle) quest(battle === 'boss')
    camera.fov = ui.config.fov
    camera.updateProjectionMatrix()
    playerCamera(target, 0)
    camera.position.copy(target.position)
    camera.quaternion.copy(target.quaternion)
  }
  const ui = hud(w, { pause, start: play }, audio)
  const game = (w.hunt = new Hunt(w, ui, audio, vel)),
    a = game.hero,
    gear = a.gear
  const pad = controls(
    w,
    ui,
    s,
    (dx, dy) => {
      if (!ui.playing || transition || game.intro.active) return
      leavePortrait()
      const speed = ui.config.sensitivity * 0.000048
      yaw += dx * speed
      pitch = clamp(
        pitch - dy * speed * (ui.config.invert ? -1 : 1),
        s.drone ? -1.567 : -1.15,
        s.drone ? 1.56 : 1.03,
      )
    },
    () => {
      if (ui.playing && !s.drone && !transition && !riding && !game.intro.active) game.slash()
    },
  )
  let portraitView = null
  function quest(duel = false) {
    if (transition || s.drone || riding) return
    leavePortrait()
    release()
    if (!game.active) {
      pos.set(1.3, 0.01, 93)
      if (duel) {
        setGate(w, true)
        audio.boom()
      }
      keys.clear()
      action = null
      s.prompt = ''
      s.jet = false
      yaw = s.yaw = duel ? Math.atan2(-25, 44) : PI
      pitch = s.pitch = duel ? 0.504 : 0.01
      zoom = 4.47
      lockBlend = camBank = dolly = 0
      chase.setScalar(0)
      avatar.root.rotation.y = duel ? -yaw : PI
    }
    game.toggle(duel, !duel)
    s.grounded = true
  }
  function leavePortrait() {
    if (!portraitView) return
    ;({ yaw, pitch, zoom } = portraitView)
    portraitView = null
    fx.focusDistance.value = 0
    document.querySelector('#hud').classList.remove('portrait')
  }
  function focus() {
    if (portraitView) {
      leavePortrait()
      return
    }
    if (s.drone || riding || transition || gear.active || game.active) return
    portraitView = { yaw, pitch, zoom }
    const front = Math.PI - avatar.root.rotation.y - 0.32
    yaw += Math.atan2(sin(front - yaw), cos(front - yaw))
    pitch = -0.078
    zoom = 1.038
    document.querySelector('#hud').classList.add('portrait')
  }
  function switchMode() {
    if (transition || riding) return
    const out = s.drone
    if (!out) {
      s.oldYaw = s.yaw
      s.oldPitch = s.pitch
      s.yaw = yaw = 0
      const factor = clamp(63 / ui.config.fov, 1, 1.46) * max(1, 1 / camera.aspect)
      dPos.set(0, min(760, 318 * factor), 255 * factor)
      s.pitch = pitch = -Math.atan2(dPos.y, dPos.z - 5)
    } else {
      s.yaw = yaw = s.oldYaw
      s.pitch = pitch = s.oldPitch
    }
    release()
    transition = { from: camera.position.clone(), rot: camera.quaternion.clone(), age: 0 }
    s.drone = !s.drone
    s.prompt = ''
  }
  function breach(quiet = false) {
    if (abs(pos.z - 154) < 1.61 && abs(pos.x) < 10) {
      ui.notify('Step clear of the gateway')
      return
    }
    setGate(w, !w.breach)
    if (w.breach) audio.boom()
    if (!quiet) ui.notify(w.breach ? 'Outer gate breached' : 'Outer gate restored')
  }
  function interact() {
    action = null
    s.prompt = ''
    if (s.drone || transition || riding) return
    const nearby = (x, z, r = 2.65) => hypot(pos.x - x, pos.z - z) < r
    for (const door of w.doors) {
      if (!door.destroyed && pos.y < 2.81 && nearby(door.x, door.z, 2.31)) {
        s.prompt = (door.open ? 'Close ' : 'Open ') + (door.hatch ? 'cellar' : 'door')
        action = () => {
          if (nearby(door.x, door.z, 0.97) && door.open) {
            ui.notify('Step away from the threshold')
            return
          }
          door.open = !door.open
          door.col.on = !door.open
          audio.voice(233, 89, 0.071, 0.4, 0, 'triangle')
        }
        return
      }
    }
    if (pos.y < 3 && nearby(w.bellAt.x, w.bellAt.z, 3.52)) {
      s.prompt = 'Ring chapel bell'
      action = () => {
        game.noise(320)
        ring = 5
        audio.bell()
      }
      return
    }
    if (nearby(lift.x, lift.z, 3.6) && (pos.y < 1 || pos.y > 49.5)) {
      const level = pos.y > 40 ? 50 : 0
      if (abs(ph.liftY - level) > 1) {
        s.prompt = 'Call lift'
        action = () => {
          riding = { to: level, aboard: false }
        }
      } else {
        s.prompt = level ? 'Descend to street' : 'Ascend Wall Maria'
        action = () => {
          riding = { to: 50 - level, aboard: true }
          pos.set(lift.x, level, lift.z)
          vel.set(0, 0, 0)
          release()
        }
      }
    }
  }
  function grappleStart(i) {
    if (s.drone || transition || riding || a.dead || a.held) return
    if (!gear.fire(i)) {
      ui.notify(gear.gas < 3 ? 'Gas empty' : 'Aim at a surface within 60 m')
      return
    }
    audio.voice(750, 125, 0.075, 0.27, 0, 'triangle')
    game.noise(42)
  }
  window.addEventListener('keydown', (e) => {
    if (!ui.playing || e.repeat) return
    const k = e.code
    if (k === 'Tab' || k === 'Space') e.preventDefault()
    if (game.intro.active) {
      if (k === 'KeyJ') {
        quest()
        return
      }
      if (!['Space', 'Enter', 'Tab', 'KeyV'].includes(k)) return
      e.preventDefault()
      game.intro.finish(true)
      playerCamera(target, 0)
      camera.position.copy(target.position)
      camera.quaternion.copy(target.quaternion)
      if (k === 'Space' || k === 'Enter') return
    }
    if (k === 'KeyC') focus()
    else leavePortrait()
    keys.add(k)
    if (k === 'KeyV') switchMode()
    if (k === 'KeyJ') {
      quest()
      return
    }
    if (k === 'KeyL' || (k === 'KeyT' && !game.active)) {
      w.setTime((w.period + 1) % 5)
      ui.notify(w.periodName)
    }
    if (k === 'KeyB' && !game.active) breach()
    if (s.drone || transition || riding || a.dead) return
    if (a.held) {
      if (k === 'Space') game.escape()
      return
    }
    if (k === 'KeyQ') grappleStart(0)
    if (k === 'KeyE') {
      if (action) action()
      else grappleStart(1)
    }
    if (k === 'Space' && s.grounded) {
      const wet = immersion(pos, time.value) > 0
      vel.y = wet ? 9.9 : 7.25
      jumpAge = 0
      s.grounded = false
      if (wet) splash(0.65)
      else audio.step(cobbles(pos.x, pos.z))
    }
    if (/^Digit[1-6]$/.test(k)) game.select(+k.at(-1) - 1)
    game.command(k)
  })
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code)
    if (e.code === 'KeyQ') gear.release(0)
    if (e.code === 'KeyE') gear.release(1)
  })
  window.addEventListener('blur', () => {
    keys.clear()
    release()
    drag = false
  })
  window.addEventListener('mousemove', (e) => {
    if (game.intro.active || !ui.playing || transition || (!document.pointerLockElement && !drag)) return
    const sensitivity = ui.config.sensitivity * 0.000021
    yaw += e.movementX * sensitivity
    pitch = clamp(pitch - e.movementY * sensitivity, s.drone ? -1.567 : -1.15, s.drone ? 1.56 : 1.03)
  })
  window.addEventListener('mousedown', (e) => {
    if (!ui.playing || game.intro.active || e.target.closest?.('#pad')) return
    if (e.button === 0) {
      drag = true
      if (!s.drone && !transition && !riding && !portraitView) game.slash()
    }
    if (e.button === 2) {
      leavePortrait()
      grappleStart(1)
    }
  })
  window.addEventListener('contextmenu', (e) => {
    if (ui.playing) e.preventDefault()
  })
  window.addEventListener('mouseup', (e) => {
    if (e.button === 2) gear.release(1)
    if (e.button === 0) drag = false
  })
  window.addEventListener('wheel', (e) => {
    if (game.intro.active) return
    if (!s.drone && ui.playing) zoom = clamp(zoom * Math.exp(e.deltaY * 0.002), 0.67, 7.8)
    if (s.drone && ui.playing) {
      speed = clamp(speed * Math.exp(-e.deltaY * 0.0021), 3, 185)
      ui.notify('Flight speed · ' + Math.round(speed) + ' m/s')
    }
  })
  const key = (k) => Number(keys.has(k))
  const dir = vec()
  let travelled = 0
  function splash(strength) {
    w.wake?.(pos, strength)
    if (audio.ctx && audio.enabled) {
      audio.noise('lowpass', 640, 0.28 * strength, 0.28)
      audio.noise('bandpass', 2850, 0.17 * strength, 0.38)
    }
  }
  function movement(dt) {
    const depth = immersion(pos, time.value)
    const forward = key('KeyW') - key('KeyS') + (pad?.axis.y || 0),
      right = key('KeyD') - key('KeyA') + (pad?.axis.x || 0),
      run = key('ShiftLeft') || key('ShiftRight')
    const headingYaw = s.yaw,
      b = s.drone ? s.pitch : 0
    dir.set(
      sin(headingYaw) * cos(b) * forward + cos(headingYaw) * right,
      sin(b) * forward,
      -cos(headingYaw) * cos(b) * forward + sin(headingYaw) * right,
    )
    if (s.drone) {
      dir.y += key('KeyE') - key('KeyQ')
      dir.clampLength(0, 1)
      dPos.addScaledVector(dir, dt * speed * (run ? 3 : 1))
      dPos.y = clamp(dPos.y, fieldHeight(dPos.x, dPos.z) + 0.64, 890)
      return
    }
    if (riding) {
      const dy = clamp(riding.to - ph.liftY, -dt * 10, dt * 10)
      ph.liftY += dy
      w.lift.position.y = ph.liftY
      if (riding.aboard) pos.y = ph.liftY + 0.05
      if (abs(ph.liftY - riding.to) < 0.02) {
        riding = null
        audio.bell(0.026)
      }
      return
    }
    dir.clampLength(0, 1)
    if (a.held) return
    jumpAge += dt
    const thrust = key('Space') && !s.grounded && jumpAge > 0.17
    const dash = run && (game.active || gear.active)
    const jet = (s.jet = !a.dead && gear.gas > 0 && (thrust || dash))
    a.grounded = s.grounded
    gear.pull(dt, jet, thrust || dash)
    const hook = gear.hooks.find((h) => h.on)
    if (!hook) a.flank = 0
    if (!a.dead && (dir.lengthSq() || hook || game.lock || jet)) {
      let heading = game.lock
        ? end.subVectors(game.aim, pos)
        : hook
          ? end.subVectors(hook.at, pos)
          : jet
            ? end.set(sin(s.yaw), 0, -cos(s.yaw))
            : dir
      if (!s.grounded && vel.lengthSq() > 49 && !a.cut) {
        const blend = game.lock ? 0.53 : 0.79
        heading = end.copy(heading).normalize().lerp(vel.clone().normalize(), blend)
      }
      const angle = Math.atan2(-heading.x, -heading.z) - avatar.root.rotation.y
      avatar.root.rotation.y += Math.atan2(sin(angle), cos(angle)) * (1 - Math.exp(-15 * dt))
    }
    if (a.dead) {
      vel.multiplyScalar(Math.exp(-(s.grounded ? 6 : 0.35) * dt))
    } else if (
      !hook &&
      (s.grounded || (!game.active && jumpAge < 0.85 && vel.length() < 11)) &&
      !jet &&
      a.hit < 0.2
    ) {
      const maxV = (run ? 7.2 : game.active ? 4.65 : 1.93) * a.style.speed * (game.boost ? 2 : 1)
      vel.x = damp(vel.x, dir.x * maxV, s.grounded ? 18 : 3.6, dt)
      vel.z = damp(vel.z, dir.z * maxV, s.grounded ? 18 : 3.6, dt)
    } else {
      const factor = a.style.speed * (game.boost ? 1.68 : 1)
      if (gear.wall) {
        vel.y = dir.lengthSq() ? Math.max(vel.y, 6) : 0.18
      }
      const locked = hook?.b.owner && game.lock === hook.b.owner
      if (locked && game.aim === game.lock.nape) {
        pursuit(a, game.lock, hook, right, dt, s.yaw)
        if (game.aim.y > pos.y + 1.76 && hook.age < 0.42) vel.y += dt * 14.2
      }
      if (hook && !gear.wall) steer(vel, dir, gear.axis, dt, (locked ? 16 : 32) * factor)
      else vel.addScaledVector(dir, dt * (gear.wall ? 39 : 24) * factor)
      if (jet && dash)
        vel.addScaledVector(
          end.set(sin(s.yaw) * cos(s.pitch), sin(s.pitch) + 0.22, -cos(s.yaw) * cos(s.pitch)),
          dt * 47 * factor,
        )
      if (jet && thrust) vel.y += dt * 42 * factor
      vel.multiplyScalar(Math.exp(-dt * (hook ? 0.082 : 0.148))).clampLength(0, 34 * factor)
    }
    if (depth > 0) {
      const drag = Math.exp(-dt * min(1, depth) * 8)
      vel.x *= drag
      vel.z *= drag
      if (vel.y < 0) vel.y *= drag
    }
    vel.y = max(-42, vel.y - (gear.wall ? 0 : hook ? 9.2 : 20.8) * dt)
    const impact = vel.y
    const oldX = pos.x,
      oldZ = pos.z
    const prevGround = s.grounded
    const { hit, ceiling } = ph.move(pos, vel.x * dt, vel.y * dt, vel.z * dt)
    if ((hit && vel.y <= 0) || ceiling) vel.y = 0
    a.grounded = s.grounded = hit && vel.y <= 0
    const lower = ph.ground(pos.x, pos.z, pos.y)
    if (prevGround && vel.y <= 0 && lower < pos.y && pos.y - lower < 0.37) {
      pos.y = lower
      s.grounded = true
      vel.y = 0
    }
    travelled = hypot(pos.x - oldX, pos.z - oldZ)
    const submerged = immersion(pos, time.value)
    if (submerged && !depth) {
      splash(clamp(-impact / 7, 0.45, 1.85))
      steps = 0
    }
    if (!submerged && s.grounded && !prevGround && impact < -12) {
      a.roll = 0.55
      game.impact(pos, 1.35)
    }
    if (
      !s.grounded &&
      vel.length() > 17 &&
      travelled < dt * hypot(vel.x, vel.z) * 0.37 &&
      game.shake < 0.05 &&
      !gear.wall
    ) {
      game.shake = 0.17
      game.effects.emit(pos, 'stone', 5, 0.25)
      vel.x *= 0.37
      vel.z *= 0.37
    }
    bank(a, dt)
    if (s.grounded) steps += travelled
    if (steps > (run ? 1.76 : 0.74) || (!prevGround && s.grounded)) {
      steps = 0
      if (submerged) {
        if (prevGround) splash(run ? 0.61 : 0.36)
      } else audio.step(cobbles(pos.x, pos.z) || pos.y > 4)
    }
  }
  const chase = vec(),
    sight = vec(),
    previousView = new T.Quaternion()
  let camBank = 0,
    lockBlend = 0,
    dolly = 0
  let boom = 4.4,
    zoom = 4.47
  function playerCamera(cam, dt) {
    previousView.copy(cam.quaternion)
    const h = s.pitch
    start.copy(pos)
    const shoulder = clamp((zoom - 1.2) / 3.27, 0, 1)
    start.y += (portraitView ? 1.59 : 1.61) + shoulder * 0.1
    end.set(sin(s.yaw) * cos(h), sin(h), -cos(s.yaw) * cos(h))
    const lock = game.lock?.live && !portraitView
    const cut = sin((PI * a.cut) / 0.36) * a.trailSide
    const roll = portraitView ? 0 : -0.142 * a.tilt + 0.036 * cut
    camBank = damp(camBank, roll, 8, dt)
    lockBlend = damp(lockBlend, +!!lock, 13, dt)
    const rush = portraitView ? 0 : smoothstep(vel.length(), 4, 28)
    const forward = vel.dot(end)
    const side = vec(cos(s.yaw), 0, sin(s.yaw))
    // A short lag lets the Scout pull to the outside of the frame on a turn.
    const drag = side.clone().multiplyScalar(vel.dot(side) * -0.052)
    drag.y = -0.033 * vel.y
    chase.lerp(drag.clampLength(0, 1.15).multiplyScalar(rush), 1 - Math.exp(-8 * dt))
    dolly = damp(
      dolly,
      rush * (0.34 + 0.014 * forward) -
        0.46 * Math.abs(cut) -
        (game.cinema ? 1.24 : 0) -
        lockBlend * rush * 0.87,
      game.cinema ? 29 : 8,
      dt,
    )
    const offset = side
      .multiplyScalar((0.59 + 0.32 * lockBlend + 0.17 * cut) * shoulder)
      .addScaledVector(chase, shoulder)
    const desired = end
      .clone()
      .multiplyScalar(-zoom - dolly * shoulder)
      .add(start)
      .add(offset)
    if (game.duel && game.active && !portraitView) desired.y = Math.max(desired.y, pos.y + 1.15)
    const ray = desired.clone().sub(start).normalize()
    let range = max(0.08, ph.ray(start, desired, 0.225) - 0.067)
    if (ray.y < -0.05) {
      range = min(range, (start.y - ph.ground(pos.x, pos.z, pos.y) - 0.28) / -ray.y)
    }
    boom = min(range, dt ? damp(boom, range, game.cinema ? 21 : 10, dt) : range)
    cam.position.copy(start).addScaledVector(ray, boom)
    cam.position.y = max(ph.ground(cam.position.x, cam.position.z, pos.y) + 0.28, cam.position.y)
    if (inCanal(cam.position.x, cam.position.z)) cam.position.y = max(cam.position.y, waterline + 0.27)
    cam.rotation.set(
      h + game.shake * 0.042 * sin(time.value * 71),
      -s.yaw + game.shake * 0.03 * cos(time.value * 91),
      0,
      'YXZ',
    )
    if (game.lock?.live && !portraitView) {
      sight.copy(cam.position).addScaledVector(end, cam.position.distanceTo(game.aim))
      sight.lerp(game.aim, lockBlend * (gear.active ? 0.91 : 1))
      cam.lookAt(sight)
    }
    if (!portraitView) cam.rotateZ(camBank)
    if (!portraitView && lockBlend > 0.001 && !transition) {
      const change = previousView.angleTo(cam.quaternion)
      if (change > 0) cam.quaternion.slerp(previousView, 1 - Math.min(1, (8.2 * dt) / change))
    }
    fx.focusDistance.value = portraitView ? boom : 0
    avatar.root.visible = boom > (zoom < 1.24 ? 0.465 : 0.98)
  }
  function update(dt) {
    travelled = 0
    const playing = ui.playing
    if (!ui.started && titleSet.visible) {
      avatar.root.rotation.y += dt * 0.31
    }
    if (playing && game.intro.active) {
      playerCamera(target, 0)
      game.intro.update(dt, target)
    } else if (playing) {
      dt = s.drone ? dt : game.clock(dt)
      if (!s.drone && game.lock?.live && !portraitView) {
        const d = game.aim.clone().sub(pos)
        const delta = Math.atan2(d.x, -d.z) - yaw
        const limit = (gear.active ? 6.1 : 13) * dt
        yaw += clamp(Math.atan2(sin(delta), cos(delta)), -limit, limit)
        pitch = clamp(Math.atan2(d.y - 1.71, hypot(d.x, d.z)), -1.39, 1.46)
        if (gear.active) {
          const mix = 1 - smoothstep(d.length(), 2.5, 8)
          pitch += mix * (clamp(pitch * 0.53, -0.34, 0.44) - pitch)
        }
      }
      s.jet = false
      s.yaw = damp(s.yaw, yaw, 24, dt)
      s.pitch = damp(s.pitch, pitch, 24, dt)
      if (!transition && dt > 0) movement(dt)
      if (!s.drone && !transition && dt > 0) game.update(dt, keys, s.jet)
      s.gas = gear.gas
      s.speed = vel.length()
      fx.rush.value = s.drone ? 0 : clamp((s.speed - 14) / 24, 0, 1)
      interact()
      if (s.drone) {
        avatar.root.visible = true
        target.position.copy(dPos)
        target.rotation.set(s.pitch, -s.yaw, 0, 'YXZ')
      } else playerCamera(target, dt)
      if (transition) {
        transition.age += dt
        const t = smoothstep(transition.age, 0, 1.88)
        camera.position.lerpVectors(transition.from, target.position, t)
        camera.position.y += sin(PI * t) * 53
        camera.quaternion.slerpQuaternions(transition.rot, target.quaternion, t)
        if (t >= 1) transition = null
      } else {
        camera.position.copy(target.position)
        camera.quaternion.copy(target.quaternion)
      }
      camera.fov = damp(
        camera.fov,
        portraitView
          ? 36
          : ui.config.fov + (game.active && game.duel ? 8 : 0) + fx.rush.value * 12 - (game.cinema ? 10 : 0),
        game.cinema ? 25 : 8,
        dt,
      )
      camera.updateProjectionMatrix()
      if (ring > 0) {
        ring = max(0, ring - dt)
        w.bell.rotation.x = sin(ring * 6.1) * ring * 0.125
      }
      for (const d of w.doors) {
        d.amount = damp(d.amount, +d.open, 9, dt)
        d.hinge.rotation.y = d.yaw + d.amount * 1.52
      }
      const ground = ph.ground(pos.x, pos.z, pos.y, footSupport)
      const roof = footSupport.object
      normal.set(0, 1, 0)
      if (roof?.pitch && !roof.flat) {
        const slope = roof.pitch * Math.sign((pos.x - roof.x) * roof.c - (pos.z - roof.z) * roof.s)
        normal.set(roof.c * slope, 1, -roof.s * slope).normalize()
      }
      shade.quaternion.setFromUnitVectors(up, normal)
      shade.position.copy(pos)
      shade.position.y = ground + 0.067
      shade.visible = pos.y - ground < 0.69
      cast.visible = shade.visible && pos.y < 0.21
      const a = Math.atan2(w.sun.position.x, w.sun.position.z)
      cast.position.copy(shade.position)
      cast.position.x -= sin(a) * 0.83
      cast.position.z -= cos(a) * 0.83
      cast.material.opacity = w.period === 3 ? 0.23 : 0.74
      cast.rotation.z = a
    }
    const h = max(0, camera.position.y - 35)
    scene.fog.density = max(0.00121, 0.00239 / (1 + h * 0.00338))
    avatar.update(
      ui.started && (!playing || s.drone) ? 0 : dt,
      playing && !s.drone ? travelled / Math.max(dt, 0.001) : 0,
      !s.grounded,
      ui.started ? ph : null,
      pose(a, game.active || !!a.cut),
    )
    if (playing && !s.drone) {
      gear.draw(game.elapsed)
      a.trails.update(a, dt)
    }
    if (ui.started) audio.update(time.value, camera.position, w.breach)
    w.batch.update(
      camera.position.x,
      camera.position.y,
      camera.position.z,
      ui.config.quality,
      false,
      fx.renderer.shadowMap.needsUpdate ? null : camera,
    )
    ui.update(s)
    if (playing) pad?.update()
    return s.drone
  }
  return { s, update, ui, vel }
}
