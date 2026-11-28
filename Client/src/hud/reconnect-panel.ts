// "Connection lost - reconnecting" panel, shown over the frozen game (or on
// its own after a page reload) while the client tries to get its seat back.

import { el } from './dom';

export class ReconnectPanel {
  private readonly root: HTMLDivElement;
  private readonly title: HTMLDivElement;
  private readonly detail: HTMLDivElement;

  constructor(
    private readonly container: HTMLElement,
    onLeave: () => void,
  ) {
    this.title = el('div', { class: 'reconnect-title' });
    this.detail = el('div', { class: 'hint' });
    const leave = el('button', { class: 'secondary' }, 'Leave game');
    leave.onclick = onLeave;
    this.root = el(
      'div',
      { class: 'reconnect' },
      el('div', { class: 'reconnect-panel' }, el('div', { class: 'spinner' }), this.title, this.detail, leave),
    );
  }

  /** inGame: the connection dropped during a game (rather than rejoining after a reload). */
  show(inGame: boolean, attempt: number): void {
    this.title.textContent = inGame ? 'Connection lost - reconnecting...' : 'Rejoining your game...';
    this.detail.textContent =
      attempt === 0
        ? 'Your units keep following their last orders meanwhile.'
        : `Attempt ${attempt + 1}. Your seat is held for 2 minutes.`;
    if (!this.root.isConnected) this.container.append(this.root);
  }

  hide(): void {
    this.root.remove();
  }
}
