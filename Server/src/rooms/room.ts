// A room: a lobby of players that becomes a match when the host starts it.
// Seats are people and computer players the host added.
//
// A person's seat belongs to the player, not to their connection. When the
// connection drops, the seat is held (LOBBY_SEAT_HOLD_MS, MATCH_SEAT_HOLD_MS)
// and the player can take it back with their seat token, even after a page
// reload. In a match their units carry on with their last orders meanwhile.
// Only leaving on purpose, or not coming back in time, gives the seat up
// (which in a match counts as resigning).

import { randomBytes } from 'node:crypto';
import {
  LOBBY_SEAT_HOLD_MS,
  MATCH_SEAT_HOLD_MS,
  MAX_PLAYERS,
  SEAT_TOKEN_LENGTH,
  TEAM_COLORS,
  createMapSettings,
  generateMap,
  hashMap,
  randomSeed,
  slotsForPlayers,
} from '@ember/shared';
import type {
  AiDifficulty,
  LobbyPlayer,
  MapSettings,
  MatchPlayer,
  PlayerCommand,
  RoomPhase,
  ServerMessage,
} from '@ember/shared';
import type { Connection } from '../net/connection';
import { Match } from '../match';
import { AI_NAMES } from '../ai/settings';
import { nextPlayerId } from '../player-ids';
import { log } from '../log';

interface HumanSeat {
  kind: 'human';
  id: number;
  name: string;
  token: string;
  /** Null while the player is disconnected. */
  connection: Connection | null;
  /** Gives the seat up if the player doesn't come back in time. */
  holdTimer: NodeJS.Timeout | null;
}

interface AiSeat {
  kind: 'ai';
  id: number;
  name: string;
  difficulty: AiDifficulty;
}

type Seat = HumanSeat | AiSeat;

/** Chat flood guard: at most this many messages per player in CHAT_WINDOW_MS. */
const CHAT_PER_WINDOW = 5;
const CHAT_WINDOW_MS = 5000;

function newToken(): string {
  return randomBytes(SEAT_TOKEN_LENGTH).toString('base64url').slice(0, SEAT_TOKEN_LENGTH);
}

export class Room {
  phase: RoomPhase = 'lobby';
  /** In join order. The first person still here is the host. */
  private readonly seats: Seat[] = [];
  private match: Match | null = null;
  /** When each player last sent chat messages (flood guard). */
  private readonly chatTimes = new Map<number, number[]>();
  private matchStart: { settings: MapSettings; mapHash: number; players: MatchPlayer[] } | null = null;

  /** Called when the last person's seat is given up, so the manager can close the room. */
  onEmpty: () => void = () => {};

  constructor(
    readonly code: string,
    /** How long dropped seats are held (tests use short ones). */
    private readonly hold = { lobby: LOBBY_SEAT_HOLD_MS, match: MATCH_SEAT_HOLD_MS },
  ) {}

  /** Everyone seated, people and computer players. */
  get playerCount(): number {
    return this.seats.length;
  }

  /** People with a seat, connected or not. The room closes when there are none. */
  get humanCount(): number {
    return this.seats.filter((seat) => seat.kind === 'human').length;
  }

  /** People connected right now. */
  get onlineCount(): number {
    return this.seats.filter((seat) => seat.kind === 'human' && seat.connection).length;
  }

  get matchRunning(): boolean {
    return this.match !== null && !this.match.over;
  }

  get tickStats(): { p99: number; units: number } | null {
    return this.match ? this.match.stats() : null;
  }

  /** The first connected person, or the first person if nobody is connected. */
  private get hostSeat(): HumanSeat | null {
    const humans = this.seats.filter((s): s is HumanSeat => s.kind === 'human');
    return humans.find((s) => s.connection) ?? humans[0] ?? null;
  }

  private seatOf(connection: Connection): HumanSeat | null {
    const seat = this.seats.find((s) => s.kind === 'human' && s.connection === connection);
    return seat?.kind === 'human' ? seat : null;
  }

  add(connection: Connection): void {
    const seat: HumanSeat = {
      kind: 'human',
      id: nextPlayerId(),
      name: connection.name,
      token: newToken(),
      connection,
      holdTimer: null,
    };
    this.seats.push(seat);
    this.attach(seat, connection);
    log(`player ${seat.id} (${seat.name}) joined room ${this.code}`);
    this.broadcastState();
  }

