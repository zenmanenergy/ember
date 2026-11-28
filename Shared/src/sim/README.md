# Simulation

Pure TypeScript only: no DOM, no PixiJS, no sockets, no Date.now(), no Math.random(). See docs/style-guide.md section 4.

- world.ts - match state and setup (starting Hearth and units, wild deer), resource nodes, buildings, projectiles, events
- commands.ts - player commands (move, stop, gather, build, place, wall, train, cancel, rally, attack, advance, cancelAdvance, ability, resign), applied before each tick
- placement.ts - where buildings may go (shared with the client's preview)
- tick.ts - one tick, systems in a fixed order. Events (shots, deaths, defeats) collect until clearEvents(), so the server clears them before applying each tick's commands
- systems/ - one system per file: population and production (training, era advancement), tasks (gathering, hunting and building; a builder moves on to the next unfinished building nearby, which is how wall lines get built), pathing, movement, collision, abilities (healing, Lightning, War Cry), combat (attacks, watchtowers, projectiles, deaths), defeat, visibility

Each player has an era (starting at 1). Training and placing check the unit's or building's era. Visual one-offs (lightning, war cry, heal, era) are sent as effects events.

A chase that gets no closer for 6 seconds is given up (the target is somewhere the unit can't reach); a villager hunting that animal drops the hunt too.

Wild animals belong to player 0 (NATURE). A killed animal becomes a carcass (a unit with carcass set) that holds food until villagers gather it.
