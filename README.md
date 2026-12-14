<p align="center">
  <a href="https://shiganshina-district.brawlverse-rooms.workers.dev/">
    <img src="crest.svg" width="116" height="120" alt="Shiganshina District crest">
  </a>
</p>

<h1 align="center">Shiganshina District</h1>
<p align="center"><strong>Six Scouts. Ten waves. One gate to rebuild.</strong></p>
<p align="center">
  <a href="https://shiganshina-district.brawlverse-rooms.workers.dev/"><b>Play in your browser ↗</b></a> ·
  <a href="#controls">Controls</a> · <a href="#run-locally">Run locally</a> · <a href="LICENSE">MIT License</a>
</p>

The first kick opens the south gate. While your squad holds the street, you can swing over the wall, bring down the Colossus and race back to help seal the breach. Or leave the bell quiet and explore a town of 281 houses from the rooftops.

| ![The Colossus looking over the wall](docs/gate.jpg) | ![Two Scouts closing on the nape](docs/flight.jpg) |
|:---:|:---:|
| **Begin Hunt** · Hold the gate through up to ten waves | **Face the Colossus** · Take the fight outside |
| ![Scout on a pitched roof](docs/roofs.jpg) | ![Scout wading in the canal](docs/canal.jpg) |
| **Free Roam** · Cross the roofs or fly in drone view | **The canal** · Wade between the quays |

## First flight

Pick a Scout and start a hunt. Lock on, fire a cable above you, then release as you pass the anchor. Use the second hook to turn behind your target. Strike the nape while carrying speed. Against the Colossus, cripple both legs first and watch for steam. Once it falls, hold **F** at the gate marker with your surviving squad to rebuild.

## Controls

| Action | Keyboard and mouse |
|---|---|
| Move and look | WASD and mouse |
| Jump or thrust · Boost | Space · Shift |
| Reel left or right | Hold Q or E, release to coast |
| Lock on · Strike · Replace blades | Tab · Left click · R |
| Choose Scout · Special | 1–6 · X |
| Focus target · Regroup | T · Y |
| Supply or rebuild | Hold F |
| Drone · Map · Hunt | V · M · J |
| Settings · Performance | P · F3 |

**On mobile**, rotate to landscape. Move with the left stick and drag open space to look. Tap Lock and hold L or R to swing. The gear menu adjusts button size, opacity and graphics. Start with Medium.

### Mobile gameplay

| ![Rin grappling towards the south gate with both hooks](docs/mobile-hooks.jpg) | ![Captain Voss jumping over Gate Street in free roam](docs/mobile-free.jpg) |
|:---:|:---:|
| **Hunt** · Dual hooks and target lock | **Free Roam** · Jump and boost |

Captured in Chrome with an 844 × 390 landscape touch viewport.

## Run locally

Use Node.js 22.12+ and a WebGL2 browser.

~~~sh
npm ci
npm run dev
~~~

Open the URL printed by Vite. Run `npm test` for the physics and gameplay checks. Run `npm run build` to produce the static site in `dist/` and the self-contained game in `release/Shiganshina.html`.

With Chrome installed and Vite running on port 5173, try these browser checks.

~~~sh
GAME_URL=http://localhost:5173 node tests/canal.mjs
GAME_URL=http://localhost:5173 node tests/roofs.mjs
GAME_URL=http://localhost:5173 node tests/arm-clearance.mjs
GAME_URL=http://localhost:5173 node tests/high-fps.mjs
npm run hunt
~~~

## Inside the game

- [World generation](src/world) builds the houses, canal, countryside and walls. The canal uses a mirrored camera, travelling waves and a pool of splash particles.
- [Movement](src/player) and [grappling](src/odm) use custom collision and spring forces. Roof contact follows the tile pitch.
- [Combat](src/combat) coordinates the squad, waves, destruction and gate repairs. The game uses Three.js, vanilla ES modules and Web Audio.
- The optional film scripts use FFmpeg. The hunt and road edits expect your own soundtrack at `release/The-Last-Belltower.mp3`. That track is separate from the game's procedural sound.

## Credits

Built by [Jatin Pandey](https://github.com/JayDev-27) with OpenAI Codex. An unofficial fan project inspired by *Attack on Titan*. No affiliation with the creators or publishers.

The original project code is released under the [MIT License](LICENSE). [Three.js](docs/THREE-LICENSE.txt) carries its own MIT notice. The project license covers no third-party franchise rights.