  /** A returning player takes their seat back. False if there's no seat for the token. */
  resume(connection: Connection, token: string): boolean {
    const seat = this.seats.find((s): s is HumanSeat => s.kind === 'human' && s.token === token);
    if (!seat) return false;
    if (this.match?.over) {
      // Nothing to come back to: the match was decided while they were away.
      this.giveUp(seat, 'came back after the match ended');
      return false;
    }
    if (seat.holdTimer) clearTimeout(seat.holdTimer);
    seat.holdTimer = null;
    // The same player on a newer connection (a second tab, or the old socket isn't closed yet).
    const old = seat.connection;
    if (old && old !== connection) {
      old.room = null;
      old.playerId = 0;
      old.close();
    }
    this.attach(seat, connection);
    log(`player ${seat.id} (${seat.name}) reconnected to room ${this.code}`);

    if (this.phase === 'playing' && this.match && this.matchStart) {
      connection.send({ t: 'matchStart', ...this.matchStart, resume: this.match.resumeInfo(seat.id, this.offlineIds()) });
      this.match.rejoin(seat.id);
      this.broadcast({ t: 'playerOnline', playerId: seat.id, online: true });
    }
    this.broadcastState();
    return true;
  }

  /** The player left on purpose: the seat is given up now. */
  leave(connection: Connection): void {
    const seat = this.seatOf(connection);
    if (!seat) return;
    connection.room = null;
    connection.playerId = 0;
    seat.connection = null;
    this.giveUp(seat, 'left');
  }

  /** The connection dropped: hold the seat for a while. */
  drop(connection: Connection): void {
    const seat = this.seatOf(connection);
    if (!seat) return;
    connection.room = null;
    seat.connection = null;
    const hold = this.phase === 'playing' ? this.hold.match : this.hold.lobby;
    log(`player ${seat.id} dropped from room ${this.code}, holding the seat for ${hold / 1000} s`);
    seat.holdTimer = setTimeout(() => {
      seat.holdTimer = null;
      if (!seat.connection) this.giveUp(seat, 'did not reconnect');
    }, hold);
    seat.holdTimer.unref();
    if (this.phase === 'playing') this.broadcast({ t: 'playerOnline', playerId: seat.id, online: false });
    this.broadcastState();
  }

  private giveUp(seat: HumanSeat, reason: string): void {
    if (seat.holdTimer) clearTimeout(seat.holdTimer);
    seat.holdTimer = null;
    const index = this.seats.indexOf(seat);
    if (index === -1) return;
    this.seats.splice(index, 1);
    log(`player ${seat.id} ${reason}: seat in room ${this.code} given up`);
    this.match?.removePlayer(seat.id);
    if (this.humanCount === 0) {
      this.onEmpty();
      return;
    }
    this.broadcastState();
  }

  /** Host only, in the lobby: add a computer player. */
  addAi(requestedBy: Connection, difficulty: AiDifficulty): void {
    if (!this.checkHost(requestedBy)) return;
    if (this.seats.length >= MAX_PLAYERS) {
      requestedBy.send({ t: 'error', message: 'The game is full.' });
      return;
    }
    const used = new Set(this.seats.map((seat) => (seat.kind === 'ai' ? seat.name : '')));
    const name = AI_NAMES.find((n) => !used.has(n)) ?? `AI ${this.seats.length + 1}`;
    const id = nextPlayerId();
    this.seats.push({ kind: 'ai', id, name, difficulty });
    log(`room ${this.code}: added AI ${id} (${name}, ${difficulty})`);
    this.broadcastState();
  }

  setAi(requestedBy: Connection, playerId: number, difficulty: AiDifficulty): void {
    if (!this.checkHost(requestedBy)) return;
    const seat = this.seats.find((s) => s.kind === 'ai' && s.id === playerId);
    if (seat?.kind !== 'ai') return;
    seat.difficulty = difficulty;
    this.broadcastState();
  }

  removeAi(requestedBy: Connection, playerId: number): void {
    if (!this.checkHost(requestedBy)) return;
    const index = this.seats.findIndex((s) => s.kind === 'ai' && s.id === playerId);
    if (index === -1) return;
    this.seats.splice(index, 1);
    this.broadcastState();
  }

