# Game data

Unit and building definitions, one file per era per category (units/era1-prehistoric.ts, buildings/era1-prehistoric.ts). Systems read stats from here; no gameplay numbers are hard-coded in systems.

Unit kinds are indexes into UNIT_TYPES, so new types are only ever added at the end of the list.

Units have hp, a class (infantry, spear, thrower, archer, scout, villager, priest, hero, animal, gunner, tank, aircraft, submarine and the ship classes), armor against each damage type (shock, pierce, arrow, and gun for units from the Renaissance; missing gun armor counts as 0) and an optional attack: damage and its damage type, bonuses against classes, range (edge to edge, in tiles), cooldown in seconds, projectile speed and what is thrown (rock, arrow, spear, bullet, shell or bomb, which picks the sprite) for ranged units, and a multiplier against buildings. aggroRange is how close an enemy must come before an idle unit attacks on its own. Animals (deer) have an animal entry with the food their carcass holds.

Attacks can have bonus multipliers against classes of unit. On top of that, units/matchups.ts holds Empire Earth's own damage-per-hit tables (EE_HITS, Stone ages to World War I, planes and anti-aircraft, and the later ships) and turns them into per-unit multipliers (attack.vs) at load, which take the place of the class bonus for every pair EE covers. An attack can be buildingsOnly (rams, Sampson), splash (stone throwers, catapults and trebuchets: half damage to other enemies within that many tiles), groundAim (battleships) or grow with tower research (upgradeGrowth). hitsAir lets an attack reach planes in the air, airOnly limits it to planes. A plane has air (fuel in seconds, ammo for bombers, rearm seconds) and flies sorties from an Airport. A unit can have one ability (convert and plague: aimed at a spot or unit; warcry, battle_cry, shield_wall and rally: instant) and a heal. Heroes are limited to one per player.

Research (research.ts) is built from the unit and building data: unit line upgrades, improvements, building techs and hero era upgrades. effective.ts turns a player's research into the stats their units and buildings actually have.

Upgrade lines: a unit with upgradeOf replaces that unit once its era is reached (upgradedKind, isOutdated in units/index.ts). Units and buildings are looked up by their index, so new ones always go at the end of their era file, and new era files at the end of the index. A unit with retireEra (Sampson, Rock Thrower, War Elephant, Elephant Archer and more) can't be trained from that era on, as in EE; ones already in the field stay. retireWholeLines makes sure an earlier unit in a line retires no later than a later one.

Buildings can be walls, gates (passable for their owner only) or heal units nearby (heal).

Eras (eras.ts): number, name, advance cost and time. Ten eras: Prehistoric, Stone, Copper, Bronze, Dark, Middle, Renaissance, Imperial, Industrial, World War I (the last four have estimated costs and times). Every unit and building has the era it becomes available in.

Resources (resources.ts): resource types, starting resources, what each map object holds, carry capacity.

Buildings (buildings/): footprint, sight, health, housing, cost, build time, drop-off, what it trains, its slot in the villager build menu (Q W E R T A D F G H), and optionally an attack (watchtower), wall (palisade) advancesEra (Town Center, Capitol) or airport (planes park and rearm there). Building kinds are indexes into BUILDING_TYPES, same rule as units.

validateUnitData() checks units and buildings together at server start.
