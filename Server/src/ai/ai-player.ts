// A computer player. It reads the world and returns the same commands a human
// player sends, which go through the same rules (see docs/style-guide.md,
// section 1). It only reacts to enemies its own side can see; the one thing it
// knows without seeing is where each tribe started, which a human can work out
// from the symmetric map.
//
// Every few ticks it:
//   1. looks at what it has and what it can see, and remembers enemy buildings
//   2. defends: home soldiers attack enemies near its buildings
//   3. runs the economy: idle villagers gather what is most needed, unfinished
//      buildings get builders
//   4. builds: Houses before it runs out of room, Gardens when berries run out
//      (a Granary and Farms from the Copper era), Stockpiles near far-off wood,
//      stone, gold and iron, then military buildings in order
//   5b. researches its soldiers' upgrades (and on Normal and Hard, economy
//      techs; on Hard, improvements too)
//   5. trains villagers, saves up and advances era by era, trains soldiers
//      that counter the enemy units it has seen (counters.ts), and siege
//   6. sends attack waves at the nearest tribe, each one bigger than the last
//   7. uses its heroes' and priests' abilities when the moment is right
//
// Everything is deterministic (no Math.random, no clocks), so a match with AI
// players replays exactly from its seed and command log.

import {
  RESEARCH_QUEUE_BASE,
  buildingHealth,
  ERAS,
  NATURE,
  POPULATION_CAP,
  RESOURCE_TYPES,
  Rng,
  TICK_RATE,
  UNIT_TYPES,
  buildingKind,
  buildingType,
  canAfford,
  costTotal,
  distanceToArea,
  emptyResources,
  findNode,
  gathererCounts,
  isNaval,
  LINE_ROOT,
  isTechQueued,
  playerById,
  researchProblem,
  techCost,
  TECHS,
  unitKind,
  unitType,
} from '@ember/shared';
import type {
  AiDifficulty,
  Building,
  Cost,
  PlayerCommand,
  ResourceType,
  Resources,
  SimPlayer,
  Unit,
  World,
} from '@ember/shared';
import { AI_SETTINGS } from './settings';
import type { AiSettings } from './settings';
import { findSpot } from './placement';
import { counterWeights } from './counters';

/** Most commands one decision can send. */
const MAX_COMMANDS = 12;
/** Enemies this close to the Hearth (or 6 tiles from any building) count as an attack on the base. */
const BASE_RADIUS = 16;
/** A wave fights enemies this close to its middle. */
const ENGAGE_RADIUS = 10;
/** Wood and stone further than this from a drop-off get a Stockpile next to them. */
const STOCKPILE_DISTANCE = 9;
const SECOND = TICK_RATE;

const K = {
  hearth: buildingKind('hearth'),
  hut: buildingKind('hut'),
  stockpile: buildingKind('stockpile'),
  garden: buildingKind('garden'),
  farm: buildingKind('farm'),
  granary: buildingKind('granary'),
  warriorCamp: buildingKind('warrior_camp'),
  hunterLodge: buildingKind('hunter_lodge'),
  shrine: buildingKind('shrine'),
  watchtower: buildingKind('watchtower'),
  stable: buildingKind('stable'),
  healingHouse: buildingKind('healing_house'),
  siegeWorkshop: buildingKind('siege_workshop'),
  dock: buildingKind('dock'),
  tankFactory: buildingKind('tank_factory'),
  airport: buildingKind('airport'),
  aaGun: buildingKind('aa_gun'),
  fighter: unitKind('fighter'),
  fighterBomber: unitKind('fighter_bomber'),
  bomber: unitKind('bomber'),
  fishingBoat: unitKind('fishing_boat'),
  warDog: unitKind('war_dog'),
  villager: unitKind('villager'),
};

/** Seconds between research checks. */
const RESEARCH_EVERY = 5;

/** Enemy units it has seen count for half as much after this long (seconds) out of sight. */
const ARMY_MEMORY_HALF_LIFE = 90;

interface KnownBuilding {
  owner: number;
  kind: number;
  x: number;
  y: number;
  size: number;
}

interface Wave {
  unitIds: number[];
  startSize: number;
  targetPlayer: number;
  target: { x: number; y: number };
  /** Tick of the last move order, so moves aren't resent every decision. */
  lastMove: number;
  /** Nothing of the target tribe is known: the wave splits up into small groups to look for what's left. */
  searching: boolean;
  /** The current target and when the wave first went for it, to spot targets it can't reach. */
  focusId: number;
  focusSince: number;
  /** The focus target's health when last checked: while it keeps dropping, the wave is getting somewhere. */
  focusHp: number;
  /** Targets it couldn't get to, and the tick to try them again (the way may have opened, or it was being repaired). */
  ignore: Map<number, number>;
}

/** What the AI sees this decision. Rebuilt every time it thinks. */
interface View {
  player: SimPlayer;
  hearth: Building | null;
  /** All own buildings by kind, finished or not. */
  byKind: Map<number, Building[]>;
  unfinished: Building[];
  villagers: Unit[];
  /** Own units that fight or heal (not villagers). */
  army: Unit[];
  /** Visible units and buildings of tribes still playing. */
  enemies: Unit[];
  enemyBuildings: Building[];
  gatherers: Record<ResourceType, Unit[]>;
  idle: Unit[];
  /** Builders working on each construction site. */
  builders: Map<number, number>;
  /** Farmers on each Garden. */
  farmers: Map<number, number>;
  /** Units waiting in training queues, by kind. */
  queued: Map<number, number>;
  queuedTotal: number;
  nodeCounts: Map<number, number>;
  threats: Unit[];
  /** Own fishing boats, and own warships. */
  boats: Unit[];
  fleet: Unit[];
  /** Visible enemy boats and warships (kept out of enemies: land soldiers can't fight them). */
  enemyShips: Unit[];
  /** Own planes, and enemy planes seen in the air (kept out of army and enemies: they fly sorties). */
  planes: Unit[];
  enemyPlanes: Unit[];
}

export class AiPlayer {
  readonly settings: AiSettings;
  private readonly rng: Rng;
  private nextThink: number;
  private commands: PlayerCommand[] = [];
  /** Resources left to spend this decision (so two orders don't count on the same wood). */
  private cash: Resources = emptyResources();
  /** Kept back for the next era while saving for it. */
  private reserve: Cost = {};
  private view!: View;

  private readonly knownBuildings = new Map<number, KnownBuilding>();
  private readonly rallied = new Set<number>();
  private wave: Wave | null = null;
  private waveSize: number;
  private nextWaveTick: number;
  private nextRebalance = 0;
  private nextStockpileCheck = 0;
  private scoutId = 0;
  private scoutHomeTick = 0;
  /** When hunters were first sent at each deer. One still alive long after was out of reach, and is skipped from then on. */
  private readonly hunted = new Map<number, number>();
  private readonly badPrey = new Set<number>();
  private mapSize = 0;
  private lastEngaged = false;
  /** Enemy soldiers seen lately, by kind: what the army is built to beat. Fades when out of sight. */
  private readonly seenArmy = new Map<number, number>();
  /** The same for enemy warships. */
  private readonly seenNavy = new Map<number, number>();
  private nextDockCheck = 0;
  private lastTick = 0;
  /** Last tick enemy fishing boats or transports were seen: worth sinking. */
  private enemyBoatsSeen = -1;
  /** Most enemy planes seen in the air at once, fading out of mind (like seenArmy). */
  private seenPlanes = 0;
  private nextSortieCheck = 0;
  private rallyPoint: { x: number; y: number } | null = null;

  constructor(
    readonly playerId: number,
    readonly difficulty: AiDifficulty,
    seed: number,
  ) {
    this.settings = AI_SETTINGS[difficulty];
    this.rng = new Rng((seed ^ Math.imul(playerId, 0x9e3779b1)) >>> 0);
    // Spread players' decisions over different ticks.
    this.nextThink = playerId % this.settings.thinkEvery;
    this.waveSize = this.settings.firstWave;
    this.nextWaveTick = (this.settings.firstAttackSeconds + this.rng.int(0, 45)) * SECOND;
  }

  /** One line on what the AI is up to, for the headless runner. */
  describe(): string {
    const wave = this.wave;
    if (!wave) return `waiting (next wave ${this.waveSize} units)`;
    const mode = wave.searching ? 'searching' : this.lastEngaged ? 'fighting' : 'marching';
    return `wave of ${wave.unitIds.length}/${wave.startSize} ${mode} vs P${wave.targetPlayer} at ${Math.round(wave.target.x)},${Math.round(wave.target.y)}`;
  }

