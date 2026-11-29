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
- Buttons in two keyboard rows: Q W E R T, then A D F G H. Things from a later era are hidden until you reach it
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

## After stage 8: selecting and pathing fixes

- Clicking a unit: the clickable area now covers the whole body (head to feet, a little wider than the figure, taller for heroes), instead of a small circle around the waist, so clicks on a head or shoulder no longer land on the ground. When zoomed out it never gets smaller than 16 × 18 pixels, and a left click up to 10 pixels off still picks the nearest unit. Right-click orders only allow 3 pixels, so a move next to an enemy doesn't turn into an attack. Drag boxes select a unit if they touch any part of it
- Units getting stuck, found by watching AI matches for units under orders that barely moved in 8 s (7 seeds, 4 players, 12-15 minutes each). Before: about 190 stalls and 140 give-ups in 3 matches. After: none in 6 of the 7 matches, and 4 short ones in the last (ten hunters queuing for one deer in a dead-end nook)
  - Crowds pushed units through the diagonal gap between two trees into a sealed pocket they could never leave. Collisions no longer push a unit into a different connected area, and units already in a pocket hop out
  - Villagers walking opposite ways through the same gap pushed nose to nose forever. Moving units now keep right when they bump into someone ahead
  - Several units heading for the same path corner shoved each other around it without ever touching it. A corner now counts as reached when close and the next stretch is clear
  - The stuck check measured movement, so units jiggling in place never counted as stuck. It now measures progress toward the next waypoint
  - Units sent to the same spot circled it; a plain move now stops when its spot is taken
- Gathering is a bit faster as a side effect (the 90 s wood test went from 60 to 90 wood with 3 villagers)
- Same tick budget (stress test p99 8.2 ms), replays still match, and four new tests, each of which fails on the old code
- Double click a unit to select all your units of that type in view, and Shift adds them to what's selected. The game now detects double clicks itself (two clicks within 450 ms on the same unit, or within 14 pixels), because the browser's double click is dropped on Windows if the mouse moves more than about 4 pixels between clicks. "In view" leaves out units hidden under the top bar, minimap or panels

## After stage 8: Empire Earth keys and full screen

- Full screen: a Full screen button in the top bar, or Alt + Enter. In Chrome and Edge the keyboard is locked while in full screen, so Esc and Ctrl shortcuts reach the game instead of the browser (hold Esc for 2 seconds to leave). Edge scrolling uses a 4 pixel strip in full screen (12 pixels in a window) and works over the HUD too, so moving the mouse against any screen edge scrolls, as in Empire Earth. Browser full screen from F11 counts too
- Panel buttons use a letter from the name, as in Empire Earth (B for the Warrior Camp, like EE's Barracks; E for the Hut, like EE's House), instead of the Q W E R T / A D F G H grid. Each button shows its letter. The letters live in Client/src/input/hotkey-map.ts; a new button with no letter there gets the first free letter of its name
- New global keys: P stop (was S), H Hearth, Space latest attack alert, Tab idle villager, comma idle soldier, period follow the selected unit, [ and ] zoom, Ctrl + letter selects your buildings of that kind
- Control groups: Shift + 1-9 adds to a group and Alt + 1-9 selects and jumps to it
- Ctrl + click now adds or removes one unit (as in Empire Earth) instead of selecting all of a type; double click still does that
- Not done yet: attack-move, patrol, stances, Delete to kill a unit and flares

## After stage 8: in-game chat and end-of-match stats

- Chat: Enter opens a box above the bottom panel, Enter sends to everyone in the match (players who are out can still talk), Esc cancels. New messages show in the sender's color for 10 seconds and fade; while typing, the last 50 stay up. Keys typed into the box never reach the game. The server strips control characters, caps messages at 200 characters, drops empty ones, allows 5 messages per 5 seconds per player and ignores chat in the lobby. Messages are shown as plain text, never HTML. "X is out of the game" lines also show there
- Stats screen, laid out like Empire Earth's, on the Victory or Defeated screen. Tabs:
  - Summary: result (Winner, Out at m:ss, Lost) and a score in four parts. Military is 10 per kill, 25 per building razed and 2 per animal hunted. Economy is 1 per 10 resources gathered. Epoch is 300 per era reached. Society is 20 per building and 5 per unit trained. Like EE's, the weightings only rank players against each other
  - Military: kills, losses, kills per loss, buildings razed and lost, peak army, and each soldier type trained
  - Economy: food, wood and stone gathered, total, animals hunted, villagers trained, peak villagers
  - Society: buildings finished by kind, units trained
  - Epochs: when each player reached each era
  - Timeline: a line graph of army, villagers, all units or resources gathered, one line per player in their color, sampled every 10 seconds
