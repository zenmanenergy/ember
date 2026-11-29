// In-game chat, as in Empire Earth: press Enter to type, Enter again to send
// to everyone in the match, Esc to cancel. New messages show for a few
// seconds above the bottom panel and fade; while typing, the recent history
// stays up.
//
// Messages are shown as plain text (textContent), never as HTML. The server
// also cleans them, caps their length and limits how fast anyone can send.

import { CHAT_MAX_LENGTH } from '@ember/shared';
import type { MatchPlayer } from '@ember/shared';
import { cssColor, el } from './dom';

/** How long a new message stays up before fading (ms). */
const SHOW_MS = 10_000;
/** Messages kept for the history. */
const HISTORY = 50;

export class Chat {
  readonly root: HTMLDivElement;
  private readonly log: HTMLDivElement;
  private readonly input: HTMLInputElement;
  private readonly abort = new AbortController();

  constructor(
    private readonly players: MatchPlayer[],
    private readonly myId: number,
    private readonly send: (text: string) => void,
  ) {
    this.log = el('div', { class: 'chat-log' });
    this.input = el('input', { type: 'text', class: 'chat-input', maxlength: CHAT_MAX_LENGTH, placeholder: 'Say something to everyone (Enter to send, Esc to cancel)', autocomplete: 'off', spellcheck: false });
    this.root = el('div', { class: 'chat' }, this.log, this.input);
    this.input.style.display = 'none';

    // Typing must never reach the game's keys (letters build things, Esc clears the selection).
    this.input.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.code === 'Enter' || event.code === 'NumpadEnter') {
        const text = this.input.value.trim();
        if (text) this.send(text);
        this.close();
        event.preventDefault();
      } else if (event.code === 'Escape') {
        this.close();
        event.preventDefault();
      }
    });
    this.input.addEventListener('keyup', (event) => event.stopPropagation());
    this.input.addEventListener('blur', () => this.close());
    this.root.addEventListener('mousedown', (event) => event.stopPropagation());

    window.addEventListener(
      'keydown',
      (event) => {
        if ((event.code === 'Enter' || event.code === 'NumpadEnter') && !event.altKey && !event.ctrlKey && !event.metaKey && !this.isOpen) {
          const target = event.target as HTMLElement | null;
          if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return;
          // A button keeps focus after a click; Enter would press it again instead of opening chat.
          if (target?.tagName === 'BUTTON') target.blur();
          this.open();
          event.preventDefault();
        }
      },
      { signal: this.abort.signal },
    );
  }

  get isOpen(): boolean {
    return this.input.style.display !== 'none';
  }

  open(): void {
    this.input.style.display = '';
    this.root.classList.add('open');
    this.input.value = '';
    this.input.focus();
    this.log.scrollTop = this.log.scrollHeight;
  }

  close(): void {
    if (!this.isOpen) return;
    this.input.style.display = 'none';
    this.root.classList.remove('open');
    this.input.blur();
  }

  /** A message arrived (yours too: the server echoes it back to everyone). */
  add(from: number, text: string): void {
    const player = this.players.find((p) => p.id === from);
    const name = el('span', { class: 'chat-name' }, `${player?.name ?? `Player ${from}`}${from === this.myId ? ' (you)' : ''}: `);
    name.style.color = cssColor(player?.color ?? 0xcccccc);
    const line = el('div', { class: 'chat-line fresh' }, name, el('span', { class: 'chat-text' }, text));
    this.log.append(line);
    while (this.log.childElementCount > HISTORY) this.log.firstElementChild?.remove();
    this.log.scrollTop = this.log.scrollHeight;
    window.setTimeout(() => line.classList.remove('fresh'), SHOW_MS);
  }

  /** A system line (no sender), for example when a player leaves. */
  note(text: string): void {
    const line = el('div', { class: 'chat-line note fresh' }, text);
    this.log.append(line);
    window.setTimeout(() => line.classList.remove('fresh'), SHOW_MS);
  }

  destroy(): void {
    this.abort.abort();
    this.root.remove();
  }
}