  /** Commands for the next tick (usually none: the AI only thinks every few ticks). */
  think(world: World): PlayerCommand[] {
    if (world.tick < this.nextThink) return [];
    this.nextThink = world.tick + this.settings.thinkEvery;
    const player = playerById(world, this.playerId);
    if (!player || player.defeated || world.winners) return [];

    this.commands = [];
    this.lastTick = world.tick;
    this.cash = { ...player.resources };
    this.view = this.look(world, player);
    this.mapSize = world.map.size;
    this.rallyPoint = this.gatherPoint(world);
    this.remember(world);
    this.noteEnemyArmy();
    this.reserve = this.savingForEra() ? (ERAS.find((era) => era.number === player.era + 1)?.advanceCost ?? {}) : {};

    this.defend(world);
    this.assignBuilders();
    this.assignGatherers(world);
    this.buildHouses(world);
    this.trainVillagers();
    this.advanceEra();
    this.buildEconomy(world);
    this.buildMilitary(world);
    this.buildDock(world);
    this.trainArmy();
    this.research(world);
    this.trainNavy();
    this.useNavy(world);
    this.useAir(world);
    this.setRallies();
    this.scout(world);
    this.attack(world);
    this.useAbilities();
    return this.commands;
  }

  // -------------------------------------------------------------------------
  // Looking
  // -------------------------------------------------------------------------

  private look(world: World, player: SimPlayer): View {
    const view: View = {
      player,
      hearth: null,
      byKind: new Map(),
      unfinished: [],
      villagers: [],
      army: [],
      enemies: [],
      enemyBuildings: [],
      gatherers: { food: [], wood: [], stone: [], gold: [], iron: [] },
      idle: [],
      builders: new Map(),
      farmers: new Map(),
      queued: new Map(),
      queuedTotal: 0,
      nodeCounts: gathererCounts(world),
      threats: [],
      boats: [],
      fleet: [],
      enemyShips: [],
      planes: [],
      enemyPlanes: [],
    };
    const playing = new Set(world.players.filter((p) => !p.defeated).map((p) => p.id));
    const visible = world.visibility.get(this.playerId);
    const size = world.map.size;
    const canSee = (x: number, y: number) => visible?.[Math.floor(y) * size + Math.floor(x)] === 1;

    for (const building of world.buildings.values()) {
      if (building.owner === this.playerId) {
        const list = view.byKind.get(building.kind) ?? [];
        list.push(building);
        view.byKind.set(building.kind, list);
        if (!building.complete) view.unfinished.push(building);
        if (building.kind === K.hearth && (!view.hearth || building.complete)) view.hearth = building;
        for (const kind of building.queue) {
          if (kind >= RESEARCH_QUEUE_BASE) continue; // Research and building upgrades, not units.
          view.queued.set(kind, (view.queued.get(kind) ?? 0) + 1);
          view.queuedTotal++;
        }
      } else if (playing.has(building.owner) && canSee(building.x + building.size / 2, building.y + building.size / 2)) {
        view.enemyBuildings.push(building);
      }
    }

    for (const unit of world.units.values()) {
      if (unit.owner === this.playerId) {
        const type = unitType(unit.kind);
        if (unit.air) {
          view.planes.push(unit);
          continue;
        }
        if (type.naval) {
          if (type.gather) view.boats.push(unit);
          else if (type.attack) view.fleet.push(unit);
          continue;
        }
        if (type.gather) {
          view.villagers.push(unit);
          const task = unit.task;
          if (task?.type === 'gather' && task.resource) {
            view.gatherers[task.resource].push(unit);
            if (world.buildings.has(task.targetId)) {
              view.farmers.set(task.targetId, (view.farmers.get(task.targetId) ?? 0) + 1);
            }
          } else if (task?.type === 'build') {
            view.builders.set(task.targetId, (view.builders.get(task.targetId) ?? 0) + 1);
          } else if (!task && !unit.order && !unit.pathPending && unit.attackTargetId === 0) {
            view.idle.push(unit);
          }
        } else if ((type.attack || type.heal || type.ability) && unit.id !== this.scoutId) {
          view.army.push(unit);
        }
      } else if (unit.owner !== NATURE && playing.has(unit.owner) && !unit.carcass && canSee(unit.x, unit.y)) {
        if (unit.air) {
          if (unit.air.mode !== 'parked') view.enemyPlanes.push(unit);
        } else if (isNaval(unit)) view.enemyShips.push(unit);
        else view.enemies.push(unit);
      }
    }

    // Enemies near the base.
    const own = [...view.byKind.values()].flat();
    for (const enemy of view.enemies) {
      const near =
        (view.hearth && distanceToArea(enemy.x, enemy.y, view.hearth) < BASE_RADIUS) ||
        own.some((building) => distanceToArea(enemy.x, enemy.y, building) < 6);
      if (near) view.threats.push(enemy);
    }
    return view;
  }

