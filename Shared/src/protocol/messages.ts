// Every message sent between client and server. Both sides import these
// types, so a change here is checked at compile time on both ends.

import type { MapSettings } from '../map/types';
import type { PlayerCommand } from '../sim/commands';
import type { PlayerTally } from '../sim/stats';

/** Bump whenever a message changes. Clients with a different version are asked to refresh. */
export const PROTOCOL_VERSION = 13;

/** Positions are sent as integers in 1/64 tile steps to keep messages small. */
export const POSITION_SCALE = 64;

export type RoomPhase = 'lobby' | 'playing';

/** How strong a computer player is. */
export type AiDifficulty = 'easy' | 'normal' | 'hard';
export const AI_DIFFICULTIES: readonly AiDifficulty[] = ['easy', 'normal', 'hard'];

export interface LobbyPlayer {
  id: number;
  name: string;
  color: number;
  isHost: boolean;
  /** Set for computer players. */
  ai?: AiDifficulty;
  /** A person whose connection dropped; their seat is kept while they reconnect. */
  offline?: boolean;
}

/** Longest chat message, in characters. */
export const CHAT_MAX_LENGTH = 200;

/** One player's end-of-match stats: the simulation's totals plus the timeline. */
export interface PlayerMatchStats extends PlayerTally {
  id: number;
  /** Tick the player was knocked out (or resigned), or -1 if they lasted to the end. */
  outTick: number;
  /** Timeline samples, one every MatchStats.sampleTicks from tick 0, plus one at the end. */
  villagers: number[];
  army: number[];
  /** Total resources gathered so far. */
  gatheredTotal: number[];
}

/** Everything the stats screen shows. */
export interface MatchStats {
  /** How long the match ran. */
  ticks: number;
  /** Ticks between timeline samples. */
  sampleTicks: number;
  players: PlayerMatchStats[];
}

export interface MatchPlayer {
  id: number;
  name: string;
  color: number;
  slot: number;
  /** Set for computer players. */
  ai?: AiDifficulty;
}

/**
 * [id, owner player id, kind, x × 64, y × 64, facing 0-7, flags, carried amount, hp, ability cooldown in whole seconds]
 * flags: bit 0 moving, bit 1 working, bits 9-11 carried resource (0 none, else RESOURCE_TYPES index + 1),
 * bit 4 carcass (the carried amount is then the food left), bit 5 fighting, bit 6 war cry bonus,
 * bit 7 shield wall, bit 8 plague, bit 12 a plane in the air, bit 13 a plane parked at its Airport.
 * For a transport ship, the carried amount is how many units it holds; for a plane, its fuel left in percent, and its ability cooldown is the seconds until it is rearmed.
 * Owner 0 is nature (wild animals).
 */
export type UnitSnapshot = [number, number, number, number, number, number, number, number, number, number];

export const UNIT_FLAG_MOVING = 1;
export const UNIT_FLAG_WORKING = 2;
export const UNIT_CARRY_SHIFT = 9;
export const UNIT_CARRY_MASK = 7;
export const UNIT_FLAG_CARCASS = 16;
export const UNIT_FLAG_FIGHTING = 32;
export const UNIT_FLAG_BUFFED = 64;
export const UNIT_FLAG_SHIELDED = 128;
export const UNIT_FLAG_PLAGUED = 256;
export const UNIT_FLAG_FLYING = 4096;
export const UNIT_FLAG_PARKED = 8192;

/** Effect kinds by index in EffectSnapshot. Only add at the end. */
export const EFFECT_KINDS = ['lightning', 'warcry', 'heal', 'era', 'convert', 'shield', 'plague', 'rally', 'splash', 'battle_cry'] as const;

/** Something to show once: [EFFECT_KINDS index, x × 64, y × 64]. */
export type EffectSnapshot = [number, number, number];

/** Projectile kinds by index in ShotSnapshot. Only add at the end. */
export const PROJECTILE_KINDS = ['rock', 'arrow', 'spear', 'bullet', 'shell', 'bomb'] as const;
export type ProjectileKind = (typeof PROJECTILE_KINDS)[number];

/** A thrown projectile: [start x × 64, start y × 64, target id, flight time in ticks, PROJECTILE_KINDS index]. */
export type ShotSnapshot = [number, number, number, number, number];

export interface BuildingSnapshot {
  id: number;
  owner: number;
  kind: number;
  /** Top-left tile. */
  x: number;
  y: number;
  /** Construction progress in thousandths (1000 = finished). */
  built: number;
  /** Current health (whole points). */
  hp: number;
  /** Full health when finished (research and wonders change it). Scaled by construction progress while building. */
  maxHp: number;
  /**
   * Your buildings only: the queue (a unit kind; RESEARCH_QUEUE_BASE + tech index;
   * or UPGRADE_QUEUE_BASE + the building kind it becomes), progress of the first
   * in thousandths, and the rally point.
   */
  queue?: number[];
  train?: number;
  rally?: [number, number];
  /** Your Hearth while advancing to the next era: progress in thousandths. */
  advance?: number;
}

