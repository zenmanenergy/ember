// Turns raw websocket text into a typed ClientMessage, or null if it's
// malformed. The server never trusts anything a client sends.

import {
  AI_DIFFICULTIES,
  CHAT_MAX_LENGTH,
  MAX_UNITS_PER_COMMAND,
  PLAYER_NAME_MAX_LENGTH,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  SEAT_TOKEN_LENGTH,
} from '@ember/shared';
import type { AiDifficulty, ClientMessage, PlayerCommand } from '@ember/shared';

type Fields = Record<string, unknown>;

function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

/** Trims, removes control characters and limits length. Returns null if nothing is left. */
export function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, PLAYER_NAME_MAX_LENGTH);
  return cleaned.length > 0 ? cleaned : null;
}

export function cleanRoomCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  if (code.length !== ROOM_CODE_LENGTH) return null;
  for (const letter of code) {
    if (!ROOM_CODE_ALPHABET.includes(letter)) return null;
  }
  return code;
}

function isCoordinate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) < 100_000;
}

function parseUnitIds(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_UNITS_PER_COMMAND) return null;
  if (!value.every((id) => isInteger(id) && id > 0)) return null;
  return value as number[];
}

function isDifficulty(value: unknown): value is AiDifficulty {
  return typeof value === 'string' && (AI_DIFFICULTIES as readonly string[]).includes(value);
}

function isId(value: unknown): value is number {
  return isInteger(value) && value >= 0 && value < 1_000_000_000;
}

/** Checks a command's shape. Ownership, costs and placement rules are checked by the simulation. */
export function parseCommand(value: unknown): PlayerCommand | null {
  if (typeof value !== 'object' || value === null) return null;
  const command = value as Fields;
  const point = isCoordinate(command.x) && isCoordinate(command.y);

  switch (command.type) {
    case 'train':
      if (!isId(command.buildingId) || !isId(command.kind)) return null;
      return { type: 'train', buildingId: command.buildingId, kind: command.kind };
    case 'cancel':
      if (!isId(command.buildingId) || !isInteger(command.index) || command.index < 0 || command.index > 20) return null;
      return { type: 'cancel', buildingId: command.buildingId, index: command.index };
    case 'resign':
      return { type: 'resign' };
    case 'advance':
    case 'cancelAdvance':
      if (!isId(command.buildingId)) return null;
      return { type: command.type, buildingId: command.buildingId };
    case 'rally':
    case 'sortie': {
      const buildingIds = parseUnitIds(command.buildingIds);
      if (!buildingIds || !point || !isId(command.targetId)) return null;
      return { type: command.type, buildingIds, x: command.x as number, y: command.y as number, targetId: command.targetId };
    }
    default:
      break;
  }

  const unitIds = parseUnitIds(command.unitIds);
  if (!unitIds) return null;
  switch (command.type) {
    case 'move':
      if (!point) return null;
      return { type: 'move', unitIds, x: command.x as number, y: command.y as number };
    case 'stop':
      return { type: 'stop', unitIds };
    case 'attack':
      if (!isId(command.targetId)) return null;
      return { type: 'attack', unitIds, targetId: command.targetId };
    case 'ability':
      if (!point) return null;
      return { type: 'ability', unitIds, x: command.x as number, y: command.y as number };
    case 'board':
      if (!isId(command.transportId)) return null;
      return { type: 'board', unitIds, transportId: command.transportId };
    case 'unload':
      if (!point) return null;
      return { type: 'unload', unitIds, x: command.x as number, y: command.y as number };
    case 'wall': {
      const { kind, x1, y1, x2, y2 } = command;
      if (!isId(kind) || !isInteger(x1) || !isInteger(y1) || !isInteger(x2) || !isInteger(y2)) return null;
      if (![x1, y1, x2, y2].every((value) => Math.abs(value as number) < 100_000)) return null;
      return { type: 'wall', unitIds, kind, x1, y1, x2, y2 } as PlayerCommand;
    }
    case 'gather':
      if (!isId(command.targetId)) return null;
      return { type: 'gather', unitIds, targetId: command.targetId };
    case 'build':
      if (!isId(command.buildingId)) return null;
      return { type: 'build', unitIds, buildingId: command.buildingId };
    case 'place':
      if (!isId(command.kind) || !isInteger(command.x) || !isInteger(command.y)) return null;
      return { type: 'place', unitIds, kind: command.kind, x: command.x, y: command.y };
    default:
      return null;
  }
}

export function parseClientMessage(raw: string): ClientMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const message = data as Fields;

  switch (message.t) {
    case 'createRoom': {
      const name = cleanName(message.name);
      if (!isInteger(message.version) || !name) return null;
      return { t: 'createRoom', version: message.version, name };
    }
    case 'joinRoom': {
      const name = cleanName(message.name);
      const code = cleanRoomCode(message.code);
      if (!isInteger(message.version) || !name || !code) return null;
      return { t: 'joinRoom', version: message.version, name, code };
    }
    case 'resume': {
      const code = cleanRoomCode(message.code);
      const token = message.token;
      if (!isInteger(message.version) || !code) return null;
      if (typeof token !== 'string' || token.length !== SEAT_TOKEN_LENGTH || !/^[A-Za-z0-9_-]+$/.test(token)) return null;
      return { t: 'resume', version: message.version, code, token };
    }
    case 'leaveRoom':
      return { t: 'leaveRoom' };
    case 'startMatch':
      return { t: 'startMatch' };
    case 'addAi':
      return isDifficulty(message.difficulty) ? { t: 'addAi', difficulty: message.difficulty } : null;
    case 'setAi':
      if (!isId(message.playerId) || !isDifficulty(message.difficulty)) return null;
      return { t: 'setAi', playerId: message.playerId, difficulty: message.difficulty };
    case 'removeAi':
      return isId(message.playerId) ? { t: 'removeAi', playerId: message.playerId } : null;
    case 'command': {
      const command = parseCommand(message.command);
      return command ? { t: 'command', command } : null;
    }
    case 'chat': {
      if (typeof message.text !== 'string') return null;
      // Control characters out, spaces squeezed, length capped. The client shows it as plain text.
      const text = message.text
        .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, CHAT_MAX_LENGTH);
      return text ? { t: 'chat', text } : null;
    }
    case 'ping':
      if (!isInteger(message.id)) return null;
      return { t: 'ping', id: message.id };
    default:
      return null;
  }
}
