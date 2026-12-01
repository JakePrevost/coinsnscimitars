# Coins & Scimitars — a pocket turn-based RPG (PWA)

A small, installable, offline-first RPG in the old-school MMO style. The interface is still hand-built HTML/CSS; the characters are low-poly **three.js** models standing on the flat OSRS-style stage, with just enough depth to feel solid.

## Screens
| | |
| --- | --- |
| ![Title screen](previews/title.png) | ![Battle](previews/battle.png) |
| ![Camp](previews/camp.png) | ![Cave battle](previews/cave.png) |
| ![Sword jab](previews/attack.png) | ![Giant rat](previews/rat.png) |

## Files
- `index.html` — game rules, UI, menus, save data, and hooks into the 3D layer
- `game3d.js` — three.js renderer, the knight, every monster, environments, animation and effects
- `vendor/three.module.min.js` — vendored three.js r160 (MIT; license in `vendor/three.LICENSE`), so the PWA works offline
- `previews/` — screenshots used in this README
- `manifest.webmanifest` — makes it installable
- `sw.js` — service worker; pre-caches the 3D bundle for offline play
- `icons/` — app icons

## Play / install on your phone
ES modules need a real origin, so open the game over HTTP (not `file://`):

- **Local test:** `python3 -m http.server 8000` inside this folder, then open http://localhost:8000.
- **GitHub Pages:** push the folder to a repo → Settings → Pages → deploy from branch.
- **Netlify Drop:** drag the folder onto app.netlify.com/drop.

Then on the phone:
- **Android (Chrome):** menu → *Install app* / *Add to Home screen*.
- **iPhone (Safari):** Share → *Add to Home Screen*.

> If WebGL or `game3d.js` is unavailable (for example when opening `index.html` from disk), the game automatically falls back to the original SVG sprites, so it stays playable.

## Updating
When you change any file, bump `CACHE` in `sw.js` (e.g. `coins-scimitars-v14`) so installed copies refresh.

## The 3D layer
### Default look: flat OSRS stage, 3D characters
- The battle/title stages keep the original CSS sky and grass (plus a faint tile grid). The canvas is transparent, so the backdrop stays flat and readable.
- A single **orthographic** camera renders the characters with almost no perspective distortion, flat Lambert shading and simple blob shadows. They read as solid 3D sprites in an old-school MMO scene, not as a 3D world.
- The cave uses the original CSS cave gradient; the camp card uses a flat dusk gradient. No terrain, trees or fog in the default mode.
- One WebGL renderer/canvas is reused and moved between `#titleStage`, `#stage` (battle) and `#campStage`, so switching screens never creates another context.
- No shadow maps. The default battle is roughly 90–170 draw calls and 2–3k triangles.

### Optional full diorama
Add `?style=diorama` to the URL (e.g. `index.html?style=diorama`) to switch to the larger 3D production:
- Perspective camera, low-poly sky, tiled ground, trees, rocks, clouds, fog.
- A sunlit glade, a lava-lit cave and a dusk camp with a tent and flickering fire.
- Metal becomes Phong-shaded and the battle runs at roughly 150–220 draw calls / 3–4k triangles.
Both modes share the same characters, animation and effects.

### Characters
All models are procedural geometry (boxes, low-segment cylinders, icosahedra, extruded shields/blades) built to read at phone size:
- **Knight:** great helm with three visor slits and a purple crest; layered platebody, pauldrons, fauld, platelegs, knee cops and boots; a black-and-gold kite shield; a curved scimitar. Metal colour follows the currently equipped tier (bronze → rune).
- **Monsters:** chicken, giant rat, cow, goblin (plus the horned warlord), skeleton with sword and round shield, hill/moss giant with a spiked club (chieftain gets a bone crown and war paint), lesser/greater demon (greater gets bat wings, fangs and a tail), and the green dragon with folded wings, horns, dorsal spikes and a lashing tail.
- Idle breathing, plume/wing sway, attack swings, casts, hit flinches, blocks, deaths and a prayer aura are all animated in `game3d.js`.

### Feedback
- Hit splats are DOM elements projected from the 3D monster's chest, so they stay anchored during camera drift.
- The block cue also projects onto the knight; the shield raises and sparks/ring fire on a successful block.
- Fire spells throw a glowing projectile with an impact burst; melee hits throw sparks and shake the camera on critical blocks.
- The camp panel renders a 3D portrait of the knight, so equipped gear is visible between fights.

