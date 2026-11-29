# Ember

A browser-based multiplayer real-time strategy game. Start with a campfire in the Prehistoric era and grow through the ages.

Live at: https://games.socrates.guru/ember/

## Run it on your laptop (Windows)

You need Node.js 20 or newer (check with: node -v).

1. Open a Command Prompt in the repo folder and install packages:

   ```
   npm install
   ```

2. Start the game server and the client dev server together:

   ```
   npm run dev
   ```

3. Open http://localhost:5173/ember/ in two browser tabs. Create a game in one, join with the code in the other, then press Start game in the first tab.

   To play against the computer instead, create a game, press Add computer player (pick Easy, Normal or Hard first) and press Start game. The host can change a computer player's difficulty or remove it (×) before starting. Up to 8 players in all, people and computer players together.

   Press Ctrl+C in the Command Prompt to stop.

If your connection drops during a game (or you reload the page), the game reconnects by itself and puts you back in your seat. Your seat is held for 2 minutes in a match and 30 seconds in a lobby. Leave gives your seat up.

## Other commands

| Command | What it does |
|---|---|
| npm test | Runs the map, simulation, economy, combat, era, AI, snapshot codec, reconnect and atlas tool tests |
| npm run typecheck | Checks TypeScript types in Shared, Server, Client and the tools |
| npm run headless -- --ai hard,normal | Plays an AI vs AI match with no graphics, as fast as possible, and prints how it went (see tools/headless/README.md) |
| npm run stress | Runs 8 players at full population (1,200 units) fighting, and checks server tick time and bandwidth against the budgets. Add -- --ai normal for computer players too |
| npm run atlas | Packs the sprite art in art-source/ into Client/public/assets and reports what's still missing (see tools/atlas/README.md) |
| npm run build | Builds the client (Client/dist) and server (Server/dist/main.js) |
| npm start | Runs the built server; open http://localhost:3101/ember/ |

## Controls

The keys follow Empire Earth where Ember has the same thing.

| Input | Action |
|---|---|
| Mouse at the screen edge, arrow keys, middle mouse drag | Move the camera (edge scrolling works best in full screen) |
| Mouse wheel, [ and ] | Zoom |
| Full screen (top bar) or Alt + Enter | Full screen on or off. In Chrome and Edge, hold Esc for 2 seconds to leave |
| Left click / drag | Select units (drag a box), or click a building |
| Shift or Ctrl + click / drag | Add a unit to the selection, or remove it |
| Double click a unit | Select all your units of that type in view (Shift adds them to the selection) |
| Right click | Attack an enemy, hunt a deer, move, gather, fish, build, farm or drop off (whatever is under the cursor); with a building selected, set its rally point |
| Right click your transport (land units selected) | Board it |
| Right click land (loaded transport selected) | Sail to the coast there and put everyone ashore (U unloads at the nearest shore) |
| Panel letters | Each panel button shows its letter (Shift trains 5); M shows the next page when a panel has more than 15 buttons. Villagers build: N Settlement, C Town Center, E House, S Stockpile, G Garden, M Farm, R Granary, B Barracks, A Archery Range, Y Temple, T Tower, W Palisade, Q Stone Wall, D Gate, L Stable, O Hospital, U University, F Fortress, X Siege Factory, K Dock, V Tank Factory, J Airport, Z AA Gun, and the wonders (B Tower of Babylon, Z Temple of Zeus, L Library of Alexandria, R Pharos Lighthouse, C Coliseum, I Ishtar Gates). Town Center: C Villager, D Canine Scout, W and S heroes (up to the War Hero and Field General), N Advance, U Upgrade (Settlement to Town Center to Capitol). Barracks: C sword line, S spear line, J javelin line, B Barbarian, V Viking, T Sampson, Q gun line (Arquebus to Doughboy), A Partisan. Archery Range: R Rock Thrower, L bow line, X Crossbow, A mounted archers, E Elephant Archer, N Hand Cannoneer and Trench Mortar, G Elite Guard, S Sharpshooter and Sniper, M Machine Gun, R Grenade Launcher. Stable: M Horseman and Cataphract, L Bronze Cavalry and Knight, Z Persian Cavalry, E War Elephant, M Cuirassiers, Z Carabineer and Dragoon. Temple: R Priest, O Prophet. Siege Factory: R rams, T stone throwers, catapults and trebuchets, B Ballista, S siege towers, T Basilisk, Serpentine and Howitzer, B Culverin and Bronze Cannon, O Bombard and Artillery, A AT Gun. Tank Factory: L Light Tank, V Heavy Tank, F Flak Halftrack. Airport: F Fighter, G Fighter-Bomber, B Bomber (right-click sends a sortie, Stop sends planes home; with the Airport itself selected, right-click sends every plane parked on it). Dock: F Fishing Boat, T Transport, W War Raft, G Galley, R Frigate, B Battleship, N Submarine, A AA Cruiser. Research buttons take the first free letter of their name. Abilities: R War Cry, B Battle Cry, V Convert, W Shield Wall, L Plague, R Rally |
| P | Stop |
| H | Select your Town Center and jump to it (again: the next one) |
| Space | Jump to the latest attack alert (your Town Center if there's none) |
| Tab (Shift + Tab adds) | Next idle villager |
| , (comma; Shift adds) | Next idle soldier |
| . (period) | Follow the selected unit with the camera (moving the camera stops it) |
| Ctrl + letter | Select your next building of that kind, using the build letters (Ctrl + B: Warrior Camp, Ctrl + C: Town Center). No Ctrl + W, since that closes the tab; Ctrl + T only works in full screen |
| Ctrl + 1-9 | Save the selection as a control group |
| Shift + 1-9 | Add the selection to a control group |
| 1-9 | Select a control group (press twice to jump to it) |
| Alt + 1-9 | Select a control group and jump to it |
| Drag (placing a Palisade or Stone Wall) | Lay a wall from the first tile to the last. A Gate can go in a gap or straight onto one of your wall segments |
| Click (after Lightning, Convert or Plague) | Pick the spot or the unit (right click or Esc cancels) |
| Minimap (bottom left) | Left click or drag to look there, right click to send the selected units (or set a rally point) |
| Unit portraits (selection panel) | Click to select just that unit, Shift + click to drop it, Ctrl + click for all of that type |
| Esc | Cancel placing a building or picking a spot, or clear the selection |
| F1 / F2 / F3 / F4 | Tile grid with the tile under the mouse highlighted / unit paths / fog on-off (view only) / debug info (frame rate, ping, data rate) and the controls list (both hidden at start) |
| Enter | Chat to everyone in the match: type, then Enter to send or Esc to cancel. While typing, recent messages stay up and the game's keys are off |
| Resign (top bar) | Give up the match (click twice to confirm) |
| Results (top bar) | The end-of-match stats again, after Keep watching. Appears once you're out or the match is over |

## Trying a full 8 player battle

To see how the game runs with 1,200 units on your laptop, start the server with EMBER_STRESS set. In PowerShell:

```
$env:EMBER_STRESS = "1"; npm run dev
```

Create a game, add 7 computer players and start: every player begins at full population, armies marching on the middle. Press F4 to see the frame rate. Close that PowerShell window afterwards (the setting lasts until it's closed). Never set EMBER_STRESS on the live server.

## Project layout

- Client - browser game (Vite + PixiJS)
- Server - Node game server (websockets, rooms, simulation)
- Shared - code used by both: map generation, game rules, message types
- tools - dev script, sprite atlas tool, headless AI match runner
- art-source - raw sprite exports from PixelLab
- docs - style guide, sprite spec, build stages, deploy instructions

See docs/style-guide.md for the rules this code follows.
