// One running match on the client: builds the map from the server's
// settings, draws it, and handles camera, HUD and server messages.

import { Application, Container } from 'pixi.js';
import { NATURE, Terrain, UNIT_TYPES, buildingType, eraInfo, generateMap, hashMap, unitType } from '@ember/shared';
import type { AbilityType } from '@ember/shared';
import type { GameMap, MatchPlayer, MatchResume, PlayerCommand, ServerMessage } from '@ember/shared';
import type { ServerConnection } from './net/server-connection';
import { Camera } from './render/camera';
import { TerrainLayer } from './render/terrain-layer';
import { ObjectLayer } from './render/object-layer';
import { OverlayLayer } from './render/overlay-layer';
import { sceneToWorld, tileCenter, worldToScene } from './render/iso';
import { UnitLayer } from './render/unit-layer';
import { BuildingLayer } from './render/building-layer';
import { PlacementInput } from './input/placement-input';
import { KnownWorld, buildingAtTile } from './state/known-world';
import { FogLayer } from './render/fog-layer';
import { OrderLayer } from './render/order-layer';
import { ProjectileLayer } from './render/projectile-layer';
import { EffectLayer } from './render/effect-layer';
import { TargetInput } from './input/target-input';
import { MatchResult } from './hud/match-result';
import { CameraInput } from './input/camera-input';
import { SelectionInput } from './input/selection-input';
import { SnapshotStore } from './net/snapshot-store';
import type { UnitView } from './net/snapshot-store';
import { TopBar } from './hud/top-bar';
import { DebugOverlay } from './hud/debug-overlay';
import { SelectionPanel } from './hud/selection-panel';
import { Minimap } from './hud/minimap';
import type { Art } from './assets/art';

const PING_INTERVAL_MS = 2000;

export interface MatchStartInfo {
  roomCode: string;
  myId: number;
  settings: Extract<ServerMessage, { t: 'matchStart' }>['settings'];
  mapHash: number;
  players: MatchPlayer[];
  /** Set when rejoining a match already under way. */
  resume?: MatchResume;
  /** Where the camera was before a reconnect, to carry on looking at the same spot. */
  view?: CameraView;
}

export interface CameraView {
  x: number;
  y: number;
  zoom: number;
}

export class Game {
  private readonly map: GameMap;
  private readonly mapHashOk: boolean;
  private readonly camera: Camera;
  private readonly world = new Container();
  private terrain!: TerrainLayer;
  private objects!: ObjectLayer;
  private overlay!: OverlayLayer;
  private unitLayer!: UnitLayer;
  private buildingLayer!: BuildingLayer;
  private placement!: PlacementInput;
  private readonly known: KnownWorld;
  private fog!: FogLayer;
  private orders!: OrderLayer;
  private projectiles!: ProjectileLayer;
  private effects!: EffectLayer;
  private target!: TargetInput;
  /** Each player's era (everyone starts in the first). */
  private readonly eras = new Map<number, number>();
  private result: MatchResult | null = null;
  private iAmOut = false;
  private input!: CameraInput;
  private selection!: SelectionInput;
  private selectionPanel!: SelectionPanel;
  private readonly snapshots = new SnapshotStore();
  private units = new Map<number, UnitView>();
  private topBar!: TopBar;
  private debug!: DebugOverlay;
  private minimap!: Minimap;
  private nodeSync = 0;
  private readonly abort = new AbortController();

  private pingMs: number | null = null;
  private readonly pingSent = new Map<number, number>();
  private nextPingId = 1;
  private pingTimer = 0;
  private hoverTile: { x: number; y: number } | null = null;

  private constructor(
    private readonly app: Application,
    private readonly gameRoot: HTMLElement,
    private readonly uiRoot: HTMLElement,
    private readonly net: ServerConnection,
    private readonly info: MatchStartInfo,
    private readonly onLeave: () => void,
    private readonly art: Art,
  ) {
    this.map = generateMap(info.settings);
    this.mapHashOk = hashMap(this.map) === info.mapHash;
    if (!this.mapHashOk) console.error('Map mismatch: this browser built a different map than the server.');
    this.known = new KnownWorld(this.map);
    this.camera = new Camera(this.map.size);
  }