### Tuning the visuals
- Tier palette: `TIERS` at the top of `game3d.js`.
- Hero proportions/shield/sword: `makeHero()`.
- Enemy silhouettes and colours: `makeChicken()`, `makeRat()`, `makeCow()`, `makeGoblin()`, `makeSkeleton()`, `makeGiant()`, `makeDemon()`, `makeDragon()`.
- Default flat framing: `frameShot()` and the CSS stage in `index.html`; battle positions are in `setView()`.
- Diorama props, textures and light presets: `buildGlade()`, `buildCave()`, `buildCampWorld()` and `buildWorld()`.
- To add a monster, build a rig with `finishFoe()` and add a `case` in `makeFoe()` plus a sprite entry in `FOES`/`BOSSES`.

## Tweaking the game
- Monsters and bosses: `FOES` and `BOSSES`; food in `FOOD`; metal tiers in `TIERS`, `WB`, `AB`, `PRICE` arrays in `index.html`.
- Difficulty scaling per floor: in `makeFoe()`.
- Level-up gains: in `win()`; player formulas `pAcc`, `pMax`, `pDef`.
- Shop: `supplies()` and `smith()`.

## Skills
Attack, Defence, Magic, Prayer and Hitpoints each level 1–99 on the classic XP curve.
- Attack: XP per melee damage. Gates scimitar tiers (Steel 5, Black 10, Mithril 20, Adamant 30, Rune 40).
- Defence: XP when attacked. Gates platebody tiers at the same levels.
- Magic: XP per cast + damage. Fire Bolt unlocks at 17, Fire Blast at 35.
- Prayer: bury bones at camp. More prayer points; Protect blocks more of a boss's hit.
- Hitpoints: starts at 10, trained by all damage dealt. Max HP = 2 × level.
Leveling speed: `XPM` in `index.html` (default 1.5).

## Death and progression
- On death you keep skills, equipment and your 3 most valuable supply items. You lose all coins, bones and other supplies.
- You respawn at the checkpoint for your section of floors (1, 6, 11, 16, ...). Bosses on every 5th floor act as walls.
- Use the − / + buttons at camp to train on any floor you've unlocked.
- Rare drops: 2% from monsters (`RARE`), 15% from bosses (`BOSS_RARE`), giving the next tier of scimitar or platebody. It only counts once your Attack/Defence meets the requirement.

## Prayers (toggle, drain per round)
Open **Prayers** in battle (free action). Active prayers drain points every enemy turn; at 0 they all switch off.
| Prayer | Level | Effect | Drain/round |
|---|---|---|---|
| Thick Skin | 1 | +Defence | 0.5 |
| Clarity of Thought | 3 | +Accuracy | 0.5 |
| Burst of Strength | 5 | +Max hit | 0.5 |
| Mystic Will | 8 | +Magic accuracy and damage | 0.5 |
| Protect from Melee | 12 | −50% damage (−30% bosses), improves with level | 1.5 |
Boost is +15%, rising to +25% at Prayer 25 and +35% at 45. Refill at the altar (free, at camp) or with prayer potions (shop / drops, uses a turn). Bones give 2.5× Prayer XP (`BONE_XP`).

## Blocking (critical hits only)
A monster hit that rolls in the top 15% of its damage range (e.g. 17+ when the max is 20) is a **critical**. Criticals deal 1.75× damage (`CRIT_MULT`) and trigger the block prompt: a ring shrinks onto a circle over your knight and the command pad becomes a big BLOCK button. Normal hits and misses show no prompt.
- Perfect (±90 ms): −90% damage (−65% on heavy attacks)
- Good (±200 ms): −50% (−30% heavy)
- Early / late / no tap: full critical damage
Heavy attacks (red ring, 10% of monster turns, 25% of boss turns) have a 1.5× higher max and a faster ring. The ring speeds up on deeper floors (1.1 s down to 0.65 s).
Tuning: `CRIT` (threshold, 0.85), `CRIT_MULT` (1.75), `BLOCK` windows, `FOE_DMG` (monster damage multiplier, 1.3).

## QA shortcuts
The game accepts read-only debug URLs, useful for screenshots:
- `?debug=battle&foe=goblin&gear=2`
- `?debug=battle&foe=giant&boss=1&cave=1`
- `?debug=camp&gear=6`
- add `&style=diorama` to any of the above to preview the full 3D environment
Gear is a tier index (0 bronze … 6 rune). `window.__game` exposes a few state/action hooks for automated tests.

## Credits
- three.js r160 — MIT.
- Pixelify Sans & Figtree — SIL Open Font License (loaded from Google Fonts).
- Game design and code in this folder are yours to modify.
