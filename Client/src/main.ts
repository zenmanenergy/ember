// Client entry point: menu and lobby until a match starts, then the game.
//
// Reconnects: the seat token from 'joined' is kept for this tab (session.ts).
// If the connection drops, the game stays on screen behind a "Reconnecting"
// panel while this keeps trying; once back, the server sends the match again
// (matchStart with resume info) and the game is rebuilt from a full snapshot.
// A page reload in the middle of a game takes the seat back the same way.

import './styles.css';
import { MATCH_SEAT_HOLD_MS, PROTOCOL_VERSION } from '@ember/shared';
import type { ServerMessage } from '@ember/shared';
import { ServerConnection } from './net/server-connection';
import { clearSession, loadSession, saveSession } from './net/session';
import { Menu } from './hud/menu';
import { ReconnectPanel } from './hud/reconnect-panel';
import { Game } from './game';
import type { CameraView } from './game';
import { Art } from './assets/art';

/** Waits between reconnect attempts; the last one repeats. */
const RETRY_DELAYS_MS = [300, 1000, 2000, 3000, 5000];
/** In a match the server sends 20 snapshots a second, so this long without a message means the connection is dead. */
const SILENCE_LIMIT_MS = 6000;

const gameRoot = document.getElementById('game') as HTMLDivElement;
const uiRoot = document.getElementById('ui') as HTMLDivElement;

// Sprite art loads while the menu is up (no art yet just means placeholder shapes).
const artReady = Art.load();

const net = new ServerConnection();
const menu = new Menu(uiRoot, net);
const reconnectPanel = new ReconnectPanel(uiRoot, () => giveUp('You left the game.'));

let myId = 0;
let roomCode = '';
let game: Game | null = null;
let startingGame = false;
/** Messages that arrive while the game is still loading; replayed once it is ready. */
let pending: ServerMessage[] = [];
/** Set while trying to get back into a game after the connection dropped. */
let reconnecting: { since: number; attempt: number; timer: number } | null = null;

function endGame(): void {
  game?.destroy();
  game = null;
}

/** Back to the main menu, with the seat given up. */
function giveUp(message?: string): void {
  stopReconnecting();
  if (net.isOpen) net.send({ t: 'leaveRoom' });
  clearSession();
  endGame();
  menu.showMain(message);
}

function stopReconnecting(): void {
  if (reconnecting) window.clearTimeout(reconnecting.timer);
  reconnecting = null;
  reconnectPanel.hide();
}

/** Starts (or continues) trying to get the seat back. */
function startReconnecting(): void {
  const session = loadSession();
  if (!session) {
    endGame();
    menu.showMain('Disconnected from the server.');
    return;
  }
  if (!reconnecting) reconnecting = { since: performance.now(), attempt: 0, timer: 0 };
  const state = reconnecting;
  reconnectPanel.show(game !== null, state.attempt);
  if (performance.now() - state.since > MATCH_SEAT_HOLD_MS) {
    giveUp('Could not reconnect to the game server.');
    return;
  }
  const delay = RETRY_DELAYS_MS[Math.min(state.attempt, RETRY_DELAYS_MS.length - 1)] ?? 5000;
  state.timer = window.setTimeout(async () => {
    if (reconnecting !== state) return;
    state.attempt++;
    try {
      await net.connect();
      // Left the game while this attempt was connecting.
      if (reconnecting !== state) return;
      net.send({ t: 'resume', version: PROTOCOL_VERSION, code: session.code, token: session.token });
    } catch {
      if (reconnecting === state) startReconnecting();
    }
  }, delay);
}

net.onMessage(async (message: ServerMessage) => {
  switch (message.t) {
    case 'joined':
      myId = message.playerId;
      roomCode = message.code;
      saveSession({ code: message.code, token: message.token });
      break;

    case 'resumeFailed':
      stopReconnecting();
      clearSession();
      endGame();
      menu.showMain(message.message);
      break;

    case 'roomState':
      if (message.phase === 'lobby') {
        stopReconnecting();
        if (!game && !startingGame) menu.showLobby(message.code, message.players, myId);
      }
      break;

    case 'matchStart': {
      if (startingGame) return;
      stopReconnecting();
      // Coming back to a match already on screen: rebuild it, looking at the same spot.
      let view: CameraView | undefined;
      if (game && message.resume) view = game.cameraView();
      endGame();
      startingGame = true;
      pending = [];
      menu.hide();
      try {
        game = await Game.create(
          gameRoot,
          uiRoot,
          net,
          {
            roomCode,
            myId,
            settings: message.settings,
            mapHash: message.mapHash,
            players: message.players,
            resume: message.resume,
            view,
          },
          () => giveUp(),
          await artReady,
        );
      } catch (error) {
        console.error(error);
        menu.showMain('The game failed to start. Check that your browser supports WebGL.');
      } finally {
        startingGame = false;
      }
      for (const queued of pending) game?.handleMessage(queued);
      pending = [];
      break;
    }

    case 'shutdown':
      // The connection closes right after this; don't try to come back.
      clearSession();
      stopReconnecting();
      endGame();
      menu.showMain('The server is restarting for an update, so this game has ended. Sorry about that.');
      break;

    case 'left':
      clearSession();
      endGame();
      menu.showMain();
      break;

    case 'error':
      if (game) console.warn(message.message);
      else menu.showError(message.message);
      break;

    default:
      // Snapshots are deltas, so none can be dropped while the game loads.
      if (startingGame) pending.push(message);
      else game?.handleMessage(message);
  }
});

net.onClose(() => {
  if (startingGame) pending = [];
  startReconnecting();
});

// A connection can die without closing (Wi-Fi dropped, laptop asleep). In a
// match messages arrive constantly, so silence means it's gone.
window.setInterval(() => {
  if (game && net.isOpen && !reconnecting && performance.now() - net.lastMessageAt > SILENCE_LIMIT_MS) net.drop();
}, 1000);

// The network came back: try now instead of waiting for the next attempt.
window.addEventListener('online', () => {
  if (!reconnecting) return;
  window.clearTimeout(reconnecting.timer);
  reconnecting.attempt = 0;
  startReconnecting();
});

// A reload in the middle of a game: take the seat back.
if (loadSession()) startReconnecting();
else menu.showMain();
