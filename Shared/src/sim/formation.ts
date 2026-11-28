// Arrival formation for a group move: a rough square of slots centered on
// the clicked point, facing the direction of travel.

import type { PassGrid } from '../path/grid';
import { FORMATION_SPACING } from './constants';
import type { Unit } from './world';

export function formationSlots(
  units: Unit[],
  goalX: number,
  goalY: number,
  grid: PassGrid,
): Map<number, [number, number]> {
  const result = new Map<number, [number, number]>();
  if (units.length === 1) {
    const unit = units[0] as Unit;
    result.set(unit.id, [goalX, goalY]);
    return result;
  }

  let cx = 0;
  let cy = 0;
  for (const unit of units) {
    cx += unit.x;
    cy += unit.y;
  }
  cx /= units.length;
  cy /= units.length;

  // Forward is the travel direction; right is perpendicular to it.
  let fx = goalX - cx;
  let fy = goalY - cy;
  const length = Math.sqrt(fx * fx + fy * fy);
  if (length < 0.001) {
    fx = 1;
    fy = 0;
  } else {
    fx /= length;
    fy /= length;
  }
  const rx = -fy;
  const ry = fx;

  const count = units.length;
  const columns = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / columns);
  const slots: Array<[number, number]> = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns && slots.length < count; column++) {
      const side = (column - (columns - 1) / 2) * FORMATION_SPACING;
      const back = (row - (rows - 1) / 2) * FORMATION_SPACING;
      let x = goalX + rx * side - fx * back;
      let y = goalY + ry * side - fy * back;
      if (grid.isBlockedAt(x, y)) {
        const open = grid.nearestOpen(Math.floor(x), Math.floor(y), 6);
        if (open) {
          x = open[0] + 0.5;
          y = open[1] + 0.5;
        }
      }
      slots.push([x, y]);
    }
  }

  // Assignment: the units furthest ahead take the front row, and within each
  // row units are matched left to right. Sorting keeps this fast for big
  // groups, and units don't cross each other's paths at the destination.
  const projected = units.map((unit) => ({
    unit,
    forward: (unit.x - cx) * fx + (unit.y - cy) * fy,
    side: (unit.x - cx) * rx + (unit.y - cy) * ry,
  }));
  projected.sort((a, b) => b.forward - a.forward || a.unit.id - b.unit.id);
  for (let row = 0; row < rows; row++) {
    const rowUnits = projected.slice(row * columns, (row + 1) * columns);
    rowUnits.sort((a, b) => a.side - b.side || a.unit.id - b.unit.id);
    rowUnits.forEach((entry, column) => {
      const slot = slots[row * columns + column];
      if (slot) result.set(entry.unit.id, slot);
    });
  }
  return result;
}
