import type { Cost, ResourceType } from '../resources';
import type { AttackType } from '../units/types';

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
  /** Unit type ids this building trains, in button order. */
  trains: readonly string[];
  /** A building villagers gather from directly (the Garden). */
  produces?: { resource: ResourceType; rate: number; maxGatherers: number };
  /** Hotkey position in the villager build menu (0 = Q, 1 = W, ...), or -1 if villagers can't build it. */
  buildSlot: number;
  /** Shoots at enemies in range on its own once finished (watchtower). */
  attack?: AttackType;
  /** A wall segment: placed in lines by dragging. */
  wall?: boolean;
  /** Where eras are advanced (the Hearth). */
  advancesEra?: boolean;
}
