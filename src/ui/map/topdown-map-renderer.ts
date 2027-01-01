import { isLogisticsDepotId } from '../../core/logistics-depot';
import { drawLogisticsDepotMarker } from './logistics-depot-marker';
import { measurePerformance } from '../../core/performance-diagnostics';
import { resizeMapCanvasBackingStore } from './map-canvas-backing-store';
import type { WorldPoint } from '../../core/world-types';
import type {
  StarMapLocationView,
  StarMapViewModel,
} from '../../features/star-map/star-map-view-model';
import { MapCamera, STELLAR_MAP_MAX_TILT, type ScreenPoint } from './map-camera';
import {
  collectStarMapPickOptions,
  type StarMapHitArea as HitArea,
  type StarMapPick,
  type StarMapPickOption,
} from './star-map-contact-picking';
import { mapLocationVisualRadius, mapBackgroundSeed } from './map-visual-scale';
import { OrbitalMapSceneProjection } from './orbital-map-scene-projection';
import { NavMapRenderer } from './nav-map-renderer';
import { Stellar3dRenderer } from './stellar-3d-renderer';
import { StellarDepthQueue } from './stellar-depth-queue';
import { releaseStellarDangerFog } from './stellar-danger-projection';
import {
  stellarStarOptions,
  stellarPlanetOptions,
  stellarSceneBodies,
  stellarLocationVisible,
  drawStarMapStation,
} from './stellar-scene-bodies';
import { drawStarMapBackground } from './star-map-background';
import type { StarMapDisplayMode } from './star-map-display-mode';
import { drawStarMapDangerRegions } from './star-map-danger-regions';
import { drawSafeDestinationRings } from './star-map-safe-destination-rings';
import { drawStarMapWreckMarker } from './star-map-wreck-marker';
import { drawCargoMarketMarker } from './cargo-market-marker';
import { drawSectorEventMarker } from './sector-event-marker';
import { NpcShipMapRenderer } from './npc-ship-map-renderer';
import { PlayerShipRenderer } from './player-ship-renderer';
import { SpaceBackgroundRenderer } from '../space/space-background-renderer';
import { ProceduralSpaceBodyRenderer } from '../space/procedural-space-body-renderer';
import {
  drawLocationLabel,
  drawOrbits,
  drawPhysicalStar,
  drawRoute,
  starMapContentBounds,
} from './star-map-scene-guides';
import { PlanetRingRenderer } from './planet-ring-renderer';
import { ProceduralStationRenderer } from '../space/procedural-station-renderer';

