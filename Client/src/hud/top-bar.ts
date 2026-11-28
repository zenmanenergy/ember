// In-game bar across the top: game name, your resources and population,
// room code, players (crossed out when they're out), Resign and Leave.

import { GAME_NAME } from '@ember/shared';
import type { MatchPlayer, PlayerStats } from '@ember/shared';
import { cssColor, el } from './dom';

/** More players than this are shown as color chips only (names on hover), so the bar fits. */
const COMPACT_ABOVE = 4;

/** Resign needs a second click within this time, so it can't happen by accident. */
const CONFIRM_MS = 3000;

export class TopBar {
  readonly root: HTMLDivElement;
  private readonly warning: HTMLSpanElement;
  private readonly values: HTMLSpanElement[];
  private readonly population: HTMLSpanElement;
  private shown = '';
  private readonly playerTags = new Map<number, HTMLSpanElement>();
  private readonly resign: HTMLButtonElement;
  private readonly era: HTMLSpanElement;
  /** Short announcements under the bar (someone reached a new era). */
  readonly notice: HTMLDivElement;
  private noticeTimer = 0;
  private confirmTimer = 0;

  constructor(
    roomCode: string,
    players: MatchPlayer[],
    private readonly myId: number,
    onLeave: () => void,
    onResign: () => void,
    /** UI icon art (food, wood, stone, population), or null to keep the plain color dots. */
    iconUrl: (id: string) => string | null = () => null,
  ) {
    // With more than four players there's no room for names: each player is a
    // color chip, with the name on hover.
    const compact = players.length > COMPACT_ABOVE;
    const playerList = el('div', { class: compact ? 'players compact' : 'players' });
    for (const player of players) {
      const swatch = el('span', { class: 'swatch' });
      swatch.style.background = cssColor(player.color);
      const label = player.id === myId ? `${player.name} (you)` : player.ai ? `${player.name} (AI)` : player.name;
      const tag = el('span', { class: player.id === myId ? 'player me' : 'player', title: label }, swatch, el('span', { class: 'name' }, label));
      this.playerTags.set(player.id, tag);
      playerList.append(tag);
    }

    const leave = el('button', { class: 'secondary' }, 'Leave');
    leave.onclick = onLeave;
    this.resign = el('button', { class: 'secondary resign' }, 'Resign');
    this.resign.onclick = () => {
      if (this.resign.classList.contains('confirm')) {
        window.clearTimeout(this.confirmTimer);
        this.resign.disabled = true;
        onResign();
        return;
      }
      this.resign.classList.add('confirm');
      this.resign.textContent = 'Click again to resign';
      this.confirmTimer = window.setTimeout(() => {
        this.resign.classList.remove('confirm');
        this.resign.textContent = 'Resign';
      }, CONFIRM_MS);
    };
    this.warning = el('span', { class: 'warning' });

    const labels = ['Food', 'Wood', 'Stone'];
    this.values = labels.map(() => el('span', { class: 'value' }, '-'));
    this.population = el('span', { class: 'value' }, '-');
    const resources = el('div', { class: 'resources' });
    const icon = (id: string) => {
      const span = el('span', { class: 'icon' });
      const url = iconUrl(id);
      if (url) {
        span.classList.add('art');
        span.style.backgroundImage = `url("${url}")`;
      }
      return span;
    };
    labels.forEach((label, i) => {
      resources.append(
        el('span', { class: `resource ${label.toLowerCase()}` }, icon(label.toLowerCase()), label, ' ', this.values[i] as HTMLSpanElement),
      );
    });
    resources.append(el('span', { class: 'resource pop' }, icon('population'), 'Pop ', this.population));
    this.era = el('span', { class: 'era' }, 'Prehistoric era');
    resources.append(this.era);
    this.notice = el('div', { class: 'notice' });
    this.notice.style.display = 'none';

    this.root = el(
      'div',
      { class: 'top-bar' },
      el('span', { class: 'game-name' }, GAME_NAME.toUpperCase()),
      resources,
      el('span', { class: 'room' }, `Game ${roomCode}`),
      playerList,
      el('span', { class: 'spacer' }),
      this.warning,
      this.resign,
      leave,
    );
  }

  setStats(stats: PlayerStats | null): void {
    if (!stats) return;
    const key = stats.join(',');
    if (key === this.shown) return;
    this.shown = key;
    for (let i = 0; i < 3; i++) (this.values[i] as HTMLSpanElement).textContent = String(stats[i]);
    this.population.textContent = `${stats[3]}/${stats[4]}`;
    this.population.classList.toggle('full', stats[3] >= stats[4]);
  }

  /** A player is out: their name is crossed out. */
  markDefeated(playerId: number): void {
    this.playerTags.get(playerId)?.classList.add('out');
    if (playerId === this.myId) this.hideResign();
  }

  /** A player's connection dropped (greyed out, marked "reconnecting") or came back. */
  markOffline(playerId: number, offline: boolean): void {
    this.playerTags.get(playerId)?.classList.toggle('offline', offline);
  }

  /** Nothing left to resign from. */
  matchOver(): void {
    this.hideResign();
  }

  private hideResign(): void {
    window.clearTimeout(this.confirmTimer);
    this.resign.style.display = 'none';
  }

  setEra(name: string): void {
    this.era.textContent = `${name} era`;
  }

  /** Shows a message under the bar for a few seconds. */
  announce(text: string): void {
    this.notice.textContent = text;
    this.notice.style.display = '';
    window.clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => (this.notice.style.display = 'none'), 5000);
  }

  setWarning(text: string): void {
    this.warning.textContent = text;
  }
}