  static async create(
    gameRoot: HTMLElement,
    uiRoot: HTMLElement,
    net: ServerConnection,
    info: MatchStartInfo,
    onLeave: () => void,
    art: Art,
  ): Promise<Game> {
    const app = new Application();
    await app.init({
      resizeTo: window,
      background: 0x121315,
      antialias: true,
      autoDensity: true,
      resolution: window.devicePixelRatio || 1,
    });
    const game = new Game(app, gameRoot, uiRoot, net, info, onLeave, art);
    game.setup();
    return game;
  }

  private setup(): void {
    this.gameRoot.append(this.app.canvas);

    this.terrain = new TerrainLayer(this.map, this.art);
    this.overlay = new OverlayLayer(this.map.size);
    this.objects = new ObjectLayer(this.map, this.art);
    this.effects = new EffectLayer(this.art);
    const burst = (id: 'dust_puff' | 'hit_spark' | 'blood_hit', x: number, y: number) => this.effects.burst(id, x, y);
    this.buildingLayer = new BuildingLayer(
      this.objects.container,
      this.info.players,
      this.info.myId,
      (id) => this.eraOf(id),
      this.art,
      this.effects,
    );
    this.unitLayer = new UnitLayer(this.objects.container, this.info.players, this.info.myId, this.art, burst);
    this.orders = new OrderLayer();
    this.projectiles = new ProjectileLayer(this.art, burst);
    this.fog = new FogLayer(this.map.size, this.info.myId);
    this.world.addChild(
      this.terrain.container,
      this.overlay.container,
      this.orders.container,
      this.objects.container,
      this.projectiles.container,
      this.effects.container,
      this.fog.container,
    );
    this.app.stage.addChild(this.world);

    this.input = new CameraInput(this.app.canvas, this.camera, () => this.goHome());
    // Placement goes before selection so it can swallow clicks while placing.
    this.placement = new PlacementInput(this.app.canvas, this.camera, {
      check: (kind, x, y) => this.known.canPlace(kind, x, y, this.fog.explored),
      place: (kind, x, y) => {
        const unitIds = this.selectedOfKind('villager');
        if (unitIds.length > 0) this.send({ type: 'place', unitIds, kind, x, y });
      },
      placeWall: (kind, x1, y1, x2, y2) => {
        const unitIds = this.selectedOfKind('villager');
        if (unitIds.length > 0) this.send({ type: 'wall', unitIds, kind, x1, y1, x2, y2 });
      },
      preview: (kind, x, y, valid) => this.buildingLayer.showGhost(kind, x, y, valid),
      previewWall: (tiles) => this.buildingLayer.showWallGhost(tiles),
      hide: () => this.buildingLayer.hideGhost(),
    });
    // Also before selection: targeting swallows clicks too.
    this.target = new TargetInput(this.app.canvas, this.camera, {
      preview: (x, y, radius) => this.orders.showTarget(x, y, radius),
      hide: () => this.orders.hideTarget(),
    });
    this.selection = new SelectionInput(
      this.app.canvas,
      this.uiRoot,
      this.camera,
      this.info.myId,
      () => this.units,
      () => this.unitLayer.positions(),
      {
        command: (point) => this.rightClick(point),
        buildingAt: (point) => this.buildingAtScreen(point)?.id ?? null,
        focus: (unitIds) => this.focusOn(unitIds),
      },
    );
    this.unitLayer.selected = this.selection.selected;
    this.selectionPanel = new SelectionPanel(
      this.info.players,
      this.info.myId,
      {
        stop: () => this.stopSelected(),
        build: (kind) => {
          this.target.cancel();
          this.placement.start(kind, buildingType(kind).size, buildingType(kind).wall === true);
        },
        train: (buildingId, kind, count) => {
          for (let i = 0; i < count; i++) this.send({ type: 'train', buildingId, kind });
        },
        cancel: (buildingId, index) => this.send({ type: 'cancel', buildingId, index }),
        advance: (buildingId) => this.send({ type: 'advance', buildingId }),
        cancelAdvance: (buildingId) => this.send({ type: 'cancelAdvance', buildingId }),
        ability: (id) => this.useAbility(id),
        select: (unitIds) => this.selection.replace(unitIds),
      },
      () => !this.placement.active && !this.target.active,
      this.art,
    );
    this.topBar = new TopBar(
      this.info.roomCode,
      this.info.players,
      this.info.myId,
      this.onLeave,
      () => this.send({ type: 'resign' }),
      (id) => this.art.icon(id),
    );
    this.debug = new DebugOverlay();
    this.minimap = new Minimap(this.map, this.info.players, this.info.myId, {
      look: (x, y) => this.camera.centerOn(worldToScene(x, y)),
      order: (x, y) => this.minimapOrder(x, y),
    });
    this.uiRoot.append(
      this.topBar.root,
      this.topBar.notice,
      this.minimap.root,
      this.selectionPanel.root,
      this.debug.root,
      this.debug.help,
    );
    if (!this.mapHashOk) this.topBar.setWarning('Map mismatch - please report this');

    window.addEventListener(
      'keydown',
      (event) => {
        if (event.code === 'F1') {
          this.overlay.gridVisible = !this.overlay.gridVisible;
          event.preventDefault();
        } else if (event.code === 'F2') {
          this.orders.pathsVisible = !this.orders.pathsVisible;
          event.preventDefault();
        } else if (event.code === 'F3') {
          this.fog.enabled = !this.fog.enabled;
          event.preventDefault();
        } else if (event.code === 'F4') {
          this.debug.visible = !this.debug.visible;
          event.preventDefault();
        }
      },
      { signal: this.abort.signal },
    );

    this.goHome();
    if (this.info.resume) this.applyResume(this.info.resume);
    if (this.info.view) {
      this.camera.zoom = this.info.view.zoom;
      this.camera.centerOn({ x: this.info.view.x, y: this.info.view.y });
    }
    this.app.ticker.add((ticker) => this.frame(ticker.deltaMS));
  }

