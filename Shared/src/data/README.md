# Game data

Unit and building definitions, one file per era per category (units/era1-prehistoric.ts, buildings/era1-prehistoric.ts). Systems read stats from here; no gameplay numbers are hard-coded in systems.

Unit kinds are indexes into UNIT_TYPES, so new types are only ever added at the end of the list.

Units have hp, armor and an optional attack: damage, range (edge to edge, in tiles), cooldown in seconds, projectile speed and what is thrown (rock, arrow or spear, which picks the sprite) for ranged units, and a multiplier against buildings. aggroRange is how close an enemy must come before an idle unit attacks on its own. Animals (deer) have an animal entry with the food their carcass holds.

Attacks can have bonus multipliers against animals and heroes. A unit can have one ability (lightning: aimed at a spot; warcry: instant) and a heal. Heroes (the Chieftain) are limited to one per player.

Eras (eras.ts): number, name, advance cost and time. Every unit and building has the era it becomes available in.

Resources (resources.ts): resource types, starting resources, what each map object holds, carry capacity.

Buildings (buildings/): footprint, sight, health, housing, cost, build time, drop-off, what it trains, its slot in the villager build menu (Q W E R T A D F G H), and optionally an attack (watchtower), wall (palisade) or advancesEra (Hearth). Building kinds are indexes into BUILDING_TYPES, same rule as units.

validateUnitData() checks units and buildings together at server start.
