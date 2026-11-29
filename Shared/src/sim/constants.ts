// Simulation tuning numbers that aren't specific to one unit type.

/** Node expansions all path searches may use in one tick, shared by every player. */
export const PATH_BUDGET_PER_TICK = 8_000;
/** Node expansions one search may use. Larger than any map, so a search only gives up on unreachable goals. */
export const PATH_MAX_EXPANDED = 40_000;
/** Most units one command can order. */
export const MAX_UNITS_PER_COMMAND = 200;
/** Distance between units in a group's arrival formation, in tiles. */
export const FORMATION_SPACING = 0.75;
/** A unit that barely moves for this many ticks counts as stuck. */
export const STUCK_TICKS = 30;
/** A stuck or cut-off unit tries this many new paths before giving up. */
export const MAX_REPATHS = 3;
/** An open area this many tiles or smaller, sealed off except through a diagonal gap, is a pocket units hop out of. */
export const POCKET_CELLS = 4;
/** A moving unit this close to its goal stops when it bumps into a group member that already arrived. */
export const GROUP_ARRIVAL_DISTANCE = 1.5;
/** Units one building can have queued. */
export const MAX_TRAIN_QUEUE = 5;