  /** Rejoining a match: eras, who's out and who's offline, and the ground you had explored. */
  private applyResume(resume: MatchResume): void {
    for (const [playerId, era] of resume.eras) {
      this.eras.set(playerId, era);
      if (playerId === this.info.myId) this.topBar.setEra(eraInfo(era)?.name ?? `Era ${era}`);
    }
    for (const playerId of resume.defeated) {
      this.topBar.markDefeated(playerId);
      if (playerId === this.info.myId) this.iAmOut = true;
    }
    for (const playerId of resume.offline) this.topBar.markOffline(playerId, true);
    const explored = this.fog.explored;
    let index = 0;
    let value = 0;
    for (const run of resume.explored) {
      if (value === 1) explored.fill(1, index, Math.min(explored.length, index + run));
      index += run;
      value = 1 - value;
    }
  }

  /** Where the camera is, so a reconnect can put it back. */
  cameraView(): CameraView {
    return { x: this.camera.x, y: this.camera.y, zoom: this.camera.zoom };
  }

  handleMessage(message: ServerMessage): void {
    switch (message.t) {
      case 'snapshot':
        this.snapshots.apply(message);
        break;
      case 'era': {
        this.eras.set(message.playerId, message.era);
        const name = eraInfo(message.era)?.name ?? `Era ${message.era}`;
        if (message.playerId === this.info.myId) {
          this.topBar.setEra(name);
          this.topBar.announce(`Your tribe has reached the ${name} era!`);
        } else {
          const player = this.info.players.find((p) => p.id === message.playerId);
          this.topBar.announce(`${player?.name ?? 'Another tribe'} has reached the ${name} era`);
        }
        break;
      }
      case 'defeated':
        this.topBar.markDefeated(message.playerId);
        if (message.playerId === this.info.myId) {
          this.iAmOut = true;
          this.showResult(false);
        }
        break;
      case 'matchOver': {
        this.topBar.matchOver();
        const won = message.winners.includes(this.info.myId);
        if (won || !this.iAmOut) this.showResult(won);
        break;
      }
      case 'playerOnline': {
        if (message.playerId === this.info.myId) break;
        this.topBar.markOffline(message.playerId, !message.online);
        const player = this.info.players.find((p) => p.id === message.playerId);
        const name = player?.name ?? 'A player';
        this.topBar.announce(message.online ? `${name} is back` : `${name} lost connection - waiting for them to reconnect`);
        break;
      }
      case 'pong': {
        const sentAt = this.pingSent.get(message.id);
        if (sentAt !== undefined) {
          this.pingMs = performance.now() - sentAt;
          this.pingSent.delete(message.id);
        }
        break;
      }
      default:
        break;
    }
  }

