# Build stages

Each stage ends with something playable or testable.

## Stage 1 - Foundation (done)

- Project structure: Client, Server, Shared, tools, docs, deploy.sh
- Seeded symmetric map generation for 2, 4 and 8 player layouts, with identical start kits (berries, stone, deer, tree line)
- Map hash check so every client confirms it built the same map as the server
- Node server: serves the client, websocket at /ember/ws, room codes, lobby, host starts the match, 20 Hz tick loop, ping
- Client: menu and lobby, PixiJS isometric renderer with chunked terrain and culling, placeholder objects and Hearths, camera (keys, screen edge, middle drag, wheel zoom, Space to go home), F1 grid, F4 debug info

## Stage 2 - Units and movement (done)

- Authoritative server simulation at 20 Hz in Shared/src/sim: each player starts with 4 villagers, 3 club fighters, 2 rock throwers and 1 runner
- Pathfinding: A* with string pulling, region labels, group moves along a leader path, formation slots, steering, separation, stuck recovery
- Commands (move, stop) checked by the server: you can only order your own units
- Per-player delta snapshots: only units you can see, only what changed; idle armies cost almost nothing
- Fog of war enforced on the server; the client draws it (black, explored, visible) and F3 only changes the picture
- Client interpolation about 100 ms behind the server, so movement is smooth at any frame rate
- Selection: click, box drag, Shift to add, double click for all of a type on screen, Esc, control groups (Ctrl+1-9, 1-9, press twice to jump)
- Right click to move with a marker, selection panel with a Stop button, F2 shows paths
- Measured: 1200 units (8 players × 150) at 3.7 ms per tick on average, 8.8 ms at the 99th percentile, against a 50 ms budget

## Stage 3 - Economy (done)

- Food, wood and stone. Everyone starts with 200 food, 250 wood, 100 stone, a Hearth and 10 units
- Trees (100 wood), berry bushes (125 food) and stone outcrops (250 stone). Used-up ones disappear and free the ground
- Villagers gather, carry up to 10, walk to the nearest drop-off (Hearth or Stockpile) and go back; when a node runs out they move to the next one nearby; groups spread over neighboring nodes
- Buildings are real entities: Hearth (trains villagers, houses 20), Hut (houses 10), Stockpile (drop-off), Garden (endless food, one farmer), Warrior Camp (trains club fighters, rock throwers, runners)
- Placement preview (green or red) snapped to tiles; only on explored, open, dry ground; paid when placed; several villagers build faster
- Training queues of up to 5, cancel for a full refund, training pauses while the population is full
- Rally points, including onto a resource so new villagers start gathering
- Resource and population bar, selection panel with build and train buttons (Q W E R), S to stop
- Right-click does the obvious thing: gather, build, farm, drop off, or move
- Enemy buildings you've seen stay on your map until you see they're gone
- Camera scrolling moved to arrows, screen edge and middle drag, so letters are free for commands
- Measured: 560 gathering units at 1.3 ms per tick; the movement test with 1200 units still at about 4 ms

## Stage 4 - Combat (done)

- Every unit and building has health; armor takes a flat amount off each hit, but a hit always does at least 1
- Melee (club fighter, runner, villager) and ranged (rock thrower, 5 tiles, thrown rocks that home in on the target)
- Right-click an enemy unit or building to attack it; a red marker shows the target
- Idle soldiers attack enemies that come near, chase a short way, then go back to where they stood; a soldier that gets hit fights back
- You can only attack what your side can see
- Buildings take damage (unfinished ones are weaker) and are destroyed at zero health, freeing their ground and their housing
- Deer roam the map as wild animals. Villagers hunt them (right-click), then carry the food home from the carcass (100 food); soldiers just kill them
- Health bars on anything hurt or selected, health in the selection panel, bodies fall and fade out
- A player with no buildings and no villagers left is out; the last one standing wins. Resign (top bar, click twice) or leaving the match also puts you out
- Victory and Defeated screens with Keep watching and Leave; players who are out are crossed out in the top bar
- Protocol version 4
- Measured: two armies of 140 fighting at about 0.35 ms per tick on average

