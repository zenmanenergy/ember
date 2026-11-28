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

| Input | Action |
|---|---|
| Arrow keys, mouse at screen edge, middle mouse drag | Move the camera |
| Mouse wheel | Zoom |
| Space | Jump to your Hearth |
| Left click / drag | Select units (drag a box), or click a building |
| Shift + click / drag | Add to the selection |
| Double click | Select all your units of that type on screen |
| Right click | Attack an enemy, hunt a deer, move, gather, build, farm or drop off (whatever is under the cursor); with a building selected, set its rally point |
| Q W E R T, A D F G H | The panel buttons: build with villagers, train or advance with a building (Shift for 5), use abilities |
| Drag (placing a Palisade) | Lay a wall from the first tile to the last |
| Click (after Lightning) | Pick where the lightning strikes (right click or Esc cancels) |
| S | Stop |
| Ctrl + 1-9, then 1-9 | Save and select control groups (press twice to jump to it) |
| Minimap (bottom left) | Left click or drag to look there, right click to send the selected units (or set a rally point) |
| Unit portraits (selection panel) | Click to select just that unit, Shift + click to drop it, Ctrl + click for all of that type |
| Esc | Cancel placing a building or picking a spot, or clear the selection |
| F1 / F2 / F3 / F4 | Tile grid / unit paths / fog on-off (view only) / debug info (frame rate, ping, data rate) |
| Resign (top bar) | Give up the match (click twice to confirm) |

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