  destroy(): void {
    this.abort.abort();
    this.input.destroy();
    this.selection.destroy();
    this.placement.destroy();
    this.selectionPanel.destroy();
    this.minimap.destroy();
    this.buildingLayer.destroy();
    this.objects.destroy();
    this.unitLayer.destroy();
    this.fog.destroy();
    this.projectiles.destroy();
    this.effects.destroy();
    this.target.destroy();
    this.topBar.notice.remove();
    this.result?.root.remove();
    this.topBar.root.remove();
    this.debug.root.remove();
    this.debug.help.remove();
    this.app.destroy({ removeView: true }, { children: true });
  }

  private frame(deltaMs: number): void {
    const dt = Math.min(deltaMs, 100) / 1000;
    this.input.update(dt);

    this.camera.setViewSize(this.app.screen.width, this.app.screen.height);
    this.camera.apply(this.world);
    const view = this.camera.visibleRect();
    this.terrain.cull(view);
    this.objects.cull(view);

    this.snapshots.advance(deltaMs);
    this.units = this.snapshots.sample();
    for (const id of this.known.refresh(this.snapshots)) {
      this.objects.removeNode(id);
      this.minimap.removeNode(id);
    }
    // How used up each seen resource is (trees and bushes show it).
    this.nodeSync -= deltaMs;
    if (this.nodeSync <= 0) {
      this.nodeSync = 500;
      for (const [id, amount] of this.snapshots.nodeAmounts) if (amount > 0) this.objects.setAmount(id, amount);
    }
    const buildings = this.snapshots.buildings;
    this.selection.prune();
    this.selection.pruneBuilding((id) => buildings.has(id));
    // Stop placing if no villager is selected any more.
    if (this.placement.active && this.selectedOfKind('villager').length === 0) this.placement.cancel();
    this.placement.update();
    this.target.update();
    this.buildingLayer.update(buildings, this.selection.selectedBuilding, view, deltaMs);
    this.unitLayer.update(this.units, view, deltaMs);
    this.unitLayer.addDeaths(this.snapshots.takeDeaths());
    const buildingCenter = (id: number) => this.buildingCenter(id);
    this.projectiles.add(this.snapshots.takeShots(), this.units, buildingCenter);
    this.projectiles.update(this.snapshots.renderTick, this.units, buildingCenter);
    this.effects.add(this.snapshots.takeEffects());
    this.effects.update(deltaMs);
    this.fog.update(this.units, buildings, deltaMs);
    this.orders.update(deltaMs, this.selectedPaths());
    this.minimap.update(
      {
        units: this.units,
        buildings,
        visible: this.fog.visible,
        explored: this.fog.explored,
        fogOn: this.fog.enabled,
        view: [
          [0, 0],
          [this.camera.viewWidth, 0],
          [this.camera.viewWidth, this.camera.viewHeight],
          [0, this.camera.viewHeight],
        ].map(([sx, sy]) => {
          const scene = this.camera.screenToScene(sx as number, sy as number);
          return sceneToWorld(scene.x, scene.y);
        }),
      },
      deltaMs,
    );
    this.topBar.setStats(this.snapshots.stats);
    const selectedBuilding = this.selection.selectedBuilding;
    this.selectionPanel.update({
      version: this.selection.version,
      selected: this.selection.selected,
      building: selectedBuilding === null ? null : (buildings.get(selectedBuilding) ?? null),
      units: this.units,
      stats: this.snapshots.stats,
      era: this.eraOf(this.info.myId),
      hasHero: (kind) => this.hasHero(kind),
    });
    this.updateHover();

    this.pingTimer += deltaMs;
    if (this.pingTimer >= PING_INTERVAL_MS) {
      this.pingTimer = 0;
      const id = this.nextPingId++;
      this.pingSent.set(id, performance.now());
      this.net.send({ t: 'ping', id });
    }

    const hover = this.hoverTile;
    this.debug.update(performance.now(), {
      fps: this.app.ticker.FPS,
      tick: this.snapshots.latestTick,
      units: this.units.size,
      selected: this.selection.selected.size,
      pingMs: this.pingMs,
      bytesReceived: this.net.bytesReceived,
      layout: this.map.settings.layout,
      mapSize: this.map.size,
      seed: this.map.settings.seed,
      mapHashOk: this.mapHashOk,
      zoom: this.camera.zoom,
      hoverTile: hover
        ? {
            x: hover.x,
            y: hover.y,
            terrain: Terrain[this.map.tiles[hover.y * this.map.size + hover.x] ?? 0] ?? '?',
            object: this.known.objectKindAt(hover.x, hover.y),
          }
        : null,
    });
  }