## Stage 5 - Eras (done)

- Advance from the Prehistoric to the Stone era at the Hearth (400 food, 300 wood, 200 stone, 60 s). Training at the Hearth waits meanwhile; Cancel refunds everything
- Everyone sees a notice when a tribe reaches a new era; the top bar shows your era; a golden burst plays at the Hearth
- Stone era buildings get new looks (the Hearth becomes a longhouse)
- New units: Spear Fighter (bonus against animals and heroes), Axe Warrior (strong against buildings), Bow Hunter (6.5 tiles), Shaman (heals nearby units, Lightning), Chieftain (hero, one at a time, War Cry)
- Lightning: pick a spot within 7 tiles; 40 damage to enemies and 60 to buildings in a 1.5-tile circle, ignoring armor; your own units are spared; 40 s cooldown. The shaman walks closer first if needed
- War Cry: your units within 6 tiles do 40% more damage for 12 s; 60 s cooldown
- New buildings: Hunter's Lodge (Bow Hunters), Shrine (Shamans), Watchtower (shoots enemies within 7 tiles, ignores animals), Palisade walls
- Walls: press on the first tile and drag to the last (up to 40 tiles); blocked tiles are skipped and the line stops when wood runs out; villagers build the line piece by piece. Wall pieces join up with their neighbors
- Buttons in two keyboard rows: Q W E R T, then A D F G H. Things from a later era show which era they need
- Protocol version 5

## Stage 6 - AI opponent (done)

- Computer players: the host adds them in the lobby (Add computer player), picks Easy, Normal or Hard for each, and can remove them. They show as AI in the lobby and the top bar
- The AI is just another player: it sends the same commands a person does, through the same checks, and only reacts to enemies its own side can see (it knows where each tribe started, which a person can work out from the symmetric map)
- What it does: puts idle villagers on whatever is most needed (berries, hunting, Gardens once wild food runs out, wood and stone), builds Huts before running out of room, Stockpiles next to far-off wood and stone, a Warrior Camp, then saves up and advances to the Stone era, then a Hunter's Lodge, Shrine and Watchtower
- Its army gathers in front of its Hearth and attacks the nearest tribe in waves, each one bigger than the last; new soldiers reinforce a wave that's out; a wave that's been mostly destroyed falls back; once a tribe's buildings are gone, small groups search the map for what's left
- It defends: home soldiers attack raiders, a wave far away is called back for a big attack, and outnumbered villagers fight back
- Shamans cast Lightning on bunched-up enemies and the Chieftain uses War Cry in fights (Normal and Hard)
- Easy thinks slowly, stops at 14 villagers, attacks late with small waves and doesn't use Shamans or the Chieftain; Hard attacks sooner, keeps a bigger army and more Shamans. Over batches of seeded matches Hard beats Normal about 2 to 1, and both always beat Easy
- Headless runner (npm run headless): AI vs AI matches with no graphics, reports winner, era times and tick times, saves a match log (every command) and replays it to check the simulation is deterministic
- Fixes found by the runner: villagers can be sent to a carcass whose hunters are gone (right-click did nothing before); units give up chasing a target they can't reach (before, hunters could be stuck forever on a deer boxed in by trees)
- Measured: 8 Normal AIs at 0.8 ms per tick on average, 4.3 ms at the 99th percentile (budget 10 ms); the AI itself takes about 0.05 ms per tick
- Protocol version 6

## Stage 7 - Art and polish (done)