/** [food, wood, stone, gold, iron, population, population cap] */
export type PlayerStats = [number, number, number, number, number, number, number];
export const STATS_POPULATION = 5;
export const STATS_POPULATION_CAP = 6;

/** [unit id, x0 × 64, y0 × 64, x1 × 64, y1 × 64, ...]: remaining waypoints of one of your units (none = idle). */
export type PathSnapshot = number[];

/** Sent with matchStart when a player rejoins a match already under way. */
export interface MatchResume {
  tick: number;
  /** [player id, era] for every player past the first era. */
  eras: Array<[number, number]>;
  /** Players already out. */
  defeated: number[];
  /**
   * The tiles you had explored, row by row, as run lengths: unexplored,
   * explored, unexplored, ... (the first run can be 0).
   */
  explored: number[];
  /** Players whose connection is down right now. */
  offline: number[];
  /** [player id, tech indexes] for every player who has researched something. */
  research: Array<[number, number[]]>;
  /** Wonder victory timers: [player id, tick they win at]. */
  wonders: Array<[number, number]>;
}

// ---------------------------------------------------------------------------
// Client to server
// ---------------------------------------------------------------------------

export type ClientMessage =
  | { t: 'createRoom'; version: number; name: string }
  | { t: 'joinRoom'; version: number; name: string; code: string }
  /** Take back your seat after a dropped connection or a page reload, with the token from joined. */
  | { t: 'resume'; version: number; code: string; token: string }
  | { t: 'leaveRoom' }
  | { t: 'startMatch' }
  /** Host only: add a computer player, change its difficulty, or remove it. */
  | { t: 'addAi'; difficulty: AiDifficulty }
  | { t: 'setAi'; playerId: number; difficulty: AiDifficulty }
  | { t: 'removeAi'; playerId: number }
  | { t: 'command'; command: PlayerCommand }
  /** Chat to everyone in the match. */
  | { t: 'chat'; text: string }
  | { t: 'ping'; id: number };

// ---------------------------------------------------------------------------
// Server to client
// ---------------------------------------------------------------------------

export type ServerMessage =
  | { t: 'error'; message: string }
  /** You have a seat. Keep the token: it's how you get the seat back if the connection drops. */
  | { t: 'joined'; playerId: number; code: string; token: string }
  /** The seat is gone (the room closed, the match ended or you were away too long). */
  | { t: 'resumeFailed'; message: string }
  | { t: 'left' }
  | { t: 'roomState'; code: string; phase: RoomPhase; players: LobbyPlayer[] }
  | { t: 'matchStart'; settings: MapSettings; mapHash: number; players: MatchPlayer[]; resume?: MatchResume }
  /** Sent as a binary websocket message (see codec.ts), not JSON. */
  | {
      t: 'snapshot';
      tick: number;
      /** Units that appeared or changed since the last snapshot you got. */
      units: UnitSnapshot[];
      /** Units you can no longer see (out of sight, or gone). */
      removed: number[];
      /** New paths for your own units. */
      paths: PathSnapshot[];
      /** Buildings that appeared or changed. Enemy buildings you saw stay on your map until you see they're gone. */
      buildings: BuildingSnapshot[];
      removedBuildings: number[];
      /** Resource nodes you can see whose amount changed: [node id, amount left] (0 = used up). */
      nodes: Array<[number, number]>;
      /** Your resources and population, when they change. */
      me?: PlayerStats;
      /** Projectiles thrown this tick that you can see. */
      shots: ShotSnapshot[];
      /** Units you could see that were killed this tick (also listed in removed). */
      deaths: number[];
      /** Lightning, war cries, heals and era celebrations you can see. */
      effects: EffectSnapshot[];
    }
  /** A player finished research (everyone is told, as in EE: upgrades show on their units). Tech indexes into TECHS. */
  | { t: 'research'; playerId: number; techs: number[] }
  /** Wonder victory timers changed: [player id, tick they win at] for everyone holding a wonder. */
  | { t: 'wonders'; timers: Array<[number, number]> }
  /** A player reached a new era (everyone is told). */
  | { t: 'era'; playerId: number; era: number }
  /** A player is out of the match (defeated or resigned). */
  | { t: 'defeated'; playerId: number }
  /** Someone's connection dropped (online false) or came back. */
  | { t: 'playerOnline'; playerId: number; online: boolean }
  /** The server is about to restart (an update). Every game on it ends. */
  | { t: 'shutdown' }
  /** The match is decided. The simulation stops. */
  | { t: 'matchOver'; winners: number[]; stats: MatchStats }
  /** Stats so far, for a player who is out while the match goes on. */
  | { t: 'stats'; stats: MatchStats }
  /** A chat message (from: player id). */
  | { t: 'chat'; from: number; text: string }
  | { t: 'pong'; id: number };