export type { StarMapDisplayMode } from './star-map-display-mode';
/** Shared scene orchestration; only celestial drawing and camera projection vary by mode. */
export class StarMapRenderer {
  private readonly context: CanvasRenderingContext2D;
  private camera: MapCamera;
  private readonly shipRenderer: PlayerShipRenderer;
  private readonly navRenderer: NavMapRenderer;
  private readonly backgroundRenderer: SpaceBackgroundRenderer;
  private readonly spaceBodies: ProceduralSpaceBodyRenderer;
  private readonly planetRings: PlanetRingRenderer;
  private readonly stations: ProceduralStationRenderer;
  private readonly npcShips: NpcShipMapRenderer;
  private readonly orbitalProjection = new OrbitalMapSceneProjection();
  private model: StarMapViewModel;
  private displayMode: StarMapDisplayMode = 'nav';
  private stellar: Stellar3dRenderer | null = null;
  private orientation = { yaw: 0, tilt: STELLAR_MAP_MAX_TILT };
  private destroyed = false;
  private labelsVisible = true;
  private dangerOverlayVisible = true;
  private dangerBands = { green: true, yellow: true, red: true };
  private cargoOverlay: ReadonlyMap<string, 'best' | 'good' | 'low'> = new Map();
  private hasFitted = false;
  private hitAreas: readonly HitArea[] = [];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    model: StarMapViewModel
  ) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D canvas context unavailable.');

    this.context = context;
    this.model = model;
    this.camera = new MapCamera(model.width, model.height);
    this.shipRenderer = new PlayerShipRenderer(() => this.draw());
    this.navRenderer = new NavMapRenderer(context);
    this.backgroundRenderer = new SpaceBackgroundRenderer(
      context,
      mapBackgroundSeed(model.worldId)
    );
    this.spaceBodies = new ProceduralSpaceBodyRenderer(context);
    this.planetRings = new PlanetRingRenderer(context);
    this.stations = new ProceduralStationRenderer(context);
    this.npcShips = new NpcShipMapRenderer(context, () => this.draw());
    this.resize();
  }

  update(model: StarMapViewModel): void {
    if (model.worldId !== this.model.worldId) {
      releaseStellarDangerFog(this.camera);
      this.camera = new MapCamera(model.width, model.height);
      this.camera.setCloseZoomEnabled(this.is3dMode());
      this.camera.setPerspectiveEnabled(this.is3dMode());
      if (this.is3dMode()) this.camera.setOrientation(this.orientation.yaw, this.orientation.tilt);
      this.orbitalProjection.reset();
      this.npcShips.resetOrbitVisuals();
      this.hasFitted = false;
    }
    this.model = model;
    if (!this.hasFitted) this.resize();
    else this.draw();
  }
  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    // Match the local-space renderer's pixel budget on high-DPI displays.
    const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    resizeMapCanvasBackingStore(this.canvas, this.context, rect.width, rect.height, ratio);
    if (rect.width >= 200 && rect.height >= 200) {
      if (!this.hasFitted) {
        this.camera.fit(rect.width, rect.height, starMapContentBounds(this.model));
        this.hasFitted = true;
      } else {
        this.camera.updateViewport(rect.width, rect.height, starMapContentBounds(this.model));
      }
    }
    this.draw();
  }
  resetCamera(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.camera.fit(rect.width, rect.height, starMapContentBounds(this.model));
    this.orientation = { yaw: 0, tilt: STELLAR_MAP_MAX_TILT };
    if (this.is3dMode()) this.camera.setOrientation(0, this.orientation.tilt);
    this.draw();
  }
  focusSelection(): void {
    const target =
      this.model.npcShips.find((npc) => npc.isSelected) ??
      this.model.locations.find((location) => location.isSelected) ??
      this.model.playerShip;
    this.camera.focus(target.position);
    this.draw();
  }
  toggleHardpointDebug(): void {
    this.shipRenderer.toggleHardpointDebug();
  }
  setDisplayMode(mode: StarMapDisplayMode): StarMapDisplayMode {
    if (this.displayMode === mode) return mode;
    if (mode === 'stellar-3d') {
      this.stellar = Stellar3dRenderer.create();
      if (!this.stellar) return this.setDisplayMode('nav');
      this.camera.setOrientation(this.orientation.yaw, this.orientation.tilt);
    } else {
      this.stellar?.destroy();
      releaseStellarDangerFog(this.camera);
      this.stellar = null;
      this.camera.setOrientation(0, 0);
    }
    this.camera.setCloseZoomEnabled(mode === 'stellar-3d');
    this.camera.setPerspectiveEnabled(mode === 'stellar-3d');
    this.displayMode = mode;
    this.draw();
    return mode;
  }
  is3dMode(): boolean {
    return this.displayMode === 'stellar-3d';
  }
  rotate(dx: number, dy: number): void {
    if (!this.is3dMode()) return;
    this.camera.setOrientation(
      this.orientation.yaw + dx * 0.006,
      this.orientation.tilt + dy * 0.006
    );
    this.orientation = this.camera.getOrientation();
    this.draw();
  }
  destroy(): void {
    this.destroyed = true;
    releaseStellarDangerFog(this.camera);
    this.stellar?.destroy();
    this.stellar = null;
    this.backgroundRenderer.destroy();
    this.spaceBodies.destroy();
    this.shipRenderer.destroy();
    this.npcShips.destroy();
    this.canvas.width = this.canvas.height = 0;
  }
  setLabelsVisible(visible: boolean): void {
    if (this.labelsVisible === visible) return;
    this.labelsVisible = visible;
    this.draw();
  }
  setDangerOverlay(visible: boolean): void {
    this.dangerOverlayVisible = visible;
    this.draw();
  }
  setDangerBand(band: 'green' | 'yellow' | 'red', visible: boolean): void {
    this.dangerBands[band] = visible;
    this.draw();
  }
  setCargoOverlay(markers: ReadonlyMap<string, 'best' | 'good' | 'low'>): void {
    this.cargoOverlay = markers;
    this.draw();
  }
  pan(dx: number, dy: number): void {
    this.camera.pan(dx, dy);
    this.draw();
  }
  zoomAt(deltaY: number, x: number, y: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const factor = Math.exp(-deltaY * 0.0015);
    this.camera.zoomAt(factor, { x, y }, rect.width, rect.height);
    this.draw();
  }

  pickContacts(x: number, y: number): StarMapPickOption[] {
    return collectStarMapPickOptions(this.hitAreas, this.model, x, y);
  }

  pickContact(x: number, y: number): StarMapPick | null {
    const first = this.pickContacts(x, y)[0];
    return first ? { kind: first.kind, id: first.id } : null;
  }
  private draw(): void {
    if (this.destroyed) return;
    const stellar = this.stellar;
    if (!stellar) {
      measurePerformance('canvas.star.draw', () => this.drawFrame());
      return;
    }
    stellar.start(this.canvas, () => {
      const { width, height } = this.canvas.getBoundingClientRect();
      const time = performance.now() / 1000;
      stellar.prepare(stellarSceneBodies(this.model, this.camera, width, height, time));
      measurePerformance('canvas.star.draw', () => this.drawFrame());
    });
  }

  private drawFrame(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    this.context.clearRect(0, 0, width, height);
    const timeSeconds = performance.now() / 1000;
    measurePerformance('canvas.star.background', () =>
      drawStarMapBackground(
        this.context,
        this.camera,
        this.model,
        this.displayMode,
        this.navRenderer,
        this.backgroundRenderer,
        this.stellar,
        width,
        height,
        timeSeconds
      )
    );
    measurePerformance('canvas.star.danger-fog', () =>
      drawStarMapDangerRegions(
        this.context,
        this.camera,
        this.model.regions,
        this.dangerBands,
        this.dangerOverlayVisible,
        width,
        height,
        this.model.width,
        this.model.height,
        this.model.defaultDangerLevel ?? 0
      )
    );
    if (this.dangerOverlayVisible)
      drawSafeDestinationRings(this.context, this.camera, this.model.locations, width, height);
    const orbitalAngles = this.orbitalProjection.angles(this.model, this.camera);
    const playerPoint = this.orbitalProjection.playerPoint(
      this.model,
      this.camera,
      width,
      height,
      orbitalAngles
    );
    this.drawOrbits(width, height);
    const queue = this.stellar ? new StellarDepthQueue(this.camera) : undefined;
    if (queue) queue.add(this.model.star.position, () => this.drawStar(width, height));
    else this.drawStar(width, height);
    this.drawRoute(width, height, playerPoint);
    this.npcShips.drawPursuitLine(
      this.model,
      this.camera,
      width,
      height,
      playerPoint,
      orbitalAngles
    );
    const locationHits: HitArea[] = [];
    measurePerformance('canvas.star.locations', () => {
      for (const location of this.model.locations) {
        const paint = () => locationHits.push(this.drawLocation(location, width, height));
        if (queue) queue.add(location.position, paint);
        else paint();
      }
    });
    const npcHits = measurePerformance('canvas.star.npc-ships', () =>
      this.npcShips
        .draw(
          this.model,
          this.camera,
          width,
          height,
          this.labelsVisible,
          this.displayMode === 'nav',
          orbitalAngles,
          this.camera.getOrientation().tilt,
          this.stellar?.shipLighting,
          queue
        )
        .map((hit) => ({ ...hit, kind: 'npc' as const }))
    );
    this.stellar?.countVisibleShips(npcHits, width, height);
    const paintPlayer = () => this.drawPlayerShip(width, height, playerPoint);
    if (queue) {
      queue.add(this.model.playerShip.position, paintPlayer);
      measurePerformance('canvas.star.depth-composition', () => queue.flush());
    } else paintPlayer();
    this.hitAreas = [...npcHits, ...locationHits];
  }
  private drawPlayerShip(width: number, height: number, point: ScreenPoint): void {
    if (this.displayMode === 'nav') {
      this.navRenderer.drawShip(
        point,
        this.model.playerShip.headingRadians,
        this.camera.getRelativeZoom()
      );
      return;
    }

    const starPoint = this.camera.worldToScreen(this.model.star.position, width, height);
    this.shipRenderer.draw(
      this.context,
      this.model.playerShip,
      point,
      this.camera.getRelativeZoom(),
      performance.now() / 1000,
      { x: starPoint.x - point.x, y: starPoint.y - point.y },
      (heading) => this.camera.screenHeading(heading, this.model.playerShip.position),
      this.camera.getOrientation().tilt,
      this.stellar?.shipLighting,
      this.camera.perspectiveScale(this.model.playerShip.position)
    );
  }
  private drawStar(width: number, height: number): void {
    const point = this.camera.worldToScreen(this.model.star.position, width, height);
    if (this.displayMode === 'nav') {
      this.navRenderer.drawStar(point, this.camera.getRelativeZoom());
      return;
    }

    const timeSeconds = performance.now() / 1000;
    const options = stellarStarOptions(this.model, this.camera, width, height, timeSeconds);
    const radius = options.radius;
    const drawn = this.stellar?.draw(this.context, options);
    if (!drawn) drawPhysicalStar(this.context, this.model, point, radius, timeSeconds);

    if (this.labelsVisible) {
      this.context.fillStyle = 'rgba(255,244,215,.86)';
      this.context.font = '600 12px system-ui';
      this.context.textAlign = 'center';
      this.context.fillText(this.model.star.name.toUpperCase(), point.x, point.y + radius + 22);
    }
  }

  private drawOrbits(width: number, height: number): void {
    drawOrbits(this.context, this.model, this.camera, width, height);
  }

  private drawRoute(width: number, height: number, playerPoint: ScreenPoint): void {
    drawRoute(this.context, this.model, this.camera, width, height, playerPoint);
  }

  private drawLocation(location: StarMapLocationView, width: number, height: number): HitArea {
    const point = this.camera.worldToScreen(location.position, width, height);
    const radius =
      mapLocationVisualRadius(location, this.camera.getRelativeZoom()) *
      this.camera.perspectiveScale(location.position);
    const starPoint = this.camera.worldToScreen(this.model.star.position, width, height);
    const light = { x: starPoint.x - point.x, y: starPoint.y - point.y };
    const orientation = this.is3dMode() ? this.camera.getOrientation() : undefined;
    const hit = {
      kind: 'location' as const,
      id: location.id,
      x: point.x,
      y: point.y,
      radius: radius + 12,
    };
    if (this.stellar && !stellarLocationVisible(point, radius, location.name, width, height)) {
      return hit;
    }
    this.stellar?.markLocation();
    if (isLogisticsDepotId(location.id)) {
      drawLogisticsDepotMarker(
        this.context,
        point,
        radius,
        this.displayMode === 'nav',
        orientation
      );
    } else if (this.displayMode === 'nav') this.navRenderer.drawLocation(location, point, radius);
    else if (location.kind === 'asteroid-field') {
      this.spaceBodies.drawAsteroidField(location.id, point.x, point.y, radius, light, orientation);
    } else if (location.kind === 'station') {
      const options = {
        id: location.id,
        type: location.stationType ?? 'utility',
        point,
        radius,
        light: orientation
          ? {
              x: this.model.star.position.x - location.position.x,
              y: this.model.star.position.y - location.position.y,
            }
          : light,
      };
      drawStarMapStation(this.context, this.stations, this.stellar, options, orientation);
    } else if (location.kind === 'wreck') {
      drawStarMapWreckMarker(this.context, point, radius, orientation);
    } else this.drawPlanet(location, point, radius, light, width, height);
    drawSectorEventMarker(this.context, location.id, point, radius, this.model.worldEvents);
    const cargoRating = this.cargoOverlay.get(location.id);
    if (cargoRating) drawCargoMarketMarker(this.context, point, radius, cargoRating);
    if (location.isSelected || location.isCurrent) {
      this.context.strokeStyle = location.isCurrent ? '#91e5ff' : '#e4c77d';
      this.context.lineWidth = 2;
      this.context.beginPath();
      this.context.arc(point.x, point.y, radius + 9, 0, Math.PI * 2);
      this.context.stroke();
    }
    if (this.labelsVisible && this.shouldDrawLabel(location)) {
      const labelY =
        location.stationType === 'wormhole-generator' && orientation
          ? point.y - radius - 14
          : point.y + radius + 20;
      drawLocationLabel(this.context, this.displayMode, location, point.x, labelY);
    }
    return hit;
  }
  private shouldDrawLabel(location: StarMapLocationView): boolean {
    if (location.isSelected || location.isCurrent || isLogisticsDepotId(location.id)) return true;
    if (location.id.startsWith('salvage-special-') || location.id.startsWith('salvage-distress-')) {
      return true;
    }
    const zoom = this.camera.getRelativeZoom();
    if (location.kind === 'planet') return true;
    if (location.kind === 'station') return zoom >= 0.98;
    if (location.kind === 'moon') return zoom >= 1.18;
    return zoom >= 1.05;
  }

  private drawPlanet(
    location: StarMapLocationView,
    point: WorldPoint,
    radius: number,
    light: WorldPoint,
    width: number,
    height: number
  ): void {
    const ringOrientation = this.is3dMode() ? this.camera.getOrientation() : undefined;
    if (location.ringStyle) {
      this.planetRings.drawBack(location.ringStyle, location.id, point, radius, ringOrientation);
    }
    const drawn = this.stellar?.draw(
      this.context,
      stellarPlanetOptions(
        this.model,
        this.camera,
        location,
        point,
        radius,
        width,
        height,
        performance.now() / 1000
      )
    );
    if (!drawn) {
      this.spaceBodies.drawPlanet({
        id: location.id,
        x: point.x,
        y: point.y,
        radius,
        dangerLevel: location.dangerLevel,
        biome: location.planetBiome ?? 'temperate',
        light,
      });
    }
    if (location.ringStyle) {
      this.planetRings.drawFront(location.ringStyle, point, radius, ringOrientation, location.id);
    }
  }
}

// Backward-compatible name for existing consumers during the renderer migration.
export { StarMapRenderer as TopdownMapRenderer };