  private updateHover(): void {
    const mouse = this.input.mouse;
    if (!mouse) {
      this.hoverTile = null;
    } else {
      const scene = this.camera.screenToScene(mouse.x, mouse.y);
      const world = sceneToWorld(scene.x, scene.y);
      const tile = { x: Math.floor(world.x), y: Math.floor(world.y) };
      const size = this.map.size;
      this.hoverTile = tile.x >= 0 && tile.y >= 0 && tile.x < size && tile.y < size ? tile : null;
    }
    this.overlay.setHover(this.hoverTile);
  }

  /** Victory or defeat screen. Shown once; a later win replaces an earlier one only if it changes. */
  private showResult(won: boolean): void {
    if (this.result?.won === won) return;
    this.result?.root.remove();
    this.result = new MatchResult(won, this.onLeave);
    this.uiRoot.append(this.result.root);
  }

  private eraOf(playerId: number): number {
    return this.eras.get(playerId) ?? 1;
  }

  /** You already have this hero, alive or in training. */
  private hasHero(kind: number): boolean {
    for (const unit of this.units.values()) if (unit.owner === this.info.myId && unit.kind === kind) return true;
    for (const building of this.snapshots.buildings.values()) {
      if (building.owner === this.info.myId && building.queue?.includes(kind)) return true;
    }
    return false;
  }

  /** Lightning asks for a spot first; War Cry happens at once. */
  private useAbility(id: AbilityType['id']): void {
    const unitIds = this.selection.ownSelected().filter((unitId) => {
      const unit = this.units.get(unitId);
      return unit !== undefined && UNIT_TYPES[unit.kind]?.ability?.id === id;
    });
    if (unitIds.length === 0) return;
    const ability = UNIT_TYPES[this.units.get(unitIds[0] as number)?.kind ?? -1]?.ability;
    if (!ability) return;
    if (ability.range > 0) {
      this.placement.cancel();
      this.target.start(ability.radius, (x, y) => this.send({ type: 'ability', unitIds, x, y }));
    } else {
      this.send({ type: 'ability', unitIds, x: 0, y: 0 });
    }
  }

  /** Center of a known building in world tiles. */
  private buildingCenter(id: number): { x: number; y: number } | null {
    const building = this.snapshots.buildings.get(id);
    if (!building) return null;
    const half = buildingType(building.kind).size / 2;
    return { x: building.x + half, y: building.y + half };
  }

  private homeTile(): { x: number; y: number } | null {
    const me = this.info.players.find((p) => p.id === this.info.myId);
    const start = me ? this.map.starts[me.slot] : undefined;
    return start ? { x: start.x, y: start.y } : null;
  }

  private goHome(): void {
    const home = this.homeTile();
    if (home) this.camera.centerOn(tileCenter(home.x, home.y));
  }

  private focusOn(unitIds: number[]): void {
    let x = 0;
    let y = 0;
    let count = 0;
    for (const id of unitIds) {
      const unit = this.units.get(id);
      if (!unit) continue;
      x += unit.x;
      y += unit.y;
      count++;
    }
    if (count > 0) this.camera.centerOn(worldToScene(x / count, y / count));
  }

  private send(command: PlayerCommand): void {
    this.net.send({ t: 'command', command });
  }

  /** Your selected units of one type. */
  private selectedOfKind(id: string): number[] {
    return this.selection.ownSelected().filter((unitId) => {
      const unit = this.units.get(unitId);
      return unit !== undefined && unitType(unit.kind).id === id;
    });
  }

  private tileAt(point: { x: number; y: number }, offsetY = 0): { x: number; y: number } {
    const scene = this.camera.screenToScene(point.x, point.y + offsetY);
    const world = sceneToWorld(scene.x, scene.y);
    return { x: Math.floor(world.x), y: Math.floor(world.y) };
  }

  /**
   * The building under the cursor. Buildings stand up off the ground, so a
   * click a little above the footprint (on the roof) counts too.
   */
  private buildingAtScreen(point: { x: number; y: number }) {
    for (const offset of [0, 20, 40]) {
      const tile = this.tileAt(point, offset * this.camera.zoom);
      const building = buildingAtTile(this.snapshots.buildings, tile.x, tile.y);
      if (building) return building;
    }
    return null;
  }

