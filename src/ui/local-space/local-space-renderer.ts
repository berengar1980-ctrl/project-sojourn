import {
  beginDetailLighting,
  drawDetailDarkness,
  endDetailLighting,
  shipDetailLights,
} from '../space/detail-space-lighting';
import { drawFieldHullDamage, type CombatHullParticles } from '../combat/combat-damage-visual';
import type { FleetDisplayPreferences } from '../combat/fleet-display-menu';
import { isStationedDrone } from '../../systems/npcs/npc-combat-ai';
import { pickNearestHitArea } from '../salvage/salvage-hit-test';
import { drawLocalNpcCombatEffects } from './local-space-npc-combat-effects';
import { drawMiningCombatWrecks, type CombatWreckHitArea } from './local-combat-wreck-renderer';
import { drawSalvageFieldScenery } from '../salvage/salvage-body-renderer';
import { drawLocalNavigationRoute } from './local-space-navigation-route';
import { FleetNativeCombatRenderer } from '../combat/fleet-native-combat-renderer';
import { pickCombatMapNpcTarget } from '../combat/combat-map-target-picking';
import { measurePerformance } from '../../core/performance-diagnostics';
import { resizeMapCanvasBackingStore } from '../map/map-canvas-backing-store';
import type {
  LocalAsteroidView,
  LocalSpaceViewModel,
} from '../../features/local-space/local-space-view-model';
import { drawFieldPlayerThrusters } from '../combat/embedded-combat-thrusters';
import { type ScreenPoint } from '../map/map-camera';
import { centerLocalFieldCamera } from '../map/local-field-camera-centering';
import { PvPMapCamera } from '../combat/pvp-map-camera';
import { drawLocalSpaceExitGate } from '../map/local-space-exit-gate';
import { ShieldImpactRenderer } from '../ships/shield-impact-renderer';
import { ShipEngineEffectsRenderer } from '../ships/ship-engine-effects-renderer';
import { ShipHardpointDebugRenderer } from '../ships/ship-hardpoint-debug-renderer';
import type { ShipScreenGeometry } from '../ships/ship-hardpoint-projector';
import {
  drawFieldShipSprite,
  fieldShipInView,
  projectFieldShipGeometry,
} from '../ships/field-ship-sprite';
import { FieldSceneRenderLifecycle } from '../map/field-scene-render-lifecycle';
import { ShipLightingRenderer } from '../ships/ship-lighting-renderer';
import { ShipManeuverEffectsRenderer } from '../ships/ship-maneuver-effects-renderer';
import { ProceduralSpaceBodyRenderer } from '../space/procedural-space-body-renderer';
import { SpaceBackgroundRenderer } from '../space/space-background-renderer';
import {
  type AsteroidHitArea,
  LocalSpaceSceneLayers,
  type NpcHitArea,
} from './local-space-scene-layers';
import { AsteroidBackdropRenderer } from '../space/asteroid-backdrop-renderer';
import { MiningEffectsRenderer } from './mining-effects-renderer';
import { drawLocalShortRangeScan, drawLocalLongRangeScan } from './local-space-scan-renderer';
export class LocalSpaceRenderer extends LocalSpaceSceneLayers {
  protected readonly context: CanvasRenderingContext2D;
  private sharedCombatRenderer: FleetNativeCombatRenderer | null = null;
  private sharedCombatActive = false;
  private readonly lifecycle = new FieldSceneRenderLifecycle(() => this.draw());
  protected readonly camera: PvPMapCamera;
  protected readonly miningEffects: MiningEffectsRenderer;
  protected readonly engineEffects = new ShipEngineEffectsRenderer();
  protected readonly hardpointDebug = new ShipHardpointDebugRenderer();
  protected readonly maneuverEffects = new ShipManeuverEffectsRenderer();
  protected readonly shipLighting = new ShipLightingRenderer();
  protected readonly shieldImpacts = new ShieldImpactRenderer();
  protected readonly backgroundRenderer: SpaceBackgroundRenderer;
  protected readonly asteroidBackdrop: AsteroidBackdropRenderer;
  protected readonly spaceBodies: ProceduralSpaceBodyRenderer;
  protected readonly shipImage = new Image();
  private readonly hullParticles = new Map<string, CombatHullParticles>();
  protected readonly npcImages = new Map<string, HTMLImageElement>();
  protected model: LocalSpaceViewModel;
  protected hitAreas: readonly AsteroidHitArea[] = [];
  protected npcHitAreas: readonly NpcHitArea[] = [];
  private combatWreckHitAreas: readonly CombatWreckHitArea[] = [];
  private selectedCombatWreckId: string | null = null;
  protected loadedShipUrl = '';
  protected hasFitted = false;
  protected debugHardpoints = false;
  protected scanLabelsVisible = true;
  constructor(
    private readonly canvas: HTMLCanvasElement,
    model: LocalSpaceViewModel,
    combatDisplay?: FleetDisplayPreferences
  ) {
    super();
    if (combatDisplay) this.combatDisplay = combatDisplay;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Local-space canvas context unavailable.');

    this.context = context;
    this.model = model;
    this.camera = new PvPMapCamera(model.width, model.height);
    this.miningEffects = new MiningEffectsRenderer(context, this.camera);
    this.backgroundRenderer = new SpaceBackgroundRenderer(context, model.backgroundSeed);
    this.asteroidBackdrop = new AsteroidBackdropRenderer(
      context,
      model.backgroundSeed,
      model.width,
      model.height
    );
    this.spaceBodies = new ProceduralSpaceBodyRenderer(context);
    this.resize();
  }
  update(model: LocalSpaceViewModel, combatDisplay = this.combatDisplay): void {
    if (this.lifecycle.destroyed) return;
    this.combatDisplay = combatDisplay;
    this.model = model;
    if (model.combat) {
      const resumedCombat = this.sharedCombatRenderer !== null && !this.sharedCombatActive;
      this.sharedCombatActive = true;
      if (!this.sharedCombatRenderer) {
        this.sharedCombatRenderer = new FleetNativeCombatRenderer(
          this.canvas,
          model.combat,
          (_pose, width, height, timeSeconds) => {
            const battle = this.model.combat;
            if (!battle) return;
            const active = new Set([battle.attacker.id, battle.defender.id]);
            for (const duel of this.model.fleet?.duels ?? []) {
              active.add(duel.attacker.id);
              active.add(duel.defender.id);
            }
            for (const duel of this.model.fleet?.supporters ?? []) active.add(duel.attacker.id);
            this.npcHitAreas = this.drawNpcShips(width, height, timeSeconds, active);
            // Native combat renders the drone at its authoritative hitbox.
            // Never paint a second, potentially stale drone over that fighter.
            if (![...active].some(isStationedDrone)) {
              this.drawUnlistedDrone(width, height, timeSeconds);
            }
            drawLocalNpcCombatEffects(
              this.context,
              this.camera,
              this.model.npcCombats ?? [],
              width,
              height
            );
          },
          this.camera.combat,
          (width, height, time) => this.drawField(width, height, time)
        );
      } else if (resumedCombat) {
        this.sharedCombatRenderer.beginEncounter(model.combat);
      }
      this.sharedCombatRenderer.updateEncounter(model.combat, model.fleet, this.combatDisplay);
      // The native PvP renderer owns combat; career bystanders remain in its scene overlay.
      return;
    }
    if (this.sharedCombatRenderer && this.sharedCombatActive) {
      this.sharedCombatRenderer.suspend();
      this.sharedCombatActive = false;
      this.resize();
    }
    this.sharedCombatActive = false;
    // Retain the same native sprite/asteroid/camera renderer for later contacts.
    // Do not destroy and reload it after every duel or reinforcement.
    this.ensureShipImage(model.ship.spriteUrl);
    this.draw();
  }
  resize(): void {
    if (this.lifecycle.destroyed) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    if (!this.sharedCombatActive)
      resizeMapCanvasBackingStore(this.canvas, this.context, rect.width, rect.height, ratio);

    this.camera.setViewDimensions(rect.width, rect.height);
    if (!this.hasFitted) {
      centerLocalFieldCamera(this.camera, this.model.ship.position, rect.width, rect.height);
      this.hasFitted = true;
    }

    this.ensureShipImage(this.model.ship.spriteUrl);
    if (this.sharedCombatActive && this.sharedCombatRenderer) this.sharedCombatRenderer.resize();
    else this.draw();
  }
  destroy(): void {
    this.lifecycle.destroy();
    this.shipImage.onload = null;
    for (const image of this.npcImages.values()) image.onload = null;
    this.npcImages.clear();
    this.sharedCombatRenderer?.destroy();
    this.sharedCombatRenderer = null;
    this.shipLighting.destroy();
    this.backgroundRenderer.destroy();
    this.asteroidBackdrop.destroy();
    this.spaceBodies.destroy();
    this.hullParticles.clear();
    this.canvas.width = 0;
    this.canvas.height = 0;
  }
  pan(dx: number, dy: number): void {
    if (this.sharedCombatActive && this.sharedCombatRenderer) {
      this.sharedCombatRenderer.pan(dx, dy);
      return;
    }
    this.camera.pan(dx, dy);
    this.draw();
  }
  zoomAt(deltaY: number, x: number, y: number): void {
    if (this.sharedCombatActive && this.sharedCombatRenderer) {
      this.sharedCombatRenderer.zoomAt(Math.exp(-deltaY * 0.00135), x, y);
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    const factor = Math.exp(-deltaY * 0.00135);
    this.camera.zoomAt(factor, { x, y }, rect.width, rect.height);
    this.draw();
  }
  toggleHardpointDebug(): void {
    this.debugHardpoints = !this.debugHardpoints;
    this.draw();
  }
  setScanLabelsVisible(visible: boolean): void {
    this.scanLabelsVisible = visible;
    this.draw();
  }
  worldPointAt(x: number, y: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return this.camera.screenToWorld({ x, y }, rect.width, rect.height);
  }
  pickNpc(x: number, y: number): string | null {
    return pickCombatMapNpcTarget(
      this.sharedCombatActive ? this.sharedCombatRenderer : null,
      this.model.combat?.attacker.id ?? null,
      x,
      y,
      () => pickNearestHitArea(this.npcHitAreas, x, y)
    );
  }
  pickAsteroid(x: number, y: number): string | null {
    return pickNearestHitArea(this.hitAreas, x, y);
  }
  pickCombatWreck(x: number, y: number): string | null {
    return pickNearestHitArea(this.combatWreckHitAreas, x, y);
  }
  selectCombatWreck(id: string | null): void {
    this.selectedCombatWreckId = id;
    this.draw();
  }
  protected ensureShipImage(url: string): void {
    if (this.loadedShipUrl === url) return;
    this.loadedShipUrl = url;
    this.shipImage.onload = this.lifecycle.requestRedraw;
    this.shipImage.src = url;
  }
  protected drawField(width: number, height: number, timeSeconds: number): void {
    measurePerformance('canvas.local.background', () =>
      this.backgroundRenderer.draw({
        width,
        height,
        cameraCenter: this.camera.getCenter(),
        cameraZoom: this.camera.getZoom(),
        timeSeconds,
      })
    );
    measurePerformance('canvas.local.backdrop', () =>
      this.asteroidBackdrop.draw({
        width,
        height,
        cameraCenter: this.camera.getCenter(),
        cameraZoom: this.camera.getZoom(),
      })
    );
    drawDetailDarkness(this.context, width, height);
    this.hitAreas = measurePerformance('canvas.local.asteroids', () => {
      const areas: AsteroidHitArea[] = [];
      for (const asteroid of this.model.asteroids) {
        const hit = this.drawAsteroid(asteroid, width, height);
        if (hit && asteroid.kind === 'resource') areas.push(hit);
      }
      return areas;
    });

    if (this.model.salvageScenery)
      drawSalvageFieldScenery(
        this.context,
        this.camera,
        this.model.salvageScenery,
        width,
        height,
        timeSeconds
      );
    this.combatWreckHitAreas = drawMiningCombatWrecks(
      this.context,
      this.camera,
      this.model.combatWrecks ?? [],
      width,
      height,
      this.selectedCombatWreckId
    );
  }
  protected draw(): void {
    if (this.lifecycle.destroyed || this.sharedCombatActive) return;
    measurePerformance('canvas.local.draw', () => this.drawFrame());
  }

  private drawFrame(): void {
    const rect = this.canvas.getBoundingClientRect();
    const { width, height } = rect;
    if (width <= 0 || height <= 0) return;
    const timeSeconds = performance.now() / 1000;
    const geometry = this.shipGeometry(width, height);
    beginDetailLighting(this.context, () => [
      ...shipDetailLights(geometry, this.model.ship.spriteUrl, this.model.ship.hardpoints),
      ...this.model.npcShips
        .filter((npc) => fieldShipInView(this.camera, npc, width, height))
        .slice(0, 8)
        .flatMap((npc) => {
          const image = this.ensureNpcImage(npc.spriteUrl);
          const npcGeometry = projectFieldShipGeometry(this.camera, npc, image, width, height);
          return shipDetailLights(npcGeometry, npc.spriteUrl, npc.hardpoints);
        }),
    ]);

    this.drawField(width, height, timeSeconds);
    this.npcHitAreas = measurePerformance('canvas.local.npc-ships', () =>
      this.drawNpcShips(width, height, timeSeconds)
    );
    drawLocalNpcCombatEffects(
      this.context,
      this.camera,
      this.model.npcCombats ?? [],
      width,
      height
    );
    this.drawUnlistedDrone(width, height, timeSeconds);
    this.drawChunks(width, height);
    this.drawNavigationRoute(width, height);
    drawLocalSpaceExitGate(
      this.context,
      this.camera,
      width,
      height,
      this.model.width,
      this.model.height,
      this.model.backgroundSeed
    );
    drawLocalLongRangeScan(this.context, this.camera, this.model, width, height, timeSeconds);
    drawLocalShortRangeScan(this.context, this.camera, this.model, width, height, timeSeconds);
    this.miningEffects.drawTractorFields(this.model, geometry, width, height, timeSeconds, 'below');
    this.miningEffects.drawMining(this.model, geometry, width, height, timeSeconds, 'below');
    measurePerformance('canvas.local.player-ship', () => this.drawShip(geometry, timeSeconds));
    this.miningEffects.drawMining(this.model, geometry, width, height, timeSeconds, 'above');
    this.miningEffects.drawTractorFields(this.model, geometry, width, height, timeSeconds, 'above');
    if (this.debugHardpoints) {
      this.hardpointDebug.draw(this.context, this.model.ship.hardpoints, geometry);
    }
    endDetailLighting(this.context);
  }
  protected ensureNpcImage(url: string): HTMLImageElement {
    const existing = this.npcImages.get(url);
    if (existing) return existing;
    const image = new Image();
    image.onload = this.lifecycle.requestRedraw;
    image.src = url;
    this.npcImages.set(url, image);
    return image;
  }
  protected drawAsteroid(
    asteroid: LocalAsteroidView,
    width: number,
    height: number
  ): AsteroidHitArea | null {
    const point = this.camera.worldToScreen(asteroid.position, width, height);
    const minimumRadius = asteroid.kind === 'debris' ? 2 : 10;
    const radius = Math.max(minimumRadius, this.camera.scale(asteroid.radius));
    const cullPadding = radius + 20;
    if (
      point.x < -cullPadding ||
      point.y < -cullPadding ||
      point.x > width + cullPadding ||
      point.y > height + cullPadding
    ) {
      return null;
    }

    this.spaceBodies.drawAsteroid({
      id: asteroid.id,
      x: point.x,
      y: point.y,
      radius,
      rotation: asteroid.rotation,
      kind: asteroid.kind,
      light: { x: -0.72, y: -0.56 },
    });

    if (asteroid.claimOwnerId) {
      const blink = 0.55 + 0.45 * Math.sin(performance.now() / 360);
      this.context.save();
      this.context.fillStyle =
        asteroid.claimOwnerId === 'player'
          ? 'rgba(118, 225, 168, ' + blink + ')'
          : 'rgba(242, 195, 101, ' + blink + ')';
      this.context.beginPath();
      this.context.arc(point.x + radius + 6, point.y - radius - 6, 3.5, 0, Math.PI * 2);
      this.context.fill();
      this.context.restore();
    }

    if (asteroid.kind === 'resource') {
      this.drawScanMarker(asteroid, point, radius);
      this.drawScanCallout(asteroid, point, radius);
    }

    if (
      asteroid.kind === 'resource' &&
      (asteroid.isSelected || asteroid.isMiningTarget || asteroid.isScanTarget)
    ) {
      this.context.strokeStyle =
        asteroid.isMiningTarget || asteroid.isScanTarget ? '#67d1e8' : '#dfc173';
      this.context.lineWidth = 1.7;
      this.context.beginPath();
      this.context.arc(point.x, point.y, radius + 8, 0, Math.PI * 2);
      this.context.stroke();
    }

    return { id: asteroid.id, point, radius: radius + 10 };
  }
  protected drawScanMarker(asteroid: LocalAsteroidView, point: ScreenPoint, radius: number): void {
    if (asteroid.scanLevel === 'unscanned') return;

    this.context.save();
    this.context.setLineDash(asteroid.scanLevel === 'surveyed' ? [3, 4] : []);
    this.context.lineWidth = asteroid.scanLevel === 'analyzed' ? 1.8 : 1.2;

    if (asteroid.surveyResult === 'empty') {
      this.context.strokeStyle = 'rgba(126, 137, 145, .72)';
    } else if (asteroid.scanLevel === 'analyzed') {
      this.context.strokeStyle = 'rgba(103, 209, 232, .9)';
    } else {
      this.context.strokeStyle = 'rgba(126, 220, 151, .82)';
    }

    this.context.beginPath();
    this.context.arc(point.x, point.y, radius + 4, 0, Math.PI * 2);
    this.context.stroke();
    this.context.restore();
  }
  protected scanCalloutLines(asteroid: LocalAsteroidView): readonly string[] {
    if (asteroid.surveyResult === 'empty') return ['LEER'];
    if (asteroid.scanLevel === 'unscanned') {
      return asteroid.deposits
        .filter((deposit) => deposit.resourceName !== null)
        .map((deposit) => deposit.resourceName!.toUpperCase());
    }
    if (asteroid.scanLevel === 'surveyed') {
      return asteroid.deposits.map((deposit) => deposit.resourceName?.toUpperCase() ?? '???');
    }

    return asteroid.deposits.map((deposit) => {
      const name = deposit.resourceName?.toUpperCase() ?? '???';
      const amount = Math.round(deposit.estimatedAmount ?? 0);
      return name + ' · ~' + amount;
    });
  }
  protected drawScanCallout(asteroid: LocalAsteroidView, point: ScreenPoint, radius: number): void {
    if (!this.scanLabelsVisible) return;
    const lines = this.scanCalloutLines(asteroid);
    if (lines.length === 0) return;

    const startX = point.x + radius * 0.72;
    const startY = point.y - radius * 0.72;
    const bendX = startX + 10;
    const bendY = startY - 10;
    const endX = bendX + 8;

    this.context.save();
    this.context.strokeStyle =
      asteroid.scanLevel === 'analyzed' ? 'rgba(121, 220, 237, .82)' : 'rgba(139, 192, 153, .72)';
    this.context.fillStyle =
      asteroid.scanLevel === 'analyzed' ? 'rgba(179, 235, 244, .92)' : 'rgba(168, 205, 178, .84)';
    this.context.lineWidth = 1;
    this.context.beginPath();
    this.context.moveTo(startX, startY);
    this.context.lineTo(bendX, bendY);
    this.context.lineTo(endX, bendY);
    this.context.stroke();
    this.context.font = '9px ui-monospace, SFMono-Regular, Consolas, monospace';
    this.context.textBaseline = 'middle';
    lines.forEach((line, index) => {
      this.context.fillText(line, endX + 4, bendY + index * 12);
    });
    this.context.restore();
  }
  protected shipGeometry(width: number, height: number): ShipScreenGeometry {
    return projectFieldShipGeometry(this.camera, this.model.ship, this.shipImage, width, height);
  }
  protected drawShip(geometry: ShipScreenGeometry, timeSeconds: number): void {
    const source = this.model.ship.hardpoints;
    const drawThrusters = (layer: 'below' | 'above'): void =>
      drawFieldPlayerThrusters(
        this.context,
        source,
        geometry,
        this.model.ship,
        this.model.combat?.attacker ?? null,
        timeSeconds,
        layer,
        this.engineEffects,
        this.maneuverEffects
      );
    drawThrusters('below');
    drawFieldShipSprite(this.context, this.shipLighting, this.shipImage, source, geometry);
    drawFieldHullDamage(
      this.context,
      this.model.ship,
      geometry,
      this.hullParticles,
      timeSeconds,
      this.shipImage,
      source
    );
    drawThrusters('above');

    this.shieldImpacts.draw(
      this.context,
      [...this.model.shieldImpacts, ...(this.model.combat?.attacker.shieldImpacts ?? [])],
      source,
      geometry
    );
    this.drawPlayerCombatAnnotations(geometry);
  }
  protected drawNavigationRoute(width: number, height: number): void {
    drawLocalNavigationRoute(this.context, this.camera, this.model, width, height);
  }
}