- Atlas tool (npm run atlas): reads PixelLab exports from art-source/ (names as in the sprite spec), slices strips, grids and one-row-per-direction sheets into frames, trims them, packs them into atlas pages and writes a manifest the game loads. Warns about wrong sizes, frame counts, names and magenta where it doesn't belong, and reports how much of the spec is done. npm run atlas -- --sample packs generated test art to try it all before real art exists
- Team color: the atlas tool cuts the magenta parts out into a grey mask; the game tints the mask with the owner's color and draws it over the sprite, keeping the artist's shading (cheap: no shader, batching still works)
- Art arrives piece by piece: anything with sprites uses them, anything without keeps its placeholder drawing, and no art at all looks exactly like stage 6
- Unit animations from what each unit is doing: idle, walk, carry-walk, attack, chop, mine, forage, build, cast (when an ability fires), death (then fades); 8 directions, mirrored when only one side is drawn
- Buildings: era looks (hut_e1, hut_e2), foundation, half built, done, damaged; walls pick straight or post pieces by their neighbors; destroyed buildings leave rubble for 30 s
- Resources show how used up they are (full, half, low) and trees leave stumps; terrain uses its tile variations
- Effects: smoke and fire on damaged buildings, dust over building work, dust when units set off and when buildings fall, sparks on melee blows, impacts where projectiles land; lightning, healing and era bursts use their effect art when it exists. Each has a drawn fallback
- Projectiles: rocks spin, arrows follow their arc (the server now says what was thrown)
- Minimap: terrain and resources under the fog, units and buildings in player colors, the camera's view; click or drag to look, right click to send units or set a rally point; red rings where your things are under attack
- Unit cards: portrait, health bar and stats for one unit; a portrait per unit for a group (click to select one, Shift to drop, Ctrl for that type); cards for buildings, enemies and animals
- Build menu and train buttons show icons when they exist, and hovering one shows a card: cost, time, what it's for, and its stats
- Resource icons in the top bar when the UI art exists
- Protocol version 7

## Stage 8 - Deploy and scale (done)

- Reconnects: a person's seat belongs to the player, not the connection. If the connection drops, the seat is held (30 s in a lobby, 2 minutes in a match) and their units carry on with their last orders. The browser keeps trying and takes the seat back with a secret token; a page reload in the middle of a game does the same. Back in the match, the game is rebuilt from a full snapshot with your explored map, the enemy buildings you had scouted, eras, and who's out
- Players see "Connection lost - reconnecting..." over the frozen game (with Leave game), and everyone else sees who is reconnecting (top bar and lobby)
- Dead connections are noticed quickly: the server pings every 5 s and closes one that doesn't answer; the browser treats 6 s without a message during a match as a drop. A client that falls far behind on reading is dropped so it reconnects with a fresh snapshot
- Leaving on purpose (or not coming back in time) gives the seat up, which in a match counts as resigning
- Server restarts tell players their game has ended instead of leaving them stuck; deploy.sh checks /ember/status first and asks before ending games in progress (./deploy.sh --force skips the question)
- /ember/status: rooms, matches, players, connections, each match's tick time (p99 over the last minute) and unit count, memory
- Binary snapshots (protocol version 8): each unit sent as the change from what that connection last got. Full 8 player battle: about 200 KB/s per player as JSON, now 15-26 KB/s (budget 30)
- Server tick: fog of war only redraws sight circles that moved (it redrew everything every tick), and each unit's snapshot state is worked out once per tick instead of once per player. Same simulation results (the headless match fingerprints are unchanged), average tick time halved
- npm run stress: 8 players at full population (1,200 units) fighting in the middle, measuring server tick time and bandwidth per player against the budgets (--ai normal adds computer players). Measured: tick 2.9 ms average, 8.6-9.4 ms at the 99th percentile, 15-26 KB/s per player
- EMBER_STRESS=1 on a test server starts every player of the next match at full population, to check frame rates with 1,200 units in a real browser
- 8 player games: the top bar shows players as color chips (names on hover) so it fits; off-screen units skip animation work on the client
- F4 overlay shows the data rate received from the server
