// The end-of-match screen, laid out like Empire Earth's: Victory or Defeated
// at the top, then tabs of stats for every player:
//   Summary    a score in four parts (Military, Economy, Epoch, Society) and the total
//   Military   kills, losses, units converted, buildings razed and lost, and the soldiers trained
//   Economy    food, wood, stone, gold and iron gathered, villagers trained
//   Society    buildings finished, by kind
//   Epochs     when each player reached each era
//   Timeline   a graph of army, villagers, all units or resources over the match
// The best value in each column is highlighted.
//
// A player who is out sees the stats so far (the server sends them right
// away), and the final stats replace them when the match ends.

import { BUILDING_TYPES, ERAS, TICK_RATE, UNIT_TYPES, costTotal } from '@ember/shared';
import type { MatchPlayer, MatchStats, PlayerMatchStats } from '@ember/shared';
import { cssColor, el } from './dom';

/**
 * Score parts. Like Empire Earth's summary these are made-up weightings:
 * they only rank players against each other.
 */
const SCORE = {
  kill: 10,
  raze: 25,
  hunt: 2,
  /** Per resource gathered. */
  gathered: 0.1,
  /** Per era reached after the first. */
  era: 300,
  building: 20,
  trained: 5,
};

type Tab = 'summary' | 'military' | 'economy' | 'society' | 'epochs' | 'timeline';
const TABS: Array<[Tab, string]> = [
  ['summary', 'Summary'],
  ['military', 'Military'],
  ['economy', 'Economy'],
  ['society', 'Society'],
  ['epochs', 'Epochs'],
  ['timeline', 'Timeline'],
];

type Line = 'army' | 'villagers' | 'units' | 'gathered';
const LINES: Array<[Line, string]> = [
  ['army', 'Army'],
  ['villagers', 'Villagers'],
  ['units', 'All units'],
  ['gathered', 'Resources gathered'],
];

const VILLAGER = UNIT_TYPES.findIndex((type) => type.id === 'villager');