  /** The resource node under the cursor (trees are tall, so a click on the leaves counts). */
  private nodeAtScreen(point: { x: number; y: number }): number {
    for (const offset of [0, 16, 32]) {
      const tile = this.tileAt(point, offset * this.camera.zoom);
      const id = this.known.nodeAt(tile.x, tile.y);
      if (id) return id;
    }
    return 0;
  }

  /**
   * Right click. With a building selected: set its rally point. With units:
   *   an enemy unit or building -> attack it
   *   a wild animal             -> villagers hunt it, soldiers kill it
   *   a carcass                 -> villagers gather its food
   *   your unfinished building  -> villagers build it
   *   your Garden or drop-off   -> villagers farm it / drop off what they carry
   *   a resource                -> villagers gather it
   *   anything else             -> move there
   * The server sorts out who does what.
   */
  private rightClick(point: { x: number; y: number }): void {
    const scene = this.camera.screenToScene(point.x, point.y);
    const target = sceneToWorld(scene.x, scene.y);
    const nodeId = this.nodeAtScreen(point);

    const buildingId = this.selection.selectedBuilding;
    if (buildingId !== null) {
      const building = this.snapshots.buildings.get(buildingId);
      if (building?.owner === this.info.myId && building.built >= 1000) {
        this.send({ type: 'rally', buildingIds: [buildingId], x: target.x, y: target.y, targetId: nodeId });
        this.orders.showMoveMarker(target.x, target.y);
      }
      return;
    }

    const unitIds = this.selection.ownSelected();
    if (unitIds.length === 0) return;

    const unitId = this.selection.unitAt(point, false);
    const victim = unitId === null ? undefined : this.units.get(unitId);
    if (victim && victim.owner !== this.info.myId) {
      if (victim.carcass) {
        this.send({ type: 'gather', unitIds, targetId: victim.id });
        this.orders.showMoveMarker(victim.x, victim.y);
      } else {
        this.send({ type: 'attack', unitIds, targetId: victim.id });
        this.orders.showAttackMarker(victim.x, victim.y);
      }
      return;
    }

    const building = this.buildingAtScreen(point);
    if (building && building.owner !== this.info.myId && building.owner !== NATURE) {
      this.send({ type: 'attack', unitIds, targetId: building.id });
      const center = this.buildingCenter(building.id);
      if (center) this.orders.showAttackMarker(center.x, center.y);
      return;
    }
    if (building && building.owner === this.info.myId) {
      const type = buildingType(building.kind);
      if (building.built < 1000 || type.dropOff || type.produces) {
        this.send({ type: 'gather', unitIds, targetId: building.id });
        return;
      }
    }
    if (nodeId && !building) {
      this.send({ type: 'gather', unitIds, targetId: nodeId });
      const object = this.map.objects[nodeId - 1];
      if (object) this.orders.showMoveMarker(object.x + 0.5, object.y + 0.5);
      return;
    }
    this.send({ type: 'move', unitIds, x: target.x, y: target.y });
    this.orders.showMoveMarker(target.x, target.y);
  }

  /** Right-click on the minimap: rally the selected building, or move the selected units. */
  private minimapOrder(x: number, y: number): void {
    const buildingId = this.selection.selectedBuilding;
    if (buildingId !== null) {
      const building = this.snapshots.buildings.get(buildingId);
      if (building?.owner === this.info.myId && building.built >= 1000) {
        this.send({ type: 'rally', buildingIds: [buildingId], x, y, targetId: 0 });
        this.orders.showMoveMarker(x, y);
      }
      return;
    }
    const unitIds = this.selection.ownSelected();
    if (unitIds.length === 0) return;
    this.send({ type: 'move', unitIds, x, y });
    this.orders.showMoveMarker(x, y);
  }

  private stopSelected(): void {
    const unitIds = this.selection.ownSelected();
    if (unitIds.length > 0) this.net.send({ t: 'command', command: { type: 'stop', unitIds } });
  }

  private selectedPaths(): Array<{ x: number; y: number; points: number[] }> {
    if (!this.orders.pathsVisible) return [];
    const paths: Array<{ x: number; y: number; points: number[] }> = [];
    for (const id of this.selection.ownSelected()) {
      const unit = this.units.get(id);
      if (unit?.moving) paths.push({ x: unit.x, y: unit.y, points: this.snapshots.pathOf(id) });
    }
    return paths;
  }
}
