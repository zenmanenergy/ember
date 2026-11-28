// The end-of-match screen: Victory or Defeated, with Leave (back to the menu)
// and Keep watching (close this and look around).

import { el } from './dom';

export class MatchResult {
  readonly root: HTMLDivElement;

  constructor(
    readonly won: boolean,
    onLeave: () => void,
  ) {
    const leave = el('button', { type: 'button' }, 'Leave');
    leave.addEventListener('click', onLeave);
    const watch = el('button', { type: 'button', class: 'secondary' }, 'Keep watching');
    watch.addEventListener('click', () => this.root.remove());
    this.root = el(
      'div',
      { class: `match-result ${won ? 'won' : 'lost'}` },
      el(
        'div',
        { class: 'card' },
        el('div', { class: 'title' }, won ? 'Victory' : 'Defeated'),
        el('div', { class: 'detail' }, won ? 'Every other tribe has fallen.' : 'Your tribe is gone.'),
        el('div', { class: 'actions' }, watch, leave),
      ),
    );
  }
}
