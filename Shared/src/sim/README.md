# Simulation

Pure TypeScript only: no DOM, no PixiJS, no sockets, no Date.now(), no Math.random(). See docs/style-guide.md section 4.

- world.ts - match state and setup (starting Hearth and units, wild deer), resource nodes, buildings, projectiles, events
- commands.ts - player commands (move, stop, gather, build, place, wall, train, cancel, rally, attack, advance, cancelAdvance, ability, resign), applied before each tick
- stats.ts - running totals for the end-of-match stats screen (trained, built, kills, losses, units converted, buildings razed and lost, animals hunted, resources gathered, era times), kept on each player as tally. Nothing in the game reads them, so they can't change how a match plays
- placement.ts - where buildings may go (shared with the client's preview)
- tick.ts - one tick, systems in a fixed order. Events (shots, deaths, defeats) collect until clearEvents(), so the server clears them before applying each tick's commands
- systems/ - one system per file: population and production (training, era advancement, upgrading units to the new era), tasks (gathering, hunting and building; a builder moves on to the next unfinished building nearby, which is how wall lines get built), pathing, movement, collision, abilities (healing, Healing House, Lightning, War Cry, Convert, Shield Wall, Plague, Rally), combat (attacks, watchtowers, projectiles, splash, plague damage, deaths), defeat, visibility

Each player has an era (starting at 1). Training and placing check the unit's or building's era. Visual one-offs (lightning, war cry, heal, era, convert, shield, plague, rally, splash) are sent as effects events.

Gates: the pass grid marks gate cells separately, with their owner. Pathing, movement and collision set grid.mover to the moving unit's owner, so a gate is open to its owner's units and a wall to everyone else; regions treat gates as open.

A chase that gets no closer for 6 seconds is given up (the target is somewhere the unit can't reach); a villager hunting that animal drops the hunt too.

Wild animals belong to player 0 (NATURE). A killed animal becomes a carcass (a unit with carcass set) that holds food until villagers gather it.