- The best value in each column is highlighted, unless everyone ties
- A player who is out sees the stats so far right away while the others play on, and the final stats replace them when the match ends. Keep watching closes the screen; the Results button in the top bar brings it back
- The simulation counts the totals itself (Shared/src/sim/stats.ts), so they are exact: in a 25 minute 3-AI test match, kills, losses and deaths all came to 154, and buildings razed equal buildings lost. The server adds the timeline (Server/src/match-stats.ts). A one hour 8-player match sends about 30 KB of stats once, at the end
- Protocol version 9: old clients are asked to refresh

## After stage 8: Empire Earth damage types

- Attacks now have a damage type (shock, pierce or arrow), units have armor against each type and a class, and attacks have +50% bonuses against some classes. Damage per hit = damage × bonus − armor for that type, at least 1. This is Empire Earth's system: every number in EE's Stone Age damage table fits it (for example their Spearman does 15 × 1.5 = 22 to a Clubman and 15 × 1.5 − 2 = 20 to a Rock Thrower)
- Units with an EE counterpart take EE's numbers, scaled the same for all (health × 0.5, damage and armor × 0.75, 2 s between hits), so the counters match EE. See docs/style-guide.md, "Damage types", for the full table
- In 8 against 8 fights on open ground, every counter holds: spears beat club fighters, axe warriors, rock throwers and runners; bow hunters beat spears; club fighters, axe warriors and rock throwers beat bow hunters. Rock thrower against bow hunter is nearly even, as in EE
- Unit cards show the damage type, armor by type, and who each unit is strong and weak against
- The AI's army mix is unchanged. In AI vs AI test matches the Normal AI beat the Hard AI in 3 of 3 seeds, but it also won 2 of 3 on the old numbers, so that weakness is older than this change


## After stage 8: four more ages, walls, new units and abilities, counter-picking AI

- Four more eras after the Stone era, advanced at the Hearth as before:

  | Era | Cost (food / wood / stone) | Advance time |
  |---|---|---|
  | Copper | 700 / 500 / 350 | 75 s |
  | Bronze | 1000 / 700 / 500 | 90 s |
  | Dark | 1300 / 900 / 650 | 100 s |
  | Middle | 1600 / 1100 / 800 | 110 s |

