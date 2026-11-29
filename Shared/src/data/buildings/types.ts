import type { Cost, ResourceType } from '../resources';
import type { AttackType } from '../units/types';

/** What a wonder does for its owner while it stands (see sim/wonders.ts). */
export type WonderPower =
  /** Tower of Babylon: your priests convert everyone in the circle, not just one unit. */
  | 'mass_convert'
  /** Temple of Zeus: all your units heal slowly, wherever they are. */
  | 'regenerate'
  /** Library of Alexandria: you see every enemy building. */
  | 'reveal_buildings'
  /** Pharos Lighthouse: you see all water, and every ship on it. */
  | 'reveal_water'
  /** Coliseum: your population cap goes up, everyone else's down. */
  | 'population'
  /** Ishtar Gates: your walls, gates and towers are much tougher. */
  | 'strong_walls';


export interface BuildingType {
  /** Stable id, used in data, sprite names and save files. Never change it once used. */
  id: string;
  name: string;
  era: number;
  /** Square footprint in tiles. */
  size: number;
  /** Sight radius in tiles, from the building's center. */
  sight: number;
  /** Health when finished. A construction site has health in proportion to how far along it is. */
  hp: number;
  /** Population room it adds once finished. */
  housing: number;
  cost: Cost;
  /** Seconds for one villager to build it. */
  buildTime: number;
  /** Whether villagers can bring resources here. */
  dropOff: boolean;
  /** Only these resources may be brought here (the Granary takes food only). Default: all. */
  dropOffOnly?: readonly ResourceType[];
  /**
   * Extra stone, gold and iron for loads brought here (0.25 = +25%), as EE's
   * populated Town Centers and Capitols give.
   */
  dropBonus?: number;
  /** An Airport: planes it trains park here, and land here to refuel and rearm. */
  airport?: boolean;
  /** Unit type ids this building trains, in button order. */
  trains: readonly string[];
  /** A building villagers gather from directly (the Garden). */
  produces?: { resource: ResourceType; rate: number; maxGatherers: number };
  /** Order in the villager build menu, or -1 if villagers can't build it (it comes from an upgrade). */
  buildSlot: number;
  /** Villagers can no longer start one from this era on (Gardens give way to Farms). */
  retireEra?: number;
  /** Must be built with its footprint within range tiles of one of your finished buildings of this id (Farms near a Granary). */
  near?: { id: string; range: number };
  /**
   * A building this one is an upgrade of, done at that building (Settlement
   * to Town Center, Town Center to Capitol): it keeps its place and its
   * share of health.
   */
  upgradeOf?: string;
  upgradeCost?: Cost;
  upgradeTime?: number;
  /** A wonder, with its power. Builds count toward a wonder victory. */
  wonder?: WonderPower;
  /** Your units within this many tiles can't be converted (EE University). */
  protects?: number;
  /** Your priests and prophets within this many tiles recharge twice as fast (EE Temple). */
  recharges?: number;
  /** Shoots at enemies in range on its own once finished (watchtower). */
  attack?: AttackType;
  /** A wall segment: placed in lines by dragging. */
  wall?: boolean;
  /** A gate: blocks the way like a wall, but lets its owner's units through. */
  gate?: boolean;
  /** Heals the most hurt of your units nearby, on its own (the Healing House). */
  heal?: { amount: number; range: number; cooldown: number };
  /** A Dock: must touch open water, trains ships, and takes in fishing boats' catch. */
  dock?: boolean;
  /** Where eras are advanced (the Hearth). */
  advancesEra?: boolean;
}
