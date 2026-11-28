// Main menu (name, create game, join by code) and the lobby screen.

import { AI_DIFFICULTIES, GAME_NAME, MAX_PLAYERS, PLAYER_NAME_MAX_LENGTH, PROTOCOL_VERSION, ROOM_CODE_LENGTH } from '@ember/shared';
import type { AiDifficulty, LobbyPlayer } from '@ember/shared';
import type { ServerConnection } from '../net/server-connection';
import { cssColor, el, loadSetting, saveSetting } from './dom';

const NAME_KEY = 'ember.playerName';
const AI_KEY = 'ember.aiDifficulty';

const DIFFICULTY_NAMES: Record<AiDifficulty, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };

function difficultySelect(value: AiDifficulty): HTMLSelectElement {
  const select = el('select', { class: 'difficulty' });
  for (const difficulty of AI_DIFFICULTIES) {
    const option = el('option', { value: difficulty }, DIFFICULTY_NAMES[difficulty]);
    if (difficulty === value) option.selected = true;
    select.append(option);
  }
  return select;
}

export class Menu {
  private readonly root: HTMLDivElement;
  private errorLine: HTMLDivElement | null = null;
  private busy = false;

  constructor(
    private readonly container: HTMLElement,
    private readonly net: ServerConnection,
  ) {
    this.root = el('div', { class: 'menu' });
  }

  showMain(error = ''): void {
    this.busy = false;
    const nameInput = el('input', {
      maxlength: PLAYER_NAME_MAX_LENGTH,
      placeholder: 'Your name',
      value: loadSetting(NAME_KEY) ?? '',
    });
    const codeInput = el('input', {
      class: 'code-input',
      maxlength: ROOM_CODE_LENGTH,
      placeholder: 'CODE',
    });
    const createButton = el('button', { class: 'wide' }, 'Create game');
    const joinButton = el('button', {}, 'Join');
    this.errorLine = el('div', { class: 'error' }, error);

    const readName = (): string | null => {
      const name = nameInput.value.trim();
      if (!name) {
        this.showError('Enter your name first.');
        nameInput.focus();
        return null;
      }
      saveSetting(NAME_KEY, name);
      return name;
    };

    createButton.onclick = () => {
      const name = readName();
      if (name) void this.sendWhenConnected({ t: 'createRoom', version: PROTOCOL_VERSION, name });
    };
    const join = () => {
      const name = readName();
      const code = codeInput.value.trim().toUpperCase();
      if (!name) return;
      if (code.length !== ROOM_CODE_LENGTH) {
        this.showError(`Game codes are ${ROOM_CODE_LENGTH} letters.`);
        codeInput.focus();
        return;
      }
      void this.sendWhenConnected({ t: 'joinRoom', version: PROTOCOL_VERSION, name, code });
    };
    joinButton.onclick = join;
    codeInput.onkeydown = (event) => {
      if (event.key === 'Enter') join();
    };

    this.render(
      el('h1', { class: 'menu-title' }, GAME_NAME.toUpperCase()),
      el('p', { class: 'menu-subtitle' }, 'From the first fire to the stars'),
      el('label', {}, 'Name'),
      nameInput,
      createButton,
      el('div', { class: 'divider' }, 'or join a game'),
      el('div', { class: 'row' }, codeInput, joinButton),
      this.errorLine,
    );
    if (!nameInput.value) nameInput.focus();
  }

  showLobby(code: string, players: LobbyPlayer[], myId: number): void {
    this.busy = false;
    const isHost = players.find((p) => p.id === myId)?.isHost ?? false;

    const list = el('ul', { class: 'player-list' });
    for (const player of players) {
      const swatch = el('span', { class: 'swatch' });
      swatch.style.background = cssColor(player.color);
      const ai = player.ai;
      if (ai) {
        // Computer player: the host can change how hard it is or remove it.
        const tag = el('span', { class: 'ai-tag' }, 'AI');
        let right: HTMLElement;
        if (isHost) {
          const select = difficultySelect(ai);
          select.onchange = () => this.net.send({ t: 'setAi', playerId: player.id, difficulty: select.value as AiDifficulty });
          const remove = el('button', { class: 'remove secondary', title: 'Remove this computer player' }, '×');
          remove.onclick = () => this.net.send({ t: 'removeAi', playerId: player.id });
          right = el('span', { class: 'ai-controls' }, select, remove);
        } else {
          right = el('span', { class: 'host-tag' }, DIFFICULTY_NAMES[ai]);
        }
        list.append(el('li', {}, swatch, player.name, tag, right));
        continue;
      }
      const name = player.id === myId ? `${player.name} (you)` : player.name;
      list.append(
        el(
          'li',
          {},
          swatch,
          name,
          player.offline ? el('span', { class: 'offline-tag' }, 'reconnecting') : '',
          player.isHost ? el('span', { class: 'host-tag' }, 'host') : '',
        ),
      );
    }

    // Host: add computer players.
    let addAi: HTMLElement | string = '';
    if (isHost && players.length < MAX_PLAYERS) {
      const saved = loadSetting(AI_KEY);
      const select = difficultySelect((AI_DIFFICULTIES as readonly string[]).includes(saved ?? '') ? (saved as AiDifficulty) : 'normal');
      const button = el('button', { class: 'secondary' }, 'Add computer player');
      button.onclick = () => {
        saveSetting(AI_KEY, select.value);
        this.net.send({ t: 'addAi', difficulty: select.value as AiDifficulty });
      };
      addAi = el('div', { class: 'row add-ai' }, button, select);
    }

    const startButton = el('button', { class: 'wide' }, 'Start game');
    startButton.onclick = () => {
      startButton.disabled = true;
      this.net.send({ t: 'startMatch' });
    };
    const leaveButton = el('button', { class: 'wide secondary' }, 'Leave');
    leaveButton.onclick = () => this.net.send({ t: 'leaveRoom' });
    this.errorLine = el('div', { class: 'error' });

    this.render(
      el('div', { class: 'menu-subtitle' }, 'Game code'),
      el('div', { class: 'room-code' }, code),
      el('div', { class: 'hint' }, 'Share this code with the other players.'),
      list,
      addAi,
      isHost ? startButton : el('div', { class: 'hint' }, 'Waiting for the host to start...'),
      leaveButton,
      this.errorLine,
    );
  }

  showError(message: string): void {
    if (this.errorLine) this.errorLine.textContent = message;
  }

  hide(): void {
    this.root.remove();
  }

  private render(...children: Array<Node | string>): void {
    this.root.replaceChildren(el('div', { class: 'menu-panel' }, ...children));
    if (!this.root.isConnected) this.container.append(this.root);
  }

  private async sendWhenConnected(message: Parameters<ServerConnection['send']>[0]): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.showError('');
    try {
      await this.net.connect();
      this.net.send(message);
    } catch (error) {
      this.showError(error instanceof Error ? error.message : 'Could not connect.');
    } finally {
      this.busy = false;
    }
  }
}
