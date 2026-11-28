// Global game constants. Anything that affects gameplay or networking and
// isn't specific to one unit or building lives here.

export const GAME_NAME = 'Ember';

/** URL path the game is served under (games.socrates.guru/ember/). */
export const BASE_PATH = '/ember';
/** Websocket endpoint path. */
export const WS_PATH = `${BASE_PATH}/ws`;
/** Default port for the game server. */
export const DEFAULT_PORT = 3101;

/** Server simulation ticks per second. */
export const TICK_RATE = 20;
/** Milliseconds per simulation tick. */
export const TICK_MS = 1000 / TICK_RATE;

export const MAX_PLAYERS = 8;
export const POPULATION_CAP = 150;

/** How long a dropped player's seat is kept for them to reconnect, in a lobby and in a match (ms). */
export const LOBBY_SEAT_HOLD_MS = 30_000;
export const MATCH_SEAT_HOLD_MS = 120_000;
/** Length of the secret token that lets a player reclaim their seat. */
export const SEAT_TOKEN_LENGTH = 24;

export const PLAYER_NAME_MAX_LENGTH = 16;
export const ROOM_CODE_LENGTH = 4;
/** Room code letters. Leaves out I and O so codes can't be misread as 1 and 0. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Team colors, in join order. Never use magenta: it's reserved for team-color swapping in sprites. */
export const TEAM_COLORS: readonly number[] = [
  0x3a7bd5, // blue
  0xd64545, // red
  0x3fae4a, // green
  0xe3c13b, // yellow
  0x8e5bd6, // purple
  0xe5832f, // orange
  0x2fb5b0, // teal
  0xd0d0d0, // light grey
];