- Gold and iron were left out at this point: stone stood in for metal (added in the next update)
- New Stone era units: Slinger (cheap ranged, good against archers and throwers), Brute (smashes buildings, EE's Sampson role) and War Dog (fastest unit, long sight, hunts villagers and priests)
- 27 units from Copper to Middle, including horsemen, lancers, mounted archers, war elephants, rams, catapults and trebuchets. New classes: cavalry, lancer, horse_archer, elephant and siege. The Bronze era brings EE's mounted triangle: horsemen beat archers, spears beat horsemen, archers beat spears
- Upgrade lines: a new era turns your old units into their upgrade (Club Fighter to Mace Fighter to Short Sword to Long Sword, and so on) and keeps each unit's share of health. Queued units come out upgraded; cancelling refunds what you paid. Outdated units leave the train buttons
- Walls: the Stone Wall (900 health, 10 stone a segment, drag a line like the Palisade) and the Gate. A gate goes in a gap or straight onto one of your own wall segments, which it replaces. Your units walk through it; enemies can't
- New buildings: Stable (Copper), Healing House (Copper, heals hurt units within 6 tiles) and Siege Workshop (Bronze)
- Watchtowers get 35% more damage for each era after the one they were built for
- New abilities:
  - Priest, Convert: an enemy unit nearby joins your side. Heroes can't be converted. Counted in the stats as converted for you and lost for them
  - General (Bronze hero), Shield Wall: your units within 6 tiles get +3 armor against everything for 15 s
  - Prophet, Plague: enemies in a circle lose 3 health a second for a while, armor or not
  - King (Middle hero), Rally: your units within 6 tiles get back half their health at once
- Rams and heavy rams attack only buildings; catapults and trebuchets hurt everything within a small radius of where the stone lands, at half damage for everyone but the target
- The AI now counter-picks. It remembers the enemy units it has seen (fading with a 90 s half-life) and trains in proportion to how well each unit it can make does against that army, using the same damage rules as the game. It also builds every kind of military building, trains priests, heroes and siege, brings healers and rams with its attack waves, and uses every ability. Easy stops at the Copper era
- In AI vs AI test matches (seeds 3, 7, 11, 21, 33, 45), Hard beat Normal in 5 of 6, in 22 to 43 minutes, with both sides reaching the Bronze to Middle eras
- The results screen's Military tab has a Converted column
- Protocol version 10: old clients are asked to refresh

## After stage 8: gold, iron and ships

- Two new resources, gold and iron, shown in the top bar. Villagers mine them (gold 0.5 a second, iron 0.45) from gold and iron deposits (300 each at first, raised to 800 each in stage 19 so a long game can pay for all ten eras), up to 4 villagers at a time, and drop them off at the Hearth or a Stockpile
- Every start has a gold deposit and an iron deposit near the Hearth. More are scattered over rocky ground, with a few clusters in the open
- Costs now use them. Metal weapons take iron instead of stone, bows and priests take gold, riders take gold and iron, heroes take both. Advancing costs:

  | Era | Food | Wood | Stone | Gold | Iron | Time |
  |---|---|---|---|---|---|---|
  | Stone | 400 | 300 | 200 | - | - | 60 s |
  | Copper | 700 | 500 | 300 | 150 | - | 75 s |
  | Bronze | 1000 | 600 | 400 | 300 | 150 | 90 s |
  | Dark | 1300 | 800 | 500 | 450 | 300 | 100 s |
  | Middle | 1600 | 1000 | 600 | 600 | 450 | 110 s |

- Every map now has a lake in the middle (13% of the map's width across), with fish shoals (225 food, 2 boats at a time) on its deep water. Small ponds elsewhere are rarer than before
- The Dock (Stone era, 150 wood, 3 × 3): goes only on the coast of a lake with at least 40 tiles of water. It trains every ship and takes in the fishing catch. Ships come out onto the water
- Ships:

  | Ship | Era | Cost | Health | Attack |
  |---|---|---|---|---|
  | Fishing Boat | Stone | 60 wood | 60 | none. Fishes 1 food a second, carries 20 |
  | Transport | Copper | 125 wood | 160 | none. Carries 10 land units |
  | Galley | Copper | 110 wood, 30 gold | 150 | arrows 9, range 6.5 |
  | Trireme | Bronze | 120 wood, 40 iron | 180 | ram 20 (shock), melee |
  | Catapult Ship | Dark | 180 wood, 60 iron | 140 | stone 30, range 9, splash, ×3 against buildings |
  | War Galley | Middle | 120 wood, 40 gold | 200 | arrows 12, range 7 (upgrades the Galley) |

- The ships' rock-paper-scissors: galleys beat triremes, triremes beat catapult ships and boats, catapult ships beat galleys
- Land and water: melee soldiers can't hit ships and rams can't hit land units, but anything with range shoots across the shore both ways. Ships and land units don't push each other
- Transports: right-click your transport with land units selected to board (they walk to it). Right-click land with a loaded transport to sail to the nearest coast there and put everyone ashore, or press Unload (U) to land at the nearest shore. A sunk transport takes everyone aboard down with it. Units aboard still count toward population
- Hotkeys: Dock K; at the Dock, Fishing Boat F, Transport T, Galley and War Galley G, Trireme R, Catapult Ship C
- The AI builds a Dock on its nearest coast once it has 14 villagers, keeps 2 (Easy), 3 (Normal) or 5 (Hard) fishing boats, mines gold and iron by era, and rebuilds a lost Dock. Normal and Hard build warships once they see enemy ships (up to 4 and 8), counter-picking them with the same formula as the army, and send them after enemy ships on the same water
- The results screen's Economy tab has Gold and Iron columns
- Protocol version 11: old clients are asked to refresh

## After stage 8: farms, town centers, research, wonders, and units matched to Empire Earth

- Farms as in EE: from the Copper era, a Granary (125 wood) and Farms (50 wood, 2 × 2) placed near it. Gardens already built keep working; new ones can't be built after the Copper era
- Several town centers: a Settlement (125 wood, 25 stone, houses 5) can go anywhere and is a drop-off for everything. Upgrade it to a Town Center (houses 20), then the Town Center to a Capitol (houses 30, Bronze era). Town Centers and Capitols research and advance eras; a Settlement can't. Stone, gold and iron dropped at a Town Center count 20% more, at a Capitol 40%
- Research, 292 techs in all:
  - Unit lines upgrade by research instead of by era, as in EE (Clubman to Maceman to Short Sword to Long Sword and so on). Upgrading changes every unit of the line in the field, and the old unit can no longer be trained
  - Unit improvements (health, attack, speed, range), up to 5 per unit
  - Building techs: gathering boosts, tower and wall upgrades, Hospital, Temple and University techs, Fortress techs, dock techs
  - Heroes upgrade by era (Chieftain to King, General to Marshal)
- Wonders, from the Bronze era (800 stone, 600 gold, 400 iron, 3000 health, 4 × 4), each with its EE power:
  - Tower of Babylon: converts every enemy unit in a circle
  - Temple of Zeus: your units regain 1% of their health a second
  - Library of Alexandria: shows every enemy building
  - Pharos Lighthouse: shows all water
  - Coliseum: +25% population for you, -10% for enemies
  - Ishtar Gates: double health for your walls, gates and towers
- Wonder victory: a wonder standing for 10 minutes wins the game. The top bar counts it down for everyone
- Units match EE's roster up to the Middle Ages with EE's stats, scaled the same way for every unit (health × 0.5, damage and armor × 0.75, speed × 0.12, ranged range + 3, training time × 0.5, EE's costs and population). New: Canine Scout (detects Vikings), Sampson, Stone Thrower, Siege Tower and Heavy Siege Tower, Elephant Archer, Barbarian, Viking (stealthy), Persian Cavalry, Ballista, Marshal (Battle Cry: enemy damage -40%), and EE's ships (War Raft, then galleys, frigates and battleships in three steps). Battleships aim at the ground and miss what moves
- Units EE retires with no newer version can't be trained once their age has passed (units in the field stay): Rock Thrower from the Copper age, Sampson from the Bronze age, War Elephant and Elephant Archer from the Middle Ages. Line units go away when their upgrade is researched
- Removed (no EE counterpart): Runner, Axe Warrior, Bow Hunter, Shaman, Trireme, Catapult Ship and War Galley
- Damage per hit now uses EE's own unit-against-unit tables (Shared/src/data/units/matchups.ts): all 538 pairs EE tables from the Stone to the Middle Ages hit exactly EE's damage × 0.75. Pairs EE never tables keep the class bonuses. tools/ee-check/compare.ts checks the data against EE
- Starting resources: 200 food, 250 wood, 100 stone, 50 gold, 50 iron
- The panel shows 15 buttons at a time; M shows the next page. U upgrades a town building
- AI: researches unit upgrades, economy techs and improvements (Easy only unit upgrades), builds a Granary and Farms from the Copper era, puts more villagers on gold and iron from the Copper era, and scouts with the Canine Scout. A wave that gives up on a target it can't reach now tries it again after a minute (it used to skip it for good, which could leave a beaten tribe's last building standing)
- Protocol version 12: research and wonder timer messages, building health in snapshots

## After stage 8: the Renaissance to World War I, and planes

- Four more ages, to ten in all: Renaissance (7), Imperial (8), Industrial (9) and World War I (10). Their costs and research times are estimates that continue the climb of the earlier ages
- 50 more units, matched to EE's roster and stats from the Renaissance to WW1 with the same scaling as the earlier units. Branded EE units have generic names (for example the Arquebus, Musketeer, Grenadier, Doughboy, Machine Gun, Light and Heavy Tank, AT Gun, Howitzer, Fighter, Fighter-Bomber, Bomber, Ship of the Line, Ironclad, Dreadnought, Submarine and AA Cruiser)
- A new damage type, gun, for firearms. Units have armor against it (EE's "missile" armor is counted as pierce)
- EE's unit-against-unit tables for epochs 7 to 10, planes against anti-aircraft, and the later ships are in matchups.ts. tools/ee-check/compare.ts checks 1,149 pairs and none are more than 20% off
- Lines retire as in EE: once a later unit in a line can be trained, the earlier ones go (for example the Crossbowman goes in the Imperial age)
- New buildings in WW1:
  - Tank Factory (V): tanks and the Flak Halftrack
  - Airport (J, 4 × 4): trains and rearms planes
  - AA Gun (Z): a 1-tile gun that only shoots planes
- Planes fly sorties, as in EE:
  - A plane waits parked on its Airport. Right-click a spot or a target to send it
  - Or select the Airport and right-click a spot or an enemy: every plane parked there goes (ones still rearming take off when ready)
  - It attacks until it runs out of ammo, or its fuel runs low, then flies home, lands and rearms
  - If its Airport is destroyed, it flies to another one or crashes when its fuel runs out. Planes parked on an Airport die with it
  - Only anti-aircraft can hit planes in the air: the Fighter, Fighter-Bomber, Flak Halftrack, AA Gun, AA Cruiser and towers. Parked planes can't be hit at all
  - The panel shows fuel in the air and rearming time on the ground. Stop sends a plane home
- New hero steps: Conqueror and Grand Marshal (Imperial), War Hero and Field General (WW1)
- Tower techs for the Imperial and Industrial ages
- Gold and iron deposits hold 800 each (they held 300), so a long game can pay for all ten ages
- AI: goes up to WW1 on Normal and Hard. It builds a Tank Factory and an Airport and keeps a few planes:
  - Bombers and Fighter-Bombers go after enemies at its base, then the building its wave is headed for
  - Fighters chase enemy planes
  - It adds AA Guns and Flak once it has seen enemy planes
  - It now gathers gold and iron from farther away, with Stockpiles next to them
- Protocol version 13: flying and parked unit flags, and bullet, shell and bomb projectiles
