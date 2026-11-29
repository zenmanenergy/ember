// What this player knows about the map beyond the terrain: which resource
// nodes are used up, where buildings stand, and so which tiles are blocked.
// Used for the placement preview and for working out what a click is on.
// The server has the real state; this is only ever this player's view of it.

import { PassGrid, RESOURCE_NODES, buildingType, checkBuildingPlacement, nearProblemAmong, objectBlocks } from '@ember/shared';
import type { BuildingSnapshot, GameMap, MapObjectKind } from '@ember/shared';
import type { SnapshotStore } from '../net/snapshot-store';

export class KnownWorld {
  private grid: PassGrid;
  /** Where ships can go (it never changes), for the Dock's shore rule. */
  private readonly water: PassGrid;
  /** Node id (object index + 1) per tile, 0 for none. */
  private readonly nodeAtTile: Int32Array;
  private readonly gone = new Set<number>();
  private buildingsVersion = -1;

  constructor(private readonly map: GameMap) {
    this.grid = PassGrid.fromMap(map);
    this.water = PassGrid.waterFromMap(map);
    this.nodeAtTile = new Int32Array(map.size * map.size);
    map.objects.forEach((object, index) => {
      this.nodeAtTile[object.y * map.size + object.x] = index + 1;
    });
  }

  /** Brings in news from the server: used-up nodes and building changes. Returns the newly used-up node ids. */
  refresh(store: SnapshotStore): number[] {
    const depleted = store.takeDepletedNodes();
    for (const id of depleted) this.gone.add(id);
    if (depleted.length > 0 || store.buildingsVersion !== this.buildingsVersion) {
      this.buildingsVersion = store.buildingsVersion;
      this.rebuildGrid(store.buildings);
    }
    return depleted;
  }

  /** A gatherable node on this tile that isn't known to be used up, or 0. */
  nodeAt(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.map.size || y >= this.map.size) return 0;
    const id = this.nodeAtTile[y * this.map.size + x] as number;
    if (!id || this.gone.has(id)) return 0;
    const object = this.map.objects[id - 1];
    return object && RESOURCE_NODES[object.kind] ? id : 0;
  }

  objectKindAt(x: number, y: number): MapObjectKind | '' {
    if (x < 0 || y < 0 || x >= this.map.size || y >= this.map.size) return '';
    const id = this.nodeAtTile[y * this.map.size + x] as number;
    if (!id || this.gone.has(id)) return '';
    const kind = this.map.objects[id - 1]?.kind ?? '';
    // Deer only start here; they're units that move and get hunted.
    return kind === 'deer' ? '' : kind;
  }

  /** owner: you. A gate may also go on one of your own wall segments (it replaces it). */
  canPlace(kind: number, x: number, y: number, explored: Uint8Array, buildings?: Map<number, BuildingSnapshot>, owner = -1): boolean {
    if (buildingType(kind).gate && buildings) {
      const under = buildingAtTile(buildings, x, y);
      if (under && under.owner === owner && buildingType(under.kind).wall) return true;
    }
    if (checkBuildingPlacement(this.map, this.grid, this.water, explored, kind, x, y) !== null) return false;
    // Farms: near one of your finished Granaries.
    const near = buildingType(kind).near;
    if (near && buildings) {
      const anchors = [...buildings.values()]
        .filter((b) => b.owner === owner && b.built >= 1000 && buildingType(b.kind).id === near.id)
        .map((b) => ({ x: b.x, y: b.y, size: buildingType(b.kind).size }));
      if (nearProblemAmong(anchors, kind, x, y) !== null) return false;
    }
    return true;
  }

  private rebuildGrid(buildings: Map<number, BuildingSnapshot>): void {
    const grid = PassGrid.fromMap(this.map);
    for (const id of this.gone) {
      const object = this.map.objects[id - 1];
      if (object && objectBlocks(object.kind)) grid.setBlocked(object.x, object.y, false);
    }
    for (const building of buildings.values()) {
      const size = buildingType(building.kind).size;
      for (let ty = building.y; ty < building.y + size; ty++) {
        for (let tx = building.x; tx < building.x + size; tx++) grid.setBlocked(tx, ty, true);
      }
    }
    this.grid = grid;
  }
}

/** The building whose footprint covers a tile, or null. */
export function buildingAtTile(buildings: Map<number, BuildingSnapshot>, x: number, y: number): BuildingSnapshot | null {
  for (const building of buildings.values()) {
    const size = buildingType(building.kind).size;
    if (x >= building.x && y >= building.y && x < building.x + size && y < building.y + size) return building;
  }
  return null;
}
