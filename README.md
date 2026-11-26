# Coins & Scimitars — a pocket turn-based RPG (PWA)

No build step, no dependencies. Just static files.

## Files
- `index.html` — the whole game (HTML, CSS, JS)
- `manifest.webmanifest` — makes it installable
- `sw.js` — service worker for offline play
- `icons/` — app icons

## Play / install on your phone
A service worker needs HTTPS (or localhost), so host the folder somewhere static:

- **GitHub Pages:** push the folder to a repo → Settings → Pages → deploy from branch.
- **Netlify Drop:** drag the folder onto app.netlify.com/drop.
- **Local test:** `python3 -m http.server 8000` then open http://localhost:8000.

Then on the phone:
- **Android (Chrome):** menu → *Install app* / *Add to Home screen*.
- **iPhone (Safari):** Share → *Add to Home Screen*.

## Updating
When you change any file, bump `CACHE` in `sw.js` (e.g. `coins-scimitars-v2`) so installed copies refresh.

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