  /** Remembers enemy buildings it has seen, and forgets ones it sees are gone. */
  private remember(world: World): void {
    for (const building of this.view.enemyBuildings) {
      this.knownBuildings.set(building.id, {
        owner: building.owner,
        kind: building.kind,
        x: building.x,
        y: building.y,
        size: building.size,
      });
    }
    const visible = world.visibility.get(this.playerId);
    const size = world.map.size;
    for (const [id, known] of this.knownBuildings) {
      const center = Math.floor(known.y + known.size / 2) * size + Math.floor(known.x + known.size / 2);
      const owner = playerById(world, known.owner);
      if (!owner || owner.defeated || (visible?.[center] === 1 && !world.buildings.has(id))) this.knownBuildings.delete(id);
    }
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  private issue(command: PlayerCommand): boolean {
    if (this.commands.length >= MAX_COMMANDS) return false;
    this.commands.push(command);
    return true;
  }

  /** Spends from this decision's cash if it can, keeping the era reserve unless told not to. */
  private spend(cost: Cost, useReserve = false): boolean {
    const available: Resources = { ...this.cash };
    if (!useReserve) for (const type of RESOURCE_TYPES) available[type] -= this.reserve[type] ?? 0;
    if (!canAfford(available, cost)) return false;
    for (const type of RESOURCE_TYPES) this.cash[type] -= cost[type] ?? 0;
    return true;
  }

  private count(kind: number): number {
    return this.view.byKind.get(kind)?.length ?? 0;
  }

  private completed(kind: number): Building[] {
    return (this.view.byKind.get(kind) ?? []).filter((building) => building.complete);
  }

  /** Finished Gardens and Farms: food to farm. */
  private fields(): Building[] {
    return [...this.completed(K.garden), ...this.completed(K.farm)];
  }

  /** Center of the base: the Hearth, or where the tribe started if it's gone. */
  private home(): { x: number; y: number } {
    const hearth = this.view.hearth;
    if (hearth) return { x: hearth.x + hearth.size / 2, y: hearth.y + hearth.size / 2 };
    return { x: this.view.player.startX + 0.5, y: this.view.player.startY + 0.5 };
  }

  /** Where soldiers wait: a few tiles in front of the Hearth, toward the middle of the map. */
  private gatherPoint(world: World): { x: number; y: number } {
    const home = this.home();
    const center = world.map.size / 2;
    const dx = center - home.x;
    const dy = center - home.y;
    const length = Math.hypot(dx, dy) || 1;
    return { x: home.x + (dx / length) * 7, y: home.y + (dy / length) * 7 };
  }

  /** The tribe still playing whose start is closest, or null when none are left. */
  private nearestEnemy(world: World): SimPlayer | null {
    const home = this.home();
    let best: SimPlayer | null = null;
    let bestDistance = Infinity;
    for (const player of world.players) {
      if (player.id === this.playerId || player.defeated) continue;
      const distance = Math.hypot(player.startX - home.x, player.startY - home.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = player;
      }
    }
    return best;
  }

  private nearestVillagers(x: number, y: number, count: number, exclude: Set<number> = new Set()): Unit[] {
    return this.view.villagers
      .filter((unit) => !exclude.has(unit.id) && unit.task?.type !== 'build')
      .map((unit) => ({ unit, distance: (unit.x - x) ** 2 + (unit.y - y) ** 2 }))
      .sort((a, b) => a.distance - b.distance || a.unit.id - b.unit.id)
      .slice(0, count)
      .map((entry) => entry.unit);
  }

  private savingForEra(): boolean {
    const { player, hearth } = this.view;
    const next = ERAS.find((era) => era.number === player.era + 1);
    if (!next || next.number > this.settings.maxEra || !hearth?.complete || hearth.advance >= 0) return false;
    if (this.completed(K.warriorCamp).length === 0) return false;
    // Each era asks for a bigger economy, and past the Stone era an army to hold what it has.
    const villagers = Math.min(this.settings.villagers, this.settings.advanceAtVillagers + 4 * (player.era - 1));
    if (this.view.villagers.length < villagers) return false;
    return player.era < 2 || this.view.army.length >= this.settings.firstWave;
  }

  // -------------------------------------------------------------------------
  // Defense
  // -------------------------------------------------------------------------

  private defend(world: World): void {
    const { threats, army } = this.view;
    const waveIds = new Set(this.wave?.unitIds ?? []);
    const defenders = army.filter((unit) => !waveIds.has(unit.id));

    if (threats.length === 0) {
      // Soldiers that chased raiders off go back to the gathering point.
      const point = this.gatherPoint(world);
      const strays = defenders.filter(
        (unit) => !unit.order && unit.attackTargetId === 0 && !unit.cast && Math.hypot(unit.x - point.x, unit.y - point.y) > 9,
      );
      if (strays.length > 0) this.issue({ type: 'move', unitIds: strays.map((u) => u.id), x: point.x, y: point.y });
      return;
    }

    // A big attack while the wave is away: call it home.
    if (this.wave && threats.length > defenders.length * 1.5) {
      const home = this.home();
      this.issue({ type: 'move', unitIds: this.wave.unitIds, x: home.x, y: home.y });
      this.endWave(world, false);
    }

    // Each free defender takes on the threat nearest to it; one command per target.
    const byTarget = new Map<number, number[]>();
    for (const unit of defenders) {
      if (unit.attackTargetId !== 0 && world.units.has(unit.attackTargetId)) continue;
      const attack = unitType(unit.kind).attack;
      if (!attack || attack.buildingsOnly) continue;
      let best: Unit | null = null;
      let bestDistance = Infinity;
      for (const enemy of threats) {
        const distance = (enemy.x - unit.x) ** 2 + (enemy.y - unit.y) ** 2;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = enemy;
        }
      }
      if (!best) continue;
      const list = byTarget.get(best.id) ?? [];
      list.push(unit.id);
      byTarget.set(best.id, list);
    }
    for (const [targetId, unitIds] of byTarget) this.issue({ type: 'attack', unitIds, targetId });

    // Outnumbered: villagers close to the attackers pick up their tools and fight back.
    // (Once the attacker is dead they're idle again and go back to work.)
    const fighters = defenders.filter((unit) => unitType(unit.kind).attack).length;
    if (threats.length <= fighters) return;
    const militia = new Map<number, number[]>();
    for (const villager of this.view.villagers) {
      if (villager.attackTargetId !== 0) continue;
      let best: Unit | null = null;
      let bestDistance = 5 * 5;
      for (const enemy of threats) {
        const distance = (enemy.x - villager.x) ** 2 + (enemy.y - villager.y) ** 2;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = enemy;
        }
      }
      if (!best) continue;
      const list = militia.get(best.id) ?? [];
      list.push(villager.id);
      militia.set(best.id, list);
    }
    for (const [targetId, unitIds] of militia) this.issue({ type: 'attack', unitIds, targetId });
  }

  // -------------------------------------------------------------------------
  // Economy
  // -------------------------------------------------------------------------

  /** Construction sites nobody is working on get the nearest villager. */
  private assignBuilders(): void {
    const taken = new Set<number>();
    for (const building of this.view.unfinished) {
      if ((this.view.builders.get(building.id) ?? 0) > 0) continue;
      if (this.view.threats.some((enemy) => distanceToArea(enemy.x, enemy.y, building) < 5)) continue;
      const [builder] = this.nearestVillagers(building.x + building.size / 2, building.y + building.size / 2, 1, taken);
      if (!builder) return;
      taken.add(builder.id);
      this.view.idle = this.view.idle.filter((unit) => unit !== builder);
      this.issue({ type: 'build', unitIds: [builder.id], buildingId: building.id });
      this.view.builders.set(building.id, 1);
    }
  }

  /** How many villagers each resource should have right now. */
  private desiredGatherers(): Record<ResourceType, number> {
    const era = this.view.player.era;
    // Gold pays for the Copper era, iron for the Bronze era; from then on soldiers cost both.
    const weights: Record<ResourceType, number> =
      era === 1
        ? { food: 0.5, wood: 0.38, stone: 0.12, gold: 0, iron: 0 }
        : era === 2
          ? { food: 0.42, wood: 0.28, stone: 0.12, gold: 0.1, iron: 0.08 }
          : { food: 0.3, wood: 0.2, stone: 0.06, gold: 0.2, iron: 0.24 };
    // Plenty banked of something: put those workers on something else.
    for (const type of RESOURCE_TYPES) {
      const spare = this.view.player.resources[type] - (this.reserve[type] ?? 0);
      if (spare > 400) weights[type] *= 0.4;
    }
    // Saving for the next era: lean toward whatever is still missing.
    const missing: Record<ResourceType, number> = emptyResources();
    let totalMissing = 0;
    for (const type of RESOURCE_TYPES) {
      missing[type] = Math.max(0, (this.reserve[type] ?? 0) - this.view.player.resources[type]);
      totalMissing += missing[type];
    }
    const sum = costTotal(weights);
    for (const type of RESOURCE_TYPES) {
      weights[type] /= sum;
      if (totalMissing > 0) weights[type] = weights[type] * 0.5 + (missing[type] / totalMissing) * 0.5;
    }
    const total = this.view.villagers.length;
    const desired = emptyResources();
    for (const type of RESOURCE_TYPES) desired[type] = Math.round(weights[type] * total);
    return desired;
  }

  private assignGatherers(world: World): void {
    const desired = this.desiredGatherers();
    const current = emptyResources();
    for (const type of RESOURCE_TYPES) current[type] = this.view.gatherers[type].length;
    const neediest = (): ResourceType[] =>
      [...RESOURCE_TYPES].sort((a, b) => desired[b] - current[b] - (desired[a] - current[a]));

    // Idle villagers, grouped by where they're sent (one command per target).
    const groups = new Map<string, { command: 'gather' | 'attack'; targetId: number; unitIds: number[] }>();
    for (const unit of this.view.idle) {
      for (const resource of neediest()) {
        const target = this.findWork(world, resource, unit);
        if (!target) continue;
        current[resource]++;
        const key = `${target.command}:${target.targetId}`;
        const group = groups.get(key) ?? { ...target, unitIds: [] };
        group.unitIds.push(unit.id);
        groups.set(key, group);
        break;
      }
    }
    for (const group of groups.values()) {
      if (group.command === 'attack') this.issue({ type: 'attack', unitIds: group.unitIds, targetId: group.targetId });
      else this.issue({ type: 'gather', unitIds: group.unitIds, targetId: group.targetId });
    }

    // Now and then, move a villager from the resource with the most extra to the one short the most.
    if (world.tick < this.nextRebalance) return;
    this.nextRebalance = world.tick + 15 * SECOND;
    for (let moves = 0; moves < 2; moves++) {
      const order = neediest();
      const short = order[0] as ResourceType;
      const extra = order[order.length - 1] as ResourceType;
      if (desired[short] - current[short] < 2 || current[extra] - desired[extra] < 1) return;
      const unit = this.view.gatherers[extra].find((u) => u.task?.phase !== 'return');
      if (!unit) return;
      const target = this.findWork(world, short, unit);
      if (!target) return;
      this.view.gatherers[extra] = this.view.gatherers[extra].filter((u) => u !== unit);
      current[extra]--;
      current[short]++;
      if (target.command === 'attack') this.issue({ type: 'attack', unitIds: [unit.id], targetId: target.targetId });
      else this.issue({ type: 'gather', unitIds: [unit.id], targetId: target.targetId });
    }
  }

  /** Something for a villager to gather: a free Garden, berries, a deer to hunt, a tree or a rock. */
  private findWork(world: World, resource: ResourceType, unit: Unit): { command: 'gather' | 'attack'; targetId: number } | null {
    const home = this.home();
    if (resource === 'food') {
      for (const garden of this.fields()) {
        if ((this.view.farmers.get(garden.id) ?? 0) === 0) {
          this.view.farmers.set(garden.id, 1);
          return { command: 'gather', targetId: garden.id };
        }
      }
      const berries = findNode(world, 'food', home.x, home.y, 20, this.view.nodeCounts);
      if (berries) {
        this.view.nodeCounts.set(berries.id, (this.view.nodeCounts.get(berries.id) ?? 0) + 1);
        return { command: 'gather', targetId: berries.id };
      }
      const deer = this.nearestDeer(world, home.x, home.y, 18);
      if (deer) {
        if (!deer.carcass) {
          const first = this.hunted.get(deer.id);
          if (first === undefined) this.hunted.set(deer.id, world.tick);
          else if (world.tick - first > 30 * SECOND) {
            // Hunters went for it a while ago and it's still running around: out of reach.
            this.badPrey.add(deer.id);
            return this.findWork(world, resource, unit);
          }
        }
        return { command: deer.carcass ? 'gather' : 'attack', targetId: deer.id };
      }
      return null;
    }
    // Wood and stone: near the closest drop-off to the villager.
    const drop = this.nearestDropOff(unit.x, unit.y) ?? home;
    const node =
      findNode(world, resource, drop.x, drop.y, 14, this.view.nodeCounts) ??
      findNode(world, resource, home.x, home.y, 45, this.view.nodeCounts) ??
      // Late in a long game the near deposits run out: go farther (a Stockpile follows them).
      findNode(world, resource, home.x, home.y, 80, this.view.nodeCounts);
    if (!node) return null;
    this.view.nodeCounts.set(node.id, (this.view.nodeCounts.get(node.id) ?? 0) + 1);
    return { command: 'gather', targetId: node.id };
  }

  private nearestDeer(world: World, x: number, y: number, range: number): Unit | null {
    const visible = world.visibility.get(this.playerId);
    const size = world.map.size;
    let best: Unit | null = null;
    let bestDistance = range * range;
    for (const unit of world.units.values()) {
      if (unit.owner !== NATURE) continue;
      if (unit.carcass ? unit.food <= 0 : this.badPrey.has(unit.id)) continue;
      if (visible?.[Math.floor(unit.y) * size + Math.floor(unit.x)] !== 1) continue;
      const distance = (unit.x - x) ** 2 + (unit.y - y) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = unit;
      }
    }
    return best;
  }

  private nearestDropOff(x: number, y: number): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestDistance = Infinity;
    for (const [kind, list] of this.view.byKind) {
      if (!buildingType(kind).dropOff) continue;
      for (const building of list) {
        if (!building.complete) continue;
        const distance = distanceToArea(x, y, building);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = { x: building.x + building.size / 2, y: building.y + building.size / 2 };
        }
      }
    }
    return best;
  }

  // -------------------------------------------------------------------------
  // Building
  // -------------------------------------------------------------------------

  /** Places a building near a point and sends the nearest villagers to build it. */
  private place(
    world: World,
    kind: number,
    near: { x: number; y: number },
    options: Parameters<typeof findSpot>[5],
    builders: number,
    useReserve = false,
  ): boolean {
    const type = buildingType(kind);
    if (type.era > this.view.player.era) return false;
    const available: Resources = { ...this.cash };
    if (!useReserve) for (const resource of RESOURCE_TYPES) available[resource] -= this.reserve[resource] ?? 0;
    if (!canAfford(available, type.cost)) return false;
    const spot = findSpot(world, this.view.player, type.size, near.x, near.y, options);
    if (!spot) return false;
    const workers = this.nearestVillagers(spot.x + type.size / 2, spot.y + type.size / 2, builders);
    if (workers.length === 0) return false;
    if (!this.issue({ type: 'place', unitIds: workers.map((u) => u.id), kind, x: spot.x, y: spot.y })) return false;
    this.spend(type.cost, useReserve);
    // Count it now so the same decision doesn't place a second one.
    const placeholder = { kind, x: spot.x, y: spot.y, size: type.size, complete: false } as Building;
    this.view.byKind.set(kind, [...(this.view.byKind.get(kind) ?? []), placeholder]);
    this.view.unfinished.push(placeholder);
    const workerIds = new Set(workers.map((u) => u.id));
    this.view.idle = this.view.idle.filter((unit) => !workerIds.has(unit.id));
    return true;
  }

  private buildHouses(world: World): void {
    const { player } = this.view;
    if (player.populationCap >= POPULATION_CAP || !this.view.hearth) return;
    const room = player.populationCap - player.population - this.view.queuedTotal;
    const busy = player.population > 50;
    const building = (this.view.byKind.get(K.hut) ?? []).filter((hut) => !hut.complete).length;
    if (room > (busy ? 8 : 4) || building >= (busy ? 2 : 1)) return;
    // Housing comes before saving for the next era: being stuck at the cap is worse.
    this.place(world, K.hut, this.home(), { minDistance: 4, maxDistance: 16 }, 1, true);
  }

  private trainVillagers(): void {
    const { hearth, player } = this.view;
    if (!hearth?.complete || hearth.advance >= 0 || hearth.queue.length >= 2) return;
    const total = this.view.villagers.length + (this.view.queued.get(K.villager) ?? 0);
    if (total >= this.settings.villagers) return;
    if (player.population + this.view.queuedTotal >= player.populationCap) return;
    // While saving for the next era, villagers wait too (they'd eat the food being saved).
    if (!this.spend(unitType(K.villager).cost)) return;
    this.issue({ type: 'train', buildingId: hearth.id, kind: K.villager });
    this.view.queuedTotal++;
  }

  private advanceEra(): void {
    const { hearth } = this.view;
    if (!hearth || !this.savingForEra() || hearth.queue.length > 0) return;
    const next = ERAS.find((era) => era.number === this.view.player.era + 1);
    if (!next || !this.spend(next.advanceCost, true)) return;
    this.issue({ type: 'advance', buildingId: hearth.id });
    this.reserve = {};
  }

  /** Gardens when wild food runs out, Stockpiles near far-off wood, stone, gold and iron. */
  private buildEconomy(world: World): void {
    const home = this.home();
    const desired = this.desiredGatherers();

    // Gardens (Farms by a Granary from the Copper era): farmers wanted but no free field, berries or deer.
    const farming = buildingType(K.farm).era <= this.view.player.era;
    const field = farming ? K.farm : K.garden;
    const freeGardens = this.fields().filter((garden) => (this.view.farmers.get(garden.id) ?? 0) === 0).length;
    const gardensBuilding = [...(this.view.byKind.get(K.garden) ?? []), ...(this.view.byKind.get(K.farm) ?? [])].filter(
      (garden) => !garden.complete,
    ).length;
    const wildFood =
      findNode(world, 'food', home.x, home.y, 20, this.view.nodeCounts) !== null || this.nearestDeer(world, home.x, home.y, 18) !== null;
    if (
      desired.food > this.view.gatherers.food.length &&
      freeGardens === 0 &&
      gardensBuilding < Math.max(2, Math.ceil((desired.food - this.view.gatherers.food.length) / 3)) &&
      // Wild food it can't get villagers onto (too far, or out of reach) doesn't count.
      (!wildFood || this.view.gatherers.food.length < desired.food * 0.6) &&
      this.count(field) < (farming ? this.settings.farms * Math.max(1, this.count(K.granary)) : 20)
    ) {
      if (!farming) {
        this.place(world, K.garden, home, { minDistance: 4, maxDistance: 18 }, 1);
      } else {
        const granary = (this.view.byKind.get(K.granary) ?? []).find((b) => b.complete);
        if (granary) {
          const center = { x: granary.x + granary.size / 2, y: granary.y + granary.size / 2 };
          this.place(world, K.farm, center, { minDistance: 2, maxDistance: 7, kind: K.farm }, 1);
        }
      }
    }
    // A Granary to farm around (more when the farms around the first are full).
    if (farming && this.view.villagers.length >= 12) {
      const granaries = this.view.byKind.get(K.granary) ?? [];
      const full = this.count(K.farm) >= this.settings.farms * granaries.length;
      if (granaries.every((b) => b.complete) && (granaries.length === 0 || (full && granaries.length < 3))) {
        this.place(world, K.granary, home, { minDistance: 6 + granaries.length * 6, maxDistance: 22 }, 2);
      }
    }

    // Stockpiles: look every 20 seconds.
    if (world.tick < this.nextStockpileCheck) return;
    this.nextStockpileCheck = world.tick + 20 * SECOND;
    if (this.count(K.stockpile) >= 8 || (this.view.byKind.get(K.stockpile) ?? []).some((s) => !s.complete)) return;
    for (const resource of ['wood', 'stone', 'gold', 'iron'] as const) {
      if (this.view.gatherers[resource].length < 2) continue;
      // The free node nearest to where its gatherers are working.
      const workers = this.view.gatherers[resource];
      const cx = workers.reduce((sum, unit) => sum + unit.x, 0) / workers.length;
      const cy = workers.reduce((sum, unit) => sum + unit.y, 0) / workers.length;
      const node = findNode(world, resource, cx, cy, 12, new Map());
      if (!node) continue;
      const drop = this.nearestDropOff(node.x + 0.5, node.y + 0.5);
      if (drop && Math.hypot(drop.x - node.x - 0.5, drop.y - node.y - 0.5) <= STOCKPILE_DISTANCE) continue;
      if (this.place(world, K.stockpile, { x: node.x + 0.5, y: node.y + 0.5 }, { minDistance: 2, maxDistance: 6 }, 1)) return;
    }
  }

  /** Military buildings, one at a time, in a fixed order. */
  private buildMilitary(world: World): void {
    const villagers = this.view.villagers.length;
    if (villagers < 7) return;
    const unfinishedMilitary = this.view.unfinished.some(
      (b) => b.kind !== K.hut && b.kind !== K.garden && b.kind !== K.farm && b.kind !== K.granary && b.kind !== K.stockpile,
    );
    if (unfinishedMilitary) return;

    const era = this.view.player.era;
    const camps = villagers >= 16 ? this.settings.warriorCamps : 1;
    const enemy = this.nearestEnemy(world);
    const facing = enemy ? { x: enemy.startX, y: enemy.startY } : undefined;
    const home = this.home();
    const heroes = this.settings.usesHeroesAndPriests;

    const plan: Array<{ kind: number; want: number; builders: number; near?: number }> = [{ kind: K.warriorCamp, want: 1, builders: 2 }];
    if (era >= 2) {
      plan.push({ kind: K.hunterLodge, want: 1, builders: 2 });
      if (heroes) plan.push({ kind: K.shrine, want: 1, builders: 2 });
      plan.push({ kind: K.watchtower, want: Math.min(1, this.settings.towers), builders: 2, near: 1 });
    }
    if (era >= 3) {
      plan.push({ kind: K.stable, want: 1, builders: 2 });
      if (heroes) plan.push({ kind: K.healingHouse, want: 1, builders: 2, near: 1 });
    }
    if (era >= 4 && this.settings.siege > 0) plan.push({ kind: K.siegeWorkshop, want: 1, builders: 2 });
    if (era >= 10) {
      plan.push({ kind: K.tankFactory, want: 1, builders: 2 });
      if (this.settings.planes > 0) plan.push({ kind: K.airport, want: 1, builders: 3 });
      // Flak around the base once enemy planes have been over it.
      if (this.seenPlanes > 0) plan.push({ kind: K.aaGun, want: Math.min(4, Math.ceil(this.seenPlanes / 2) + 1), builders: 1, near: 1 });
    }
    plan.push({ kind: K.warriorCamp, want: camps, builders: 2 });
    if (era >= 2) plan.push({ kind: K.watchtower, want: this.settings.towers, builders: 2, near: 1 });
    if (era >= 3 && villagers >= 24) plan.push({ kind: K.stable, want: Math.max(1, this.settings.warriorCamps), builders: 2 });

    for (const step of plan) {
      if (this.count(step.kind) >= step.want) continue;
      const options = step.near ? { minDistance: 5, maxDistance: 10, facing } : { minDistance: 6, maxDistance: 16, facing };
      this.place(world, step.kind, home, options, step.builders);
      return; // Wait for this one before planning the next.
    }
  }

  // -------------------------------------------------------------------------
  // Water
  // -------------------------------------------------------------------------

  /** A Dock on the nearest coast once the Copper era economy is running. */
  private buildDock(world: World): void {
    const { player } = this.view;
    if (player.era < buildingType(K.dock).era || this.view.villagers.length < 14 || this.count(K.dock) > 0) return;
    if (this.settings.fishingBoats === 0 && this.settings.fleet === 0) return;
    if (world.tick < this.nextDockCheck) return;
    this.nextDockCheck = world.tick + 10 * SECOND;
    this.place(world, K.dock, this.home(), { minDistance: 3, maxDistance: 34, coast: true }, 2);
  }

  /** Fishing boats while there's fish, and warships to answer the enemy's. */
  private trainNavy(): void {
    const { player } = this.view;
    const dock = this.completed(K.dock)[0];
    if (!dock || dock.queue.length >= 2) return;
    let room = player.populationCap - player.population - this.view.queuedTotal;
    if (room <= 0) return;
    const queued = (kind: number) => this.view.queued.get(kind) ?? 0;
    const saving = Object.keys(this.reserve).length > 0;

    const boats = this.view.boats.length + queued(K.fishingBoat);
    if (boats < this.settings.fishingBoats && canAffordAfterReserve(this.cash, this.reserve, unitType(K.fishingBoat).cost)) {
      this.spend(unitType(K.fishingBoat).cost);
      if (this.issue({ type: 'train', buildingId: dock.id, kind: K.fishingBoat })) {
        this.view.queuedTotal++;
        room--;
      }
    }
    if (room <= 0 || saving) return;

    // Warships only once enemy ships have been seen: as many warships as they have, plus a couple
    // (enough to sink fishing boats, if that's all they have).
    const enemyShips = [...this.seenNavy.values()].reduce((sum, n) => sum + n, 0);
    const boatsLately = this.enemyBoatsSeen >= 0 && this.lastTick - this.enemyBoatsSeen < 180 * SECOND;
    if (enemyShips < 0.5 && !boatsLately) return;
    const warships = new Map<number, number>();
    for (const unit of this.view.fleet) warships.set(unit.kind, (warships.get(unit.kind) ?? 0) + 1);
    for (const [kind, count] of this.view.queued) if (unitType(kind).naval && unitType(kind).attack) warships.set(kind, (warships.get(kind) ?? 0) + count);
    const fleetSize = [...warships.values()].reduce((sum, n) => sum + n, 0);
    const want = Math.min(this.settings.fleet, Math.ceil(enemyShips) + 2);
    if (fleetSize >= want) return;
    const choices = buildingType(K.dock)
      .trains.map(unitKind)
      .filter((kind) => {
        const type = unitType(kind);
        return type.attack && player.research.canTrain(kind, player.era);
      })
      .sort((a, b) => a - b);
    const enemy = new Map<number, number>();
    for (const [kind, count] of this.seenNavy) if (count >= 0.5) enemy.set(kind, count);
    const weights = counterWeights(choices, enemy);
    const total = [...weights.values()].reduce((sum, n) => sum + n, 0);
    let pick = -1;
    let best = -Infinity;
    for (const kind of choices) {
      const shortfall = ((weights.get(kind) ?? 0) / total) * (fleetSize + 1) - (warships.get(kind) ?? 0);
      if (shortfall > best && canAffordAfterReserve(this.cash, this.reserve, unitType(kind).cost)) {
        best = shortfall;
        pick = kind;
      }
    }
    if (pick < 0) return;
    this.spend(unitType(pick).cost);
    if (this.issue({ type: 'train', buildingId: dock.id, kind: pick })) this.view.queuedTotal++;
  }

  /** Idle boats fish; warships go after enemy ships on the same water, or wait by the Dock. */
  private useNavy(world: World): void {
    const counts = this.view.nodeCounts;
    for (const boat of this.view.boats) {
      if (boat.task || boat.order || boat.pathPending || boat.attackTargetId !== 0) continue;
      const fish = findNode(world, 'food', boat.x, boat.y, 40, counts, 0, true);
      if (!fish) continue;
      counts.set(fish.id, (counts.get(fish.id) ?? 0) + 1);
      this.issue({ type: 'gather', unitIds: [boat.id], targetId: fish.id });
    }

    if (this.view.fleet.length === 0) return;
    const water = world.water;
    const byTarget = new Map<number, number[]>();
    const waiting: number[] = [];
    const dock = this.completed(K.dock)[0];
    for (const ship of this.view.fleet) {
      if (ship.attackTargetId !== 0 && world.units.has(ship.attackTargetId)) continue;
      const region = water.region(Math.floor(ship.x), Math.floor(ship.y));
      let target: Unit | null = null;
      let bestDistance = Infinity;
      for (const enemy of this.view.enemyShips) {
        if (water.region(Math.floor(enemy.x), Math.floor(enemy.y)) !== region) continue;
        // Warships first, then boats.
        const distance = (enemy.x - ship.x) ** 2 + (enemy.y - ship.y) ** 2 + (unitType(enemy.kind).attack ? 0 : 400);
        if (distance < bestDistance) {
          bestDistance = distance;
          target = enemy;
        }
      }
      if (target) {
        const list = byTarget.get(target.id) ?? [];
        list.push(ship.id);
        byTarget.set(target.id, list);
      } else if (!ship.order && dock && distanceToArea(ship.x, ship.y, dock) > 8) {
        waiting.push(ship.id);
      }
    }
    for (const [targetId, unitIds] of byTarget) this.issue({ type: 'attack', unitIds, targetId });
    if (waiting.length > 0 && dock) {
      this.issue({ type: 'move', unitIds: waiting, x: dock.x + dock.size / 2, y: dock.y + dock.size / 2 });
    }
  }

  // -------------------------------------------------------------------------
  // Army
  // -------------------------------------------------------------------------

  private trainArmy(): void {
    const { player } = this.view;
    const underAttack = this.view.threats.length > 0;
    const villagers = this.view.villagers.length;
    // Economy first, unless attacked: until most villagers are there, only enough soldiers for the first wave.
    const booming = player.era === 1 && villagers < Math.max(this.settings.advanceAtVillagers, this.settings.villagers * 0.75);
    const saving = Object.keys(this.reserve).length > 0;
    let cap = this.settings.armyCap;
    if (!underAttack && (booming || saving)) cap = Math.min(cap, this.settings.firstWave + 2);
    if (!underAttack && villagers < Math.min(10, this.settings.villagers)) return;
    // Leave food for the next villager while still growing.
    const keep: Cost = villagers < this.settings.villagers && !underAttack ? { food: 50 } : {};

    const armyKinds = new Map<number, number>();
    for (const unit of this.view.army) armyKinds.set(unit.kind, (armyKinds.get(unit.kind) ?? 0) + 1);
    for (const [kind, count] of this.view.queued) if (kind !== K.villager && !unitType(kind).air) armyKinds.set(kind, (armyKinds.get(kind) ?? 0) + count);
    let armySize = [...armyKinds.values()].reduce((sum, n) => sum + n, 0);
    let room = player.populationCap - player.population - this.view.queuedTotal;

    const buildings = [
      ...[...this.view.byKind.entries()]
        .filter(([kind]) => kind !== K.hearth && kind !== K.dock && buildingType(kind).trains.length > 0)
        .flatMap(([, list]) => list.filter((b) => b.complete)),
      ...(this.view.hearth?.complete && this.view.hearth.advance < 0 ? [this.view.hearth] : []),
    ];

    // Soldiers: what beats the enemy army seen lately, among what these buildings can train.
    const fighters = new Set<number>();
    for (const building of buildings) {
      for (const id of buildingType(building.kind).trains) {
        const kind = unitKind(id);
        if (this.isFighter(kind)) fighters.add(kind);
      }
    }
    const weights = counterWeights([...fighters].sort((a, b) => a - b), this.enemyFighters());
    const totalWeight = [...weights.values()].reduce((sum, n) => sum + n, 0);
    const siegeWant = player.era >= 4 && armySize >= 10 ? this.settings.siege : 0;

    // The Airport first: planes don't count toward the army cap (they aren't part of a wave).
    buildings.sort((a, b) => Number(b.kind === K.airport) - Number(a.kind === K.airport));
    const planes = this.view.planes.length + [...this.view.queued].filter(([kind]) => unitType(kind).air).reduce((sum, [, n]) => sum + n, 0);
    for (const building of buildings) {
      if (room <= 0) return;
      if (building.kind === K.airport ? planes >= this.settings.planes : armySize >= cap) continue;
      if (building.queue.length >= 2) continue;
      // Pick what this building trains that the army is shortest of.
      let pick = -1;
      let bestShortfall = -Infinity;
      for (const id of buildingType(building.kind).trains) {
        const kind = unitKind(id);
        const type = unitType(kind);
        if (kind === K.villager || !player.research.canTrain(kind, player.era)) continue;
        const have = type.air
          ? this.view.planes.filter((unit) => unit.kind === kind).length + (this.view.queued.get(kind) ?? 0)
          : (armyKinds.get(kind) ?? 0);
        let shortfall: number;
        if (type.hero) {
          if (!this.settings.usesHeroesAndPriests || have > 0 || armySize < 8) continue;
          shortfall = 1;
        } else if (type.class === 'priest') {
          if (!this.settings.usesHeroesAndPriests) continue;
          const want = this.difficulty === 'hard' ? 2 : 1;
          if (have >= want) continue;
          shortfall = (want - have) / want;
        } else if (type.air) {
          // A few planes: fighters against enemy planes, bombers and fighter-bombers otherwise.
          const want = this.planeWant(kind);
          if (have >= want) continue;
          shortfall = (want - have) / want + 0.5;
        } else if (type.attack?.airOnly) {
          // Flak once enemy planes have been seen.
          const want = Math.ceil(this.seenPlanes / 2);
          if (have >= want) continue;
          shortfall = (want - have) / want + 0.5;
        } else if (!type.attack) {
          // Siege towers: it doesn't use them (and they wouldn't count as army, so it would never stop).
          continue;
        } else if (type.class === 'siege' && !this.isFighter(kind)) {
          // Rams for buildings, a thrower to break up crowds (just throwers and guns once rams are gone).
          const rams = player.era < 8;
          const want = type.attack?.buildingsOnly ? Math.ceil(siegeWant * 0.67) : rams ? Math.floor(siegeWant * 0.5) : siegeWant;
          if (have >= want) continue;
          shortfall = (want - have) / want;
        } else {
          const weight = weights.get(kind) ?? 0;
          if (weight === 0) continue;
          shortfall = (weight / totalWeight) * (armySize + 1) - have;
        }
        if (shortfall > bestShortfall && canAffordAfterReserve(this.cash, addCosts(this.reserve, keep), type.cost)) {
          bestShortfall = shortfall;
          pick = kind;
        }
      }
      if (pick < 0 || !canAffordAfterReserve(this.cash, addCosts(this.reserve, keep), unitType(pick).cost)) continue;
      this.spend(unitType(pick).cost);
      if (!this.issue({ type: 'train', buildingId: building.id, kind: pick })) return;
      if (!unitType(pick).air) {
        armyKinds.set(pick, (armyKinds.get(pick) ?? 0) + 1);
        armySize++;
      }
      room--;
      this.view.queuedTotal++;
    }
  }

  /** How many planes of this kind to keep. */
  private planeWant(kind: number): number {
    const total = this.settings.planes;
    if (total <= 0) return 0;
    if (this.seenPlanes > 0) {
      // Fighters to match the enemy's planes, the rest bombers.
      if (kind === K.fighter) return Math.min(total, Math.max(1, Math.ceil(this.seenPlanes)));
      if (kind === K.bomber) return Math.max(0, total - Math.ceil(this.seenPlanes));
      return 0;
    }
    if (kind === K.bomber) return Math.ceil(total / 2);
    if (kind === K.fighterBomber) return Math.floor(total / 2);
    return 0;
  }

  /**
   * Sends ready planes out: fighters over the base when enemy planes are
   * about, bombers at the enemy building the wave is headed for (or the
   * nearest one known), fighter-bombers at enemy soldiers near the base or
   * ahead of the wave.
   */
  private useAir(world: World): void {
    if (this.view.planes.length === 0 || world.tick < this.nextSortieCheck) return;
    this.nextSortieCheck = world.tick + 3 * SECOND;
    const ready = this.view.planes.filter((unit) => unit.air?.mode === 'parked' && unit.air.rearm === 0 && !unit.air.queued);
    if (ready.length === 0) return;
    const home = this.home();
    const fighters = ready.filter((unit) => unit.kind === K.fighter);
    const strikers = ready.filter((unit) => unit.kind !== K.fighter);

    // Fighters: chase enemy planes in sight, else wait for them.
    const enemyPlane = this.view.enemyPlanes[0];
    if (fighters.length > 0 && enemyPlane) {
      this.issue({ type: 'attack', unitIds: fighters.map((unit) => unit.id), targetId: enemyPlane.id });
    } else if (fighters.length > 0 && this.wave && this.seenPlanes > 0) {
      // Cover the wave from enemy planes.
      this.issue({ type: 'move', unitIds: fighters.map((unit) => unit.id), x: this.wave.target.x, y: this.wave.target.y });
    }

    // Bombers and fighter-bombers: enemies at the base first, then the wave's target, then any known building.
    if (strikers.length === 0) return;
    const threat = this.view.threats[0];
    if (threat) {
      this.issue({ type: 'attack', unitIds: strikers.map((unit) => unit.id), targetId: threat.id });
      return;
    }
    const origin = this.wave ? this.wave.target : home;
    let best: { id: number; distance: number } | null = null;
    for (const [id, known] of this.knownBuildings) {
      if (!world.buildings.has(id)) continue;
      const distance = Math.hypot(known.x - origin.x, known.y - origin.y);
      if (!best || distance < best.distance) best = { id, distance };
    }
    // Only once there is something to hit and an army to follow up (or a wave on its way).
    if (best && (this.wave || this.view.army.length >= this.settings.firstWave)) {
      const known = this.knownBuildings.get(best.id);
      if (known) this.issue({ type: 'move', unitIds: strikers.map((unit) => unit.id), x: known.x + known.size / 2, y: known.y + known.size / 2 });
    }
  }

  /**
   * Research, a little at a time: line upgrades for soldiers it has (as soon
   * as it can afford them), then (by difficulty) gathering and town techs,
   * then improvements to its biggest lines and tower techs. Never while
   * saving for the next era, and never two at once at one building.
   */
  private research(world: World): void {
    if (world.tick % (RESEARCH_EVERY * SECOND) >= this.settings.thinkEvery) return;
    if (Object.keys(this.reserve).length > 0 || this.view.threats.length > 0) return;
    const { player } = this.view;
    const lines = new Map<string, number>();
    for (const unit of this.view.army) {
      const root = LINE_ROOT[unit.kind] ?? '';
      lines.set(root, (lines.get(root) ?? 0) + 1);
    }
    const level = this.settings.research;
    // Keep enough back for a villager and a soldier or two.
    const keep: Cost = { food: 100, wood: 60, gold: 40, iron: 40 };
    const scored: Array<{ index: number; score: number }> = [];
    TECHS.forEach((tech, index) => {
      if (tech.era > player.era || player.research.has(index) || isTechQueued(world, this.playerId, index)) return;
      let score = 0;
      if (tech.kind === 'upgrade') {
        const root = tech.unit ? (LINE_ROOT[unitKind(tech.unit)] ?? '') : '';
        score = 10 + (lines.get(root) ?? 0);
        if ((lines.get(root) ?? 0) === 0) return;
      } else if (tech.kind === 'improve') {
        if (level !== 'all') return;
        const count = lines.get(tech.unit ?? '') ?? 0;
        if (count < 6) return;
        score = count / 2;
      } else {
        if (level === 'upgrades') return;
        const gathering = tech.effects.some((e) => e.type === 'gather' || e.type === 'population');
        const tower = tech.effects.some((e) => e.type === 'towerLevel');
        if (gathering) score = 8;
        else if (tower) score = level === 'all' && this.count(K.watchtower) > 0 ? 3 : 0;
        else score = level === 'all' ? 1 : 0;
        if (score === 0) return;
      }
      scored.push({ index, score });
    });
    scored.sort((a, b) => b.score - a.score || a.index - b.index);
    let started = 0;
    const used = new Set<number>();
    for (const { index } of scored) {
      if (started >= 2) return;
      const tech = TECHS[index];
      if (!tech) continue;
      const building = [...this.view.byKind.entries()]
        .filter(([kind]) => tech.buildings.includes(buildingType(kind).id))
        .flatMap(([, list]) => list)
        .find((b) => b.complete && !used.has(b.id) && b.queue.length === 0 && b.advance < 0 && researchProblem(world, player, b, index) === null);
      if (!building) continue;
      const cost = techCost(world, player, index);
      if (!canAffordAfterReserve(this.cash, keep, cost)) continue;
      this.spend(cost);
      if (!this.issue({ type: 'research', buildingId: building.id, tech: index })) return;
      used.add(building.id);
      started++;
    }
  }

  /** Line soldiers the counter-picking chooses between (not heroes, priests, siege or scouts). */
  private isFighter(kind: number): boolean {
    const type = unitType(kind);
    const era = this.view.player.era;
    if (!this.view.player.research.canTrain(kind, era) || !type.attack || type.hero) return false;
    if (type.air || type.attack.airOnly) return false; // Planes and anti-aircraft are trained apart.
    // Field guns that don't splash (the AT Gun) fight like soldiers; the rest of siege is trained apart.
    if ((type.class === 'siege' && (type.attack.splash || type.attack.buildingsOnly)) || type.class === 'scout' || type.class === 'villager') return false;
    // Units two or more eras old that never upgrade (slingers, brutes) are left behind.
    return type.era >= era - 1 || type.class === 'infantry' || type.class === 'spear' || type.class === 'archer';
  }

  /** Enemy soldiers seen lately, by kind. */
  private enemyFighters(): Map<number, number> {
    const army = new Map<number, number>();
    for (const [kind, count] of this.seenArmy) if (count >= 0.5) army.set(kind, count);
    return army;
  }

  /** Updates what it knows of enemy armies: the most of each kind seen at once, fading out of sight. */
  private noteEnemyArmy(): void {
    const fade = 0.5 ** (this.settings.thinkEvery / (ARMY_MEMORY_HALF_LIFE * SECOND));
    const visible = new Map<number, number>();
    const fleet = new Map<number, number>();
    for (const enemy of [...this.view.enemies, ...this.view.enemyShips]) {
      const type = unitType(enemy.kind);
      if (!type.attack || type.gather || type.attack.buildingsOnly) continue;
      const seen = type.naval ? fleet : visible;
      seen.set(enemy.kind, (seen.get(enemy.kind) ?? 0) + 1);
    }
    if (this.view.enemyShips.some((ship) => !unitType(ship.kind).attack)) this.enemyBoatsSeen = this.lastTick;
    this.seenPlanes = Math.max(this.seenPlanes * fade, this.view.enemyPlanes.length);
    if (this.seenPlanes < 0.3) this.seenPlanes = 0;
    for (const [memory, now] of [[this.seenArmy, visible], [this.seenNavy, fleet]] as const) {
      for (const [kind, count] of memory) {
        const next = count * fade;
        if (next < 0.1 && !now.has(kind)) memory.delete(kind);
        else memory.set(kind, next);
      }
      for (const [kind, count] of now) memory.set(kind, Math.max(memory.get(kind) ?? 0, count));
    }
  }

  /** New soldiers walk to the gathering point. */
  private setRallies(): void {
    const ids: number[] = [];
    for (const [kind, list] of this.view.byKind) {
      if (buildingType(kind).trains.length === 0 || kind === K.hearth || kind === K.dock) continue;
      for (const building of list) {
        if (building.complete && building.id && !this.rallied.has(building.id)) ids.push(building.id);
      }
    }
    if (ids.length === 0) return;
    const point = this.rallyPoint;
    if (!point) return;
    if (this.issue({ type: 'rally', buildingIds: ids, x: point.x, y: point.y, targetId: 0 })) {
      for (const id of ids) this.rallied.add(id);
    }
  }

  /** Sends the runner to look at the nearest tribe early on, then brings it home. */
  private scout(world: World): void {
    if (this.difficulty === 'easy') return;
    if (this.scoutId === 0 && world.tick >= 5 * SECOND && world.tick < 60 * SECOND) {
      const runner = this.view.army.find((unit) => unit.kind === K.warDog);
      const enemy = this.nearestEnemy(world);
      if (!runner || !enemy) return;
      this.scoutId = runner.id;
      this.scoutHomeTick = world.tick + 90 * SECOND;
      this.view.army = this.view.army.filter((unit) => unit !== runner);
      this.issue({ type: 'move', unitIds: [runner.id], x: enemy.startX + 0.5, y: enemy.startY + 0.5 });
      return;
    }
    if (this.scoutId > 0 && (world.tick >= this.scoutHomeTick || !world.units.has(this.scoutId))) {
      if (world.units.has(this.scoutId)) {
        const point = this.gatherPoint(world);
        this.issue({ type: 'move', unitIds: [this.scoutId], x: point.x, y: point.y });
      }
      this.scoutId = -1; // Back in the army from the next decision.
    }
  }

  // -------------------------------------------------------------------------
  // Attack waves
  // -------------------------------------------------------------------------

  private attack(world: World): void {
    if (!this.wave) {
      this.startWave(world);
      return;
    }
    const wave = this.wave;
    this.reinforce(wave);
    const units = wave.unitIds.map((id) => world.units.get(id)).filter((unit): unit is Unit => unit !== undefined);
    wave.unitIds = units.map((unit) => unit.id);
    if (units.length === 0 || units.length < wave.startSize * this.settings.retreatAt) {
      if (units.length > 0) {
        const point = this.gatherPoint(world);
        this.issue({ type: 'move', unitIds: wave.unitIds, x: point.x, y: point.y });
      }
      this.endWave(world, true);
      return;
    }

    const target = playerById(world, wave.targetPlayer);
    if (!target || target.defeated) {
      const next = this.nearestEnemy(world);
      if (!next) {
        this.endWave(world, false);
        return;
      }
      wave.targetPlayer = next.id;
      wave.target = this.targetFor(next);
    }

    const cx = units.reduce((sum, unit) => sum + unit.x, 0) / units.length;
    const cy = units.reduce((sum, unit) => sum + unit.y, 0) / units.length;
    const isRam = (unit: Unit) => unitType(unit.kind).attack?.buildingsOnly === true;
    const busy = (unit: Unit) => unit.attackTargetId !== 0 && (world.units.has(unit.attackTargetId) || world.buildings.has(unit.attackTargetId));
    const free = units.filter((unit) => unitType(unit.kind).attack && !isRam(unit) && !busy(unit));
    const rams = units.filter((unit) => isRam(unit) && !busy(unit));

    // Fight what's close: soldiers first, then towers, then other buildings.
    const near = (x: number, y: number) => Math.hypot(x - cx, y - cy) < ENGAGE_RADIUS;
    for (const [id, until] of wave.ignore) if (world.tick >= until) wave.ignore.delete(id);
    const enemyUnits = this.view.enemies.filter((enemy) => !wave.ignore.has(enemy.id) && near(enemy.x, enemy.y));
    const enemyBuildings = this.view.enemyBuildings.filter(
      (b) => !wave.ignore.has(b.id) && near(b.x + b.size / 2, b.y + b.size / 2),
    );
    let targetId = 0;
    if (enemyUnits.length > 0) {
      const fighters = enemyUnits.filter((enemy) => unitType(enemy.kind).attack && !unitType(enemy.kind).gather);
      targetId = closest(fighters.length > 0 ? fighters : enemyUnits, cx, cy).id;
    } else if (enemyBuildings.length > 0) {
      const towers = enemyBuildings.filter((b) => buildingType(b.kind).attack);
      const pool = towers.length > 0 ? towers : enemyBuildings;
      targetId = closest(
        pool.map((b) => ({ id: b.id, x: b.x + b.size / 2, y: b.y + b.size / 2 })),
        cx,
        cy,
      ).id;
    }
    // The same target for too long: it's somewhere the wave can't get to. Leave it be.
    const focusHp = (id: number) => {
      const unit = world.units.get(id);
      if (unit) return unit.hp;
      const building = world.buildings.get(id);
      return building ? buildingHealth(building) : 0;
    };
    if (targetId !== wave.focusId) {
      wave.focusId = targetId;
      wave.focusSince = world.tick;
      wave.focusHp = focusHp(targetId);
    } else if (targetId !== 0 && focusHp(targetId) < wave.focusHp) {
      // Still doing damage: not stuck.
      wave.focusSince = world.tick;
      wave.focusHp = focusHp(targetId);
    } else if (targetId !== 0 && world.tick - wave.focusSince > 40 * SECOND) {
      wave.ignore.set(targetId, world.tick + 60 * SECOND);
      wave.focusId = 0;
      targetId = 0;
    }
    // Rams go for the nearest building in reach, whatever else is going on.
    if (rams.length > 0 && enemyBuildings.length > 0) {
      const building = closest(
        enemyBuildings.map((b) => ({ id: b.id, x: b.x + b.size / 2, y: b.y + b.size / 2 })),
        cx,
        cy,
      );
      this.issue({ type: 'attack', unitIds: rams.map((u) => u.id), targetId: building.id });
      rams.length = 0;
    }
    this.lastEngaged = targetId !== 0;
    if (targetId !== 0) {
      if (free.length > 0) this.issue({ type: 'attack', unitIds: free.map((u) => u.id), targetId });
      // Healers, priests and rams with nothing to ram follow the fight.
      const healers = units.filter((unit) => (!unitType(unit.kind).attack || rams.includes(unit)) && !unit.order && !unit.cast);
      if (healers.length > 0) this.issue({ type: 'move', unitIds: healers.map((u) => u.id), x: cx, y: cy });
      return;
    }

    // Searching: small groups look all over until anything of the enemy shows up.
    if (wave.searching) {
      const seen = this.view.enemies[0] ?? this.view.enemyBuildings[0];
      const known = [...this.knownBuildings.values()].some((b) => b.owner === wave.targetPlayer);
      if (seen || known) {
        wave.searching = false;
        wave.target = seen ? { x: seen.x + 0.5, y: seen.y + 0.5 } : this.targetFor(target ?? (this.nearestEnemy(world) as SimPlayer));
        wave.lastMove = -1000;
      } else {
        const idle = units.filter((unit) => !unit.order && unit.attackTargetId === 0);
        for (let i = 0; i < idle.length; i += 3) {
          const point = this.randomPoint(world);
          this.issue({ type: 'move', unitIds: idle.slice(i, i + 3).map((u) => u.id), x: point.x, y: point.y });
        }
        return;
      }
    }

    // Nothing in sight: march on. Once there, pick the next known building (or look around).
    if (Math.hypot(wave.target.x - cx, wave.target.y - cy) < 4) {
      const next = target && !target.defeated ? target : this.nearestEnemy(world);
      if (next) {
        const found = this.knownTarget(next, { x: cx, y: cy });
        const start = { x: next.startX + 0.5, y: next.startY + 0.5 };
        if (found) wave.target = found;
        else if (Math.hypot(start.x - cx, start.y - cy) > 6) wave.target = start;
        else wave.searching = true;
      }
      wave.lastMove = -1000;
    }
    const moving = units.filter((unit) => unit.order !== null).length;
    const sinceMove = world.tick - wave.lastMove;
    if (sinceMove >= 6 * SECOND || (moving < units.length / 2 && sinceMove >= 2 * SECOND)) {
      const idle = units.filter((unit) => unit.attackTargetId === 0 && !unit.cast);
      if (idle.length > 0) this.issue({ type: 'move', unitIds: idle.map((u) => u.id), x: wave.target.x, y: wave.target.y });
      wave.lastMove = world.tick;
    }
  }

  /** Enough new soldiers at home (and no trouble there): they go and join the wave. */
  private reinforce(wave: Wave): void {
    if (this.view.threats.length > 0) return;
    const inWave = new Set(wave.unitIds);
    const fresh = this.view.army.filter((unit) => !inWave.has(unit.id));
    if (fresh.filter((unit) => unitType(unit.kind).attack).length < Math.max(6, this.waveSize / 2)) return;
    const ids = fresh.map((unit) => unit.id);
    wave.unitIds.push(...ids);
    wave.startSize += ids.length;
    this.issue({ type: 'move', unitIds: ids, x: wave.target.x, y: wave.target.y });
  }

  private startWave(world: World): void {
    if (world.tick < this.nextWaveTick || this.view.threats.length > 0) return;
    const fighters = this.view.army.filter((unit) => unitType(unit.kind).attack);
    if (fighters.length < this.waveSize) return;
    const enemy = this.nearestEnemy(world);
    if (!enemy) return;
    const unitIds = this.view.army.map((unit) => unit.id);
    const target = this.targetFor(enemy);
    this.wave = {
      unitIds,
      startSize: unitIds.length,
      targetPlayer: enemy.id,
      target,
      lastMove: world.tick,
      searching: false,
      focusId: 0,
      focusSince: 0,
      focusHp: 0,
      ignore: new Map(),
    };
    this.issue({ type: 'move', unitIds, x: target.x, y: target.y });
  }

  private endWave(world: World, grow: boolean): void {
    this.wave = null;
    if (grow) this.waveSize = Math.min(this.settings.maxWave, this.waveSize + this.settings.waveGrowth);
    this.nextWaveTick = world.tick + (45 + this.rng.int(0, 30)) * SECOND;
  }

  /** Where to march against a tribe: its known building nearest to us, else where it started. */
  private targetFor(enemy: SimPlayer): { x: number; y: number } {
    return this.knownTarget(enemy, this.home()) ?? { x: enemy.startX + 0.5, y: enemy.startY + 0.5 };
  }

  /** The tribe's remembered building nearest to a point, or null if none is known. */
  private knownTarget(enemy: SimPlayer, origin: { x: number; y: number }): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestDistance = Infinity;
    for (const known of this.knownBuildings.values()) {
      if (known.owner !== enemy.id) continue;
      const x = known.x + known.size / 2;
      const y = known.y + known.size / 2;
      const distance = Math.hypot(x - origin.x, y - origin.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { x, y };
      }
    }
    return best;
  }

  /** A random land tile to look around. */
  private randomPoint(world: World): { x: number; y: number } {
    for (let tries = 0; tries < 20; tries++) {
      const x = this.rng.int(3, this.mapSize - 4);
      const y = this.rng.int(3, this.mapSize - 4);
      if (!world.grid.isBlocked(x, y)) return { x: x + 0.5, y: y + 0.5 };
    }
    return this.home();
  }

  // -------------------------------------------------------------------------
  // Abilities
  // -------------------------------------------------------------------------

  private useAbilities(): void {
    if (!this.settings.usesHeroesAndPriests) return;
    for (const unit of this.view.army) {
      const ability = this.view.player.research.unit(unit.kind).ability;
      if (!ability || unit.abilityCooldown > 0 || unit.cast) continue;
      const near = (radius: number) =>
        this.view.enemies.filter((enemy) => Math.hypot(enemy.x - unit.x, enemy.y - unit.y) < radius && !unitType(enemy.kind).gather).length;
      if (ability.id === 'warcry' || ability.id === 'shield_wall' || ability.id === 'battle_cry') {
        if (near(ability.radius) >= 3) this.issue({ type: 'ability', unitIds: [unit.id], x: unit.x, y: unit.y });
      } else if (ability.id === 'rally') {
        const hurt = this.view.army.filter(
          (own) => Math.hypot(own.x - unit.x, own.y - unit.y) < ability.radius && own.hp < unitType(own.kind).hp * 0.5,
        ).length;
        if (hurt >= 4) this.issue({ type: 'ability', unitIds: [unit.id], x: unit.x, y: unit.y });
      } else if (ability.id === 'lightning' || ability.id === 'plague') {
        const best = this.bunched(unit, ability.range + 3, ability.radius, 2);
        if (best) this.issue({ type: 'ability', unitIds: [unit.id], x: best.x, y: best.y });
      } else if (ability.id === 'convert') {
        // The most valuable enemy soldier in reach (heroes can't be converted).
        let best: Unit | null = null;
        let bestValue = 100;
        for (const enemy of this.view.enemies) {
          const type = unitType(enemy.kind);
          if (type.hero || Math.hypot(enemy.x - unit.x, enemy.y - unit.y) > ability.range + 2) continue;
          const value = costTotal(type.cost);
          if (value > bestValue) {
            bestValue = value;
            best = enemy;
          }
        }
        if (best) this.issue({ type: 'ability', unitIds: [unit.id], x: best.x, y: best.y });
      }
    }
  }

  /** The enemy within reach with the most others within radius of it (more than `more`), or null. */
  private bunched(unit: Unit, reach: number, radius: number, more: number): Unit | null {
    const candidates = this.view.enemies.filter((enemy) => Math.hypot(enemy.x - unit.x, enemy.y - unit.y) < reach);
    let best: Unit | null = null;
    let bestCount = more;
    for (const enemy of candidates) {
      let count = 0;
      for (const other of candidates) {
        if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= radius) count++;
      }
      if (count > bestCount) {
        bestCount = count;
        best = enemy;
      }
    }
    return best;
  }
}

function canAffordAfterReserve(cash: Resources, reserve: Cost, cost: Cost): boolean {
  return RESOURCE_TYPES.every((type) => cash[type] - (reserve[type] ?? 0) >= (cost[type] ?? 0));
}

function addCosts(a: Cost, b: Cost): Cost {
  const sum: Cost = {};
  for (const type of RESOURCE_TYPES) sum[type] = (a[type] ?? 0) + (b[type] ?? 0);
  return sum;
}

function closest<T extends { id: number; x: number; y: number }>(list: T[], x: number, y: number): T {
  let best = list[0] as T;
  let bestDistance = Infinity;
  for (const item of list) {
    const distance = (item.x - x) ** 2 + (item.y - y) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = item;
    }
  }
  return best;
}