/** m:ss (or h:mm:ss) from ticks. */
export function clock(ticks: number): string {
  const total = Math.floor(ticks / TICK_RATE);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export function scoreOf(p: PlayerMatchStats): { military: number; economy: number; epoch: number; society: number; total: number } {
  const military = p.kills * SCORE.kill + p.razed * SCORE.raze + p.hunted * SCORE.hunt;
  const economy = Math.round(costTotal(p.gathered) * SCORE.gathered);
  const eras = p.eraTicks.filter((tick, era) => era >= 2 && tick > 0).length;
  const epoch = eras * SCORE.era;
  const society = sum(p.built) * SCORE.building + sum(p.trained) * SCORE.trained;
  return { military, economy, epoch, society, total: military + economy + epoch + society };
}

export class MatchResult {
  readonly root: HTMLDivElement;
  private readonly body: HTMLDivElement;
  private readonly tabBar: HTMLDivElement;
  private readonly length: HTMLDivElement;
  private stats: MatchStats | null = null;
  private winners: number[] = [];
  private tab: Tab = 'summary';
  private line: Line = 'army';

  constructor(
    readonly won: boolean,
    private readonly players: MatchPlayer[],
    private readonly myId: number,
    onLeave: () => void,
  ) {
    const leave = el('button', { type: 'button' }, 'Leave');
    leave.addEventListener('click', onLeave);
    const watch = el('button', { type: 'button', class: 'secondary' }, 'Keep watching');
    watch.addEventListener('click', () => this.root.remove());
    this.length = el('div', { class: 'detail' }, won ? 'Every other tribe has fallen.' : 'Your tribe is gone.');
    this.tabBar = el('div', { class: 'tabs' });
    for (const [id, label] of TABS) {
      const button = el('button', { type: 'button', class: 'tab', 'data-tab': id }, label);
      button.addEventListener('click', () => {
        this.tab = id;
        this.render();
      });
      this.tabBar.append(button);
    }
    this.body = el('div', { class: 'stats-body' }, el('div', { class: 'waiting' }, 'Stats are on their way...'));
    this.root = el(
      'div',
      { class: `match-result ${won ? 'won' : 'lost'}` },
      el(
        'div',
        { class: 'card' },
        el('div', { class: 'title' }, won ? 'Victory' : 'Defeated'),
        this.length,
        this.tabBar,
        this.body,
        el('div', { class: 'actions' }, watch, leave),
      ),
    );
    // Clicks and keys on the screen don't reach the game underneath.
    this.root.addEventListener('mousedown', (event) => event.stopPropagation());
    this.render();
  }

  /** New stats: the final ones (winners known) or the ones so far. */
  setStats(stats: MatchStats, winners: number[] | null): void {
    this.stats = stats;
    if (winners) this.winners = winners;
    const outcome = winners ? (this.won ? 'Every other tribe has fallen.' : 'Your tribe is gone.') : 'Your tribe is gone. The others play on: these are the stats so far.';
    this.length.textContent = `${outcome}  Match length ${clock(stats.ticks)}.`;
    this.render();
  }

  private render(): void {
    for (const button of this.tabBar.querySelectorAll<HTMLButtonElement>('.tab')) {
      button.classList.toggle('active', button.dataset.tab === this.tab);
    }
    this.tabBar.style.display = this.stats ? '' : 'none';
    if (!this.stats) return;
    this.body.replaceChildren(this.tab === 'timeline' ? this.timeline(this.stats) : this.table(this.stats));
  }

  private name(id: number): HTMLElement {
    const player = this.players.find((p) => p.id === id);
    const swatch = el('span', { class: 'swatch' });
    swatch.style.background = cssColor(player?.color ?? 0x888888);
    const label = `${player?.name ?? `Player ${id}`}${id === this.myId ? ' (you)' : player?.ai ? ' (AI)' : ''}`;
    return el('span', { class: 'who' }, swatch, label);
  }

  private result(p: PlayerMatchStats): string {
    if (this.winners.includes(p.id)) return 'Winner';
    if (p.outTick >= 0) return `Out at ${clock(p.outTick)}`;
    return this.winners.length > 0 ? 'Lost' : 'Playing';
  }

  /** One row per player, one column per stat; the best value in each column is highlighted. */
  private table(stats: MatchStats): HTMLElement {
    const columns = this.columns(stats);
    const head = el('tr', {}, el('th', {}, 'Player'), ...columns.map((c) => el('th', { title: c.title ?? c.label }, c.label)));
    const rows = stats.players.map((p) => {
      const cells = columns.map((c) => {
        const value = c.value(p);
        const values = stats.players.map((q) => c.value(q)).filter((v): v is number => typeof v === 'number');
        const numeric = typeof value === 'number';
        const top = c.best === 'low' ? Math.min(...values) : Math.max(...values);
        // Highlight the leader, unless everyone ties (or the leader has nothing).
        const best = numeric && c.best !== 'none' && values.length > 1 && value === top && values.some((v) => v !== top) && (c.best === 'low' || top !== 0);
        const text = c.format ? c.format(value) : String(value);
        return el('td', { class: `${numeric ? 'num' : ''}${best ? ' best' : ''}` }, text);
      });
      return el('tr', { class: p.id === this.myId ? 'me' : '' }, el('td', {}, this.name(p.id)), ...cells);
    });
    return el('table', { class: 'stats-table' }, el('thead', {}, head), el('tbody', {}, ...rows));
  }

  private columns(stats: MatchStats): Column[] {
    const used = (counts: (p: PlayerMatchStats) => number[], index: number) => stats.players.some((p) => (counts(p)[index] ?? 0) > 0);
    switch (this.tab) {
      case 'summary':
        return [
          { label: 'Result', value: (p) => this.result(p), best: 'none' },
          { label: 'Military', value: (p) => scoreOf(p).military, title: `${SCORE.kill} per kill, ${SCORE.raze} per building razed, ${SCORE.hunt} per animal hunted` },
          { label: 'Economy', value: (p) => scoreOf(p).economy, title: `1 per ${1 / SCORE.gathered} resources gathered` },
          { label: 'Epoch', value: (p) => scoreOf(p).epoch, title: `${SCORE.era} per era reached` },
          { label: 'Society', value: (p) => scoreOf(p).society, title: `${SCORE.building} per building, ${SCORE.trained} per unit trained` },
          { label: 'Score', value: (p) => scoreOf(p).total },
        ];
      case 'military': {
        const soldiers = UNIT_TYPES.map((type, kind) => ({ type, kind })).filter(({ kind }) => kind !== VILLAGER && used((p) => p.trained, kind));
        return [
          { label: 'Kills', value: (p) => p.kills },
          { label: 'Lost', value: (p) => p.lost, best: 'low' },
          { label: 'Kills per loss', value: (p) => (p.lost > 0 ? Math.round((p.kills / p.lost) * 100) / 100 : p.kills), format: (v) => (typeof v === 'number' ? v.toFixed(2) : v) },
          { label: 'Converted', value: (p) => p.converted, title: 'Enemy units won over by priests' },
          { label: 'Razed', value: (p) => p.razed, title: 'Enemy buildings destroyed' },
          { label: 'Buildings lost', value: (p) => p.buildingsLost, best: 'low' },
          { label: 'Peak army', value: (p) => Math.max(0, ...p.army) },
          ...soldiers.map(({ type, kind }): Column => ({ label: type.name, value: (p) => p.trained[kind] ?? 0, title: `${type.name}s trained` })),
        ];
      }
      case 'economy':
        return [
          { label: 'Food', value: (p) => p.gathered.food },
          { label: 'Wood', value: (p) => p.gathered.wood },
          { label: 'Stone', value: (p) => p.gathered.stone },
          { label: 'Gold', value: (p) => p.gathered.gold },
          { label: 'Iron', value: (p) => p.gathered.iron },
          { label: 'Total', value: (p) => costTotal(p.gathered) },
          { label: 'Animals hunted', value: (p) => p.hunted },
          { label: 'Villagers trained', value: (p) => p.trained[VILLAGER] ?? 0 },
          { label: 'Peak villagers', value: (p) => Math.max(0, ...p.villagers) },
        ];
      case 'society': {
        const kinds = BUILDING_TYPES.map((type, kind) => ({ type, kind })).filter(({ kind }) => used((p) => p.built, kind));
        return [
          { label: 'Buildings', value: (p) => sum(p.built), title: 'Buildings finished' },
          ...kinds.map(({ type, kind }): Column => ({ label: type.name, value: (p) => p.built[kind] ?? 0 })),
          { label: 'Units trained', value: (p) => sum(p.trained) },
        ];
      }
      case 'epochs':
        return ERAS.filter((era) => era.number > 1).map(
          (era): Column => ({
            label: `${era.name} era`,
            value: (p) => (p.eraTicks[era.number] ? (p.eraTicks[era.number] as number) : '-'),
            format: (v) => (typeof v === 'number' ? clock(v) : v),
            best: 'low',
            title: `When each player reached the ${era.name} era`,
          }),
        );
      default:
        return [];
    }
  }

  /** Line graph over the match, one line per player in their color. */
  private timeline(stats: MatchStats): HTMLElement {
    const picker = el('div', { class: 'lines' });
    for (const [id, label] of LINES) {
      const button = el('button', { type: 'button', class: `tab${id === this.line ? ' active' : ''}` }, label);
      button.addEventListener('click', () => {
        this.line = id;
        this.render();
      });
      picker.append(button);
    }

    const series = stats.players.map((p) => ({
      id: p.id,
      values:
        this.line === 'army' ? p.army : this.line === 'villagers' ? p.villagers : this.line === 'units' ? p.army.map((a, i) => a + (p.villagers[i] ?? 0)) : p.gatheredTotal,
    }));
    // Sample i is at tick i × sampleTicks, except the last, which is the end of the match.
    const tickAt = (i: number, count: number) => (i === count - 1 ? stats.ticks : i * stats.sampleTicks);

    const width = 760;
    const height = 300;
    const left = 48;
    const bottom = 26;
    const top = 10;
    const right = 12;
    const maxValue = Math.max(1, ...series.flatMap((s) => s.values));
    const niceMax = niceCeil(maxValue);
    const x = (tick: number) => left + (tick / Math.max(1, stats.ticks)) * (width - left - right);
    const y = (value: number) => top + (1 - value / niceMax) * (height - top - bottom);

    const svg = svgEl('svg', { class: 'timeline', viewBox: `0 0 ${width} ${height}`, role: 'img' });
    // Grid lines and value labels.
    // 4 or 5 steps, so every label is a round number (0, 2, 4... or 0, 5, 10...).
    const steps = String(niceMax).startsWith('2') ? 4 : 5;
    for (let i = 0; i <= steps; i++) {
      const value = (niceMax / steps) * i;
      svg.append(svgEl('line', { x1: left, x2: width - right, y1: y(value), y2: y(value), class: 'grid' }));
      const label = svgEl('text', { x: left - 6, y: y(value) + 4, class: 'axis', 'text-anchor': 'end' });
      label.textContent = value.toLocaleString(undefined, { maximumFractionDigits: 1 });
      svg.append(label);
    }
    // Time labels: about 6 across.
    const step = timeStep(stats.ticks);
    for (let tick = 0; tick <= stats.ticks; tick += step) {
      const label = svgEl('text', { x: x(tick), y: height - 6, class: 'axis', 'text-anchor': 'middle' });
      label.textContent = clock(tick);
      svg.append(label);
    }
    for (const s of series) {
      const player = this.players.find((p) => p.id === s.id);
      const points = s.values.map((v, i) => `${x(tickAt(i, s.values.length)).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
      const line = svgEl('polyline', { points, class: s.id === this.myId ? 'series me' : 'series' });
      line.setAttribute('stroke', cssColor(player?.color ?? 0x888888));
      const title = svgEl('title', {});
      title.textContent = player?.name ?? `Player ${s.id}`;
      line.append(title);
      svg.append(line);
    }

    const legend = el('div', { class: 'legend' }, ...stats.players.map((p) => this.name(p.id)));
    return el('div', { class: 'timeline-wrap' }, picker, svg, legend);
  }
}

interface Column {
  label: string;
  value: (p: PlayerMatchStats) => number | string;
  format?: (value: number | string) => string;
  /** Which end is best (highlighted): high by default. */
  best?: 'high' | 'low' | 'none';
  title?: string;
}

function svgEl(tag: string, attributes: Record<string, string | number>): SVGElement {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

/** Rounds up to 1, 2 or 5 times a power of ten, so the axis has round numbers. */
function niceCeil(value: number): number {
  const power = 10 ** Math.floor(Math.log10(value));
  for (const factor of [1, 2, 5, 10]) if (value <= factor * power) return factor * power;
  return 10 * power;
}

/** Time label spacing (ticks): a round number of minutes giving about 6 labels. */
function timeStep(ticks: number): number {
  const minutes = ticks / TICK_RATE / 60;
  for (const step of [0.5, 1, 2, 5, 10, 15, 30, 60]) if (minutes / step <= 6) return step * 60 * TICK_RATE;
  return 120 * 60 * TICK_RATE;
}
