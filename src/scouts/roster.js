import * as T from 'three'
import { scout } from '../player/scout.js'
export const roster = [
  {
    name: 'Kael',
    role: 'Rookie',
    special: 'Adrenaline Burst',
    hint: 'Surge forward for four seconds',
    speed: 1,
    damage: 1,
    gas: 110,
    regen: 10,
    mass: 1,
    coat: 0xa36937,
    skin: 0xe9ad85,
    hair: 0x493027,
    iris: 0x589c8d,
    cut: 1,
    freckles: true,
    cloak: '#315a3f',
  },
  {
    name: 'Rin',
    role: 'Ace',
    special: 'Whirlwind',
    hint: 'Spin through nearby targets',
    speed: 1.25,
    damage: 0.91,
    gas: 95,
    regen: 16,
    mass: 0.86,
    coat: 0x536985,
    skin: 0xe6af93,
    hair: 0x252037,
    iris: 0x8da6db,
    cut: 4,
    feminine: true,
    cloak: '#376366',
  },
  {
    name: 'Captain Voss',
    role: 'Veteran',
    special: 'Deadly Precision',
    hint: 'Slow time and strike an exposed nape within 32 m',
    speed: 0.87,
    damage: 1.55,
    gas: 100,
    regen: 8,
    mass: 1.26,
    coat: 0x433638,
    skin: 0xb77758,
    hair: 0x968378,
    iris: 0x719999,
    cut: 0,
    beard: true,
    older: true,
    cloak: '#414f43',
  },
  {
    name: 'Ori',
    role: 'Tactician',
    special: 'Signal Flare',
    hint: 'Mark weak spots and rally the squad',
    speed: 1.04,
    damage: 0.92,
    gas: 102,
    regen: 11,
    mass: 0.96,
    coat: 0x956332,
    skin: 0x9e6246,
    hair: 0x322020,
    iris: 0xa78a35,
    cut: 3,
    freckles: true,
    cloak: '#597244',
  },
  {
    name: 'Dr. Maren',
    role: 'Scientist',
    special: 'Net Launcher',
    hint: 'Immobilise one giant for five seconds',
    speed: 0.96,
    damage: 0.95,
    gas: 106,
    regen: 12,
    mass: 0.94,
    coat: 0xcac3a4,
    skin: 0xf1c899,
    hair: 0x8e3822,
    iris: 0x699542,
    cut: 5,
    feminine: true,
    older: true,
    cloak: '#46665e',
  },
  {
    name: 'Teo',
    role: 'Sharpshooter',
    special: 'Thunder Spear',
    hint: 'Launch a heavy shock bolt at the reticle or lock',
    speed: 1.09,
    damage: 1.16,
    gas: 92,
    regen: 9,
    mass: 1.05,
    coat: 0x365460,
    skin: 0xc2855c,
    hair: 0xb48744,
    iris: 0x547493,
    cut: 2,
    cloak: '#254947',
  },
].map((s, id) => ({ ...s, id }))

// Each archetype has one owner. A swap transfers the dressed rig including its cloth.
export function company(scene) {
  const suits = []
  return (id) => {
    const root = new T.Group()
    scene.add(root)
    const actor = {
      root,
      select(id) {
        if (actor.suit?.root.parent === root) root.remove(actor.suit.root)
        actor.style = roster[id]
        const suit = (actor.suit = suits[id] ??= scout(new T.Group(), actor.style))
        root.add(suit.root)
        suit.root.traverse((o) => {
          if (o.isMesh) o.castShadow = false
        })
      },
      update(dt, speed, air, terrain, pose) {
        actor.suit.update(dt, speed, air, terrain, pose, root)
      },
    }
    actor.select(id)
    return actor
  }
}