  /** Only the host can start, and only from the lobby. */
  start(requestedBy: Connection): void {
    if (!this.checkHost(requestedBy)) return;

    const settings = createMapSettings(randomSeed(), this.seats.length);
    const map = generateMap(settings);
    const slots = slotsForPlayers(this.seats.length, settings.layout);
    const matchPlayers: MatchPlayer[] = this.seats.map((seat, index) => {
      const base = { id: seat.id, name: seat.name, color: TEAM_COLORS[index] ?? 0xffffff, slot: slots[index] ?? index };
      return seat.kind === 'human' ? base : { ...base, ai: seat.difficulty };
    });

    this.phase = 'playing';
    this.matchStart = { settings, mapHash: hashMap(map), players: matchPlayers };
    this.broadcast({ t: 'matchStart', ...this.matchStart });
    this.match = new Match(map, matchPlayers, (playerId, message) => this.sendTo(playerId, message), settings.seed);
    if (process.env.EMBER_STRESS === '1') {
      log(`room ${this.code}: EMBER_STRESS is set, starting every player at full population`);
      this.match.fillForStress();
    }
    // Seats already waiting for a reconnect when the match starts.
    for (const id of this.offlineIds()) this.match.setOnline(id, false);
    this.match.start();
    const ais = matchPlayers.filter((p) => p.ai).map((p) => `${p.id} ${p.ai}`);
    log(
      `room ${this.code} started: ${this.seats.length} players${ais.length ? ` (AI: ${ais.join(', ')})` : ''}, ` +
        `layout ${settings.layout}, seed ${settings.seed}`,
    );
  }

  /** Closing the room: stops the match and every hold timer. */
  stop(): void {
    this.match?.stop();
    this.match = null;
    for (const seat of this.seats) {
      if (seat.kind === 'human' && seat.holdTimer) clearTimeout(seat.holdTimer);
    }
  }

  /** A player's command for the running match (ignored in the lobby). */
  command(from: Connection, command: PlayerCommand): void {
    const seat = this.seatOf(from);
    if (seat) this.match?.queueCommand(seat.id, command);
  }

  /** In-match chat to everyone in the room (players who are out can still talk). */
  chat(from: Connection, text: string): void {
    const seat = this.seatOf(from);
    if (!seat || this.phase !== 'playing') return;
    const now = Date.now();
    const recent = (this.chatTimes.get(seat.id) ?? []).filter((time) => now - time < CHAT_WINDOW_MS);
    if (recent.length >= CHAT_PER_WINDOW) return;
    recent.push(now);
    this.chatTimes.set(seat.id, recent);
    this.broadcast({ t: 'chat', from: seat.id, text });
  }

  broadcast(message: ServerMessage): void {
    for (const seat of this.seats) if (seat.kind === 'human') seat.connection?.send(message);
  }

  private attach(seat: HumanSeat, connection: Connection): void {
    seat.connection = connection;
    connection.room = this;
    connection.playerId = seat.id;
    connection.name = seat.name;
    connection.send({ t: 'joined', playerId: seat.id, code: this.code, token: seat.token });
    this.match?.setOnline(seat.id, true);
  }

  private offlineIds(): number[] {
    return this.seats.filter((s) => s.kind === 'human' && !s.connection).map((s) => s.id);
  }

  /** Host-only lobby actions: tells anyone else why nothing happened. */
  private checkHost(requestedBy: Connection): boolean {
    if (this.phase !== 'lobby') return false;
    if (this.hostSeat?.connection !== requestedBy) {
      requestedBy.send({ t: 'error', message: 'Only the host can do that.' });
      return false;
    }
    return true;
  }

  private sendTo(playerId: number, message: ServerMessage): void {
    for (const seat of this.seats) {
      if (seat.kind === 'human' && seat.id === playerId) seat.connection?.send(message);
    }
  }

  private broadcastState(): void {
    const host = this.hostSeat;
    const players: LobbyPlayer[] = this.seats.map((seat, index) => {
      const color = TEAM_COLORS[index] ?? 0xffffff;
      if (seat.kind === 'ai') return { id: seat.id, name: seat.name, color, isHost: false, ai: seat.difficulty };
      const player: LobbyPlayer = { id: seat.id, name: seat.name, color, isHost: seat === host };
      if (!seat.connection) player.offline = true;
      return player;
    });
    this.broadcast({ t: 'roomState', code: this.code, phase: this.phase, players });
  }
}
