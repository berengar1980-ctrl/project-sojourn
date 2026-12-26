import { drawFieldDust } from '../space/ambient-clouds';
import { drawAmbientSpaceParticles } from '../space/ambient-space-particles';
import { manualCameraTarget } from '../flight/autopilot-control';
import type { CombatAudio } from '../../systems/audio/game-audio-service';
import { drawMissionBeacons } from './salvage-sector-event';
import {
  applyDetailBodyLighting,
  beginDetailLighting,
  drawDetailDarkness,
  endDetailLighting,
  shipDetailLights,
} from '../space/detail-space-lighting';
import { isLogisticsDepotId } from '../../core/logistics-depot';
import { drawFieldHullDamage, type CombatHullParticles } from '../combat/combat-damage-visual';
import type { FleetDisplayPreferences } from '../combat/fleet-display-menu';
import { centerLocalFieldCamera } from '../map/local-field-camera-centering';
import { resizeMapCanvasBackingStore } from '../map/map-canvas-backing-store';
import { FleetNativeCombatRenderer } from '../combat/fleet-native-combat-renderer';
import { pickCombatMapNpcTarget } from '../combat/combat-map-target-picking';
import { pickNearestHitArea } from './salvage-hit-test';
import {
  drawRoundedRoute,
  remainingNavigationRoute,
} from '../local-space/local-space-navigation-route';
import { drawPlayerSalvageWorkEffect } from './salvage-work-effect-renderer';
import { drawSalvageFieldFragments, drawSalvageWreckBody } from './salvage-body-renderer';
import { drawWreckSelection } from './salvage-wreck-selection-renderer';
import { DistressDamageParticles } from './distress-damage-particles';
import { drawDistressRammingShield } from './distress-ramming-shield-effect';
import type {
  SalvageSpaceViewModel,
  SalvageWreckView,
} from '../../features/salvage/salvage-space-view-model';
import { drawDistressScanEffect, drawDistressShipSprite } from './salvage-distress-scan-effect';
import { drawDistressTow } from './distress-tow-renderer';
import { drawTargetDetailScanAtWorld, drawWideAreaScan } from '../local-operations/scan-effects';
import { salvageWorkInRange } from '../../systems/salvage/salvage-work-navigation';
import { drawFieldPlayerThrusters } from '../combat/embedded-combat-thrusters';
import { type ScreenPoint } from '../map/map-camera';
import { PvPMapCamera } from '../combat/pvp-map-camera';
import { ShieldImpactRenderer } from '../ships/shield-impact-renderer';
import { ShipEngineEffectsRenderer } from '../ships/ship-engine-effects-renderer';
import { type ShipScreenGeometry } from '../ships/ship-hardpoint-projector';
import {
  drawFieldShipSprite,
  fieldShipInView,
  projectFieldShipGeometry,
} from '../ships/field-ship-sprite';
import { FieldSceneRenderLifecycle } from '../map/field-scene-render-lifecycle';
import { ShipLightingRenderer } from '../ships/ship-lighting-renderer';
import { ShipManeuverEffectsRenderer } from '../ships/ship-maneuver-effects-renderer';
import { ProceduralSpaceBodyRenderer } from '../space/procedural-space-body-renderer';
import { drawNativeDepotAsteroids } from './logistics-depot-asteroid-renderer';
import { SpaceBackgroundRenderer } from '../space/space-background-renderer';
import { type NpcHitArea, SalvageSceneLayers, type WreckHitArea } from './salvage-scene-layers';
export class SalvageSpaceRenderer extends SalvageSceneLayers {
  protected readonly context: CanvasRenderingContext2D;
  private readonly nativeRocks: ProceduralSpaceBodyRenderer;
  private sharedCombatRenderer: FleetNativeCombatRenderer | null = null;
  private sharedCombatActive = false;
  private readonly lifecycle = new FieldSceneRenderLifecycle(() => this.draw());
  protected readonly camera: PvPMapCamera;
  protected readonly background: SpaceBackgroundRenderer;
  protected readonly engineEffects = new ShipEngineEffectsRenderer();
  protected readonly maneuverEffects = new ShipManeuverEffectsRenderer();
  protected readonly shipLighting = new ShipLightingRenderer();
  protected readonly shieldImpacts = new ShieldImpactRenderer();
  protected readonly shipImage = new Image();
  private readonly hullParticles = new Map<string, CombatHullParticles>();
  protected readonly distressParticles = new DistressDamageParticles();
  protected readonly npcImages = new Map<string, HTMLImageElement>();
  protected model: SalvageSpaceViewModel;
  protected hitAreas: readonly WreckHitArea[] = [];
  protected npcHitAreas: readonly NpcHitArea[] = [];
  protected loadedShipUrl = '';
  protected hasFitted = false;
  private scanLabelsVisible = true;
  setScanLabelsVisible(visible: boolean): void {
    this.scanLabelsVisible = visible;
    this.draw();
  }
  private lastFrameAt = -Infinity;
  constructor(
    private readonly canvas: HTMLCanvasElement,
    model: SalvageSpaceViewModel,
    combatDisplay?: FleetDisplayPreferences,
    private readonly audio?: CombatAudio
  ) {
    super();
    if (combatDisplay) this.combatDisplay = combatDisplay;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Salvage-space canvas context unavailable.');
    this.context = context;
    this.nativeRocks = new ProceduralSpaceBodyRenderer(context);
    this.model = model;
    this.camera = new PvPMapCamera(model.width, model.height);
    this.background = new SpaceBackgroundRenderer(context, model.backgroundSeed);
    this.resize();
  }
  update(model: SalvageSpaceViewModel, combatDisplay = this.combatDisplay): void {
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
          },
          this.camera.combat,
          (width, height, time) => this.drawField(width, height, time),
          this.audio
        );
      } else if (resumedCombat) {
        this.sharedCombatRenderer.beginEncounter(model.combat);
      }
      this.sharedCombatRenderer.updateEncounter(model.combat, model.fleet, this.combatDisplay);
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
    const now = performance.now();
    if (now - this.lastFrameAt >= 33) {
      this.lastFrameAt = now;
      this.draw();
    }
  }
  resize(): void {
    if (this.lifecycle.destroyed) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const ratio = Math.max(1, Math.min(1.5, window.devicePixelRatio || 1));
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
    this.background.destroy();
    this.nativeRocks.destroy();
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
    this.camera.zoomAt(Math.exp(-deltaY * 0.00135), { x, y }, rect.width, rect.height);
    this.draw();
  }
  worldPointAt(x: number, y: number): ScreenPoint {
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
  pickWreck(x: number, y: number): string | null {
    return pickNearestHitArea(this.hitAreas, x, y);
  }
  protected ensureShipImage(url: string): void {
    if (url === this.loadedShipUrl) return;
    this.loadedShipUrl = url;
    this.shipImage.onload = this.lifecycle.requestRedraw;
    this.shipImage.src = url;
  }
  protected drawField(width: number, height: number, timeSeconds: number): void {
    this.background.draw({
      width,
      height,
      cameraCenter: this.camera.getCenter(),
      cameraZoom: this.camera.getZoom(),
      timeSeconds,
    });
    const center = this.camera.getCenter();
    const zoom = this.camera.getZoom();
    drawAmbientSpaceParticles(this.context, {
      width,
      height,
      offsetX: -center.x * zoom,
      offsetY: -center.y * zoom,
      timeSeconds,
      density: 0.9,
      seed: this.model.backgroundSeed,
    });
    drawDetailDarkness(this.context, width, height);
    drawFieldDust(
      this.context,
      width,
      height,
      this.model.width,
      this.model.height,
      (point) => this.camera.worldToScreen(point, width, height),
      zoom,
      this.model.backgroundSeed,
      timeSeconds,
      0.9
    );
    drawNativeDepotAsteroids(
      this.nativeRocks,
      this.camera,
      this.model,
      width,
      height,
      this.context,
      timeSeconds
    );
    drawSalvageFieldFragments(
      this.context,
      this.camera,
      this.model.sections,
      this.model.debris,
      width,
      height,
      timeSeconds,
      new Set((this.model.combat?.thrownAsteroids ?? []).map((rock) => rock.asteroidId))
    );
    const hitAreas: WreckHitArea[] = [];
    for (const wreck of this.model.wrecks) {
      if (this.model.distressTow && wreck.id.startsWith('event-wreck-')) continue;
      if (wreck.id.startsWith('pod-') && this.model.rescue) {
        continue;
      }
      const hit = this.drawWreck(wreck, width, height);
      if (hit) hitAreas.push(hit);
    }
    drawMissionBeacons(this.context, this.camera, this.model, width, height);
    this.hitAreas = hitAreas;
  }
  protected draw(): void {
    if (this.lifecycle.destroyed || this.sharedCombatActive) return;
    this.drawLocalScene();
  }
  private drawLocalScene(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    if (width <= 0 || height <= 0) return;
    const timeSeconds = performance.now() / 1000;
    const focus = manualCameraTarget(this.canvas.ownerDocument);
    if (focus) this.camera.combat.follow(focus, width, height, this.model.width, this.model.height);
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
    this.npcHitAreas = this.drawNpcShips(width, height, timeSeconds);
    this.distressParticles.drawScene(
      timeSeconds,
      this.model,
      this.camera,
      this.context,
      width,
      height
    );
    this.drawRoute(width, height);
    this.drawExitGate(width, height);
    this.drawLongRangeSalvageScan(width, height, timeSeconds);
    this.drawPlayerScanCone(width, height, timeSeconds);
    this.drawPlayerSalvageEffect(width, height, timeSeconds);
    if (this.model.phase === 'diagnosing') {
      drawDistressScanEffect(
        this.context,
        this.camera,
        this.model,
        (this.model.operationProgress ?? 0) * 3,
        width,
        height
      );
    }
    drawDistressTow(
      this.context,
      this.camera,
      this.model,
      width,
      height,
      geometry,
      this.shipLighting,
      (url) => this.ensureNpcImage(url)
    );
    this.drawShip(geometry, timeSeconds);
    drawFieldDust(
      this.context,
      width,
      height,
      this.model.width,
      this.model.height,
      (point) => this.camera.worldToScreen(point, width, height),
      this.camera.getZoom(),
      this.model.backgroundSeed,
      timeSeconds,
      0.9,
      true
    );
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
  protected drawWreck(wreck: SalvageWreckView, width: number, height: number): WreckHitArea | null {
    const point = this.camera.worldToScreen(wreck.position, width, height);
    const radius = this.camera.scale(wreck.radius);
    const hitRadius = Math.max(19, radius + 10);
    const padding = hitRadius + 30;
    if (
      point.x < -padding ||
      point.y < -padding ||
      point.x > width + padding ||
      point.y > height + padding
    ) {
      return null;
    }
    this.context.save();
    this.context.translate(point.x, point.y);
    this.context.globalAlpha = wreck.depleted ? 0.38 : 0.95;
    applyDetailBodyLighting(this.context, point, radius);
    if (wreck.id.startsWith('event-wreck-salvage-distress-')) {
      this.context.rotate(wreck.rotation);
      const drewShip = drawDistressShipSprite(
        this.context,
        this.model.sectorEvent,
        wreck.id,
        this.camera.scale(1),
        (url) => this.ensureNpcImage(url)
      );
      if (!drewShip) {
        this.context.fillStyle = '#6f858a';
        this.context.fillRect(-radius * 0.8, -radius * 0.24, radius * 1.6, radius * 0.48);
      }
    } else {
      drawSalvageWreckBody(this.context, wreck, radius, performance.now() / 1000);
    }
    this.context.restore();
    this.drawWreckScanCallout(wreck, point, radius);
    drawWreckSelection(this.context, wreck, point, radius);
    return { id: wreck.id, point, radius: hitRadius };
  }
  private drawWreckScanCallout(
    wreck: SalvageWreckView,
    point: { x: number; y: number },
    radius: number
  ): void {
    if (isLogisticsDepotId(wreck.id)) {
      this.context.fillStyle = '#d1e4eb';
      this.context.font = '12px ui-monospace, monospace';
      this.context.fillText(wreck.name.toUpperCase(), point.x + radius + 8, point.y);
      return;
    }
    if (!this.scanLabelsVisible) return;
    if (wreck.scanLevel === 'surveyed' || wreck.scanLevel === 'analyzed') {
      const lines =
        wreck.scanLevel === 'analyzed'
          ? wreck.resources.length > 0
            ? wreck.resources.map(
                (resource) =>
                  resource.name.toUpperCase() + ' · ' + Math.round(resource.remaining) + ' t'
              )
            : ['LEER']
          : ['???'];
      const x = point.x + radius * 0.72;
      const y = point.y - radius * 0.72;
      this.context.save();
      this.context.strokeStyle = wreck.inspected
        ? 'rgba(121,220,237,.82)'
        : 'rgba(139,192,153,.72)';
      this.context.fillStyle = wreck.inspected ? 'rgba(179,235,244,.92)' : 'rgba(168,205,178,.84)';
      this.context.lineWidth = 1;
      this.context.beginPath();
      this.context.moveTo(x, y);
      this.context.lineTo(x + 10, y - 10);
      this.context.lineTo(x + 18, y - 10);
      this.context.stroke();
      this.context.font = '9px ui-monospace, monospace';
      lines.forEach((line, index) => this.context.fillText(line, x + 22, y - 10 + index * 12));
      this.context.restore();
    }
  }
  protected drawLongRangeSalvageScan(width: number, height: number, timeSeconds: number): void {
    const progress = this.model.longRangeScanProgress;
    if (progress === null) return;
    drawWideAreaScan(
      this.context,
      this.camera.worldToScreen(this.model.ship.position, width, height),
      progress,
      timeSeconds,
      width,
      height
    );
  }
  protected drawPlayerScanCone(width: number, height: number, timeSeconds: number): void {
    if (this.model.phase !== 'inspecting') return;
    const wreck = this.model.wrecks.find((entry) => entry.isWorkTarget);
    if (!wreck || !salvageWorkInRange(this.model.ship.position, wreck)) return;
    drawTargetDetailScanAtWorld(
      this.context,
      this.camera,
      wreck.position,
      wreck.radius,
      width,
      height,
      Math.max(0, Math.min(1, this.model.operationProgress ?? 0)),
      timeSeconds
    );
  }
  protected drawPlayerSalvageEffect(width: number, height: number, timeSeconds: number): void {
    drawPlayerSalvageWorkEffect(
      this.context,
      this.camera,
      this.model,
      this.shipGeometry(width, height),
      width,
      height,
      timeSeconds
    );
  }
  protected drawRoute(width: number, height: number): void {
    if (this.model.combat || !this.model.navigationTarget || this.model.navigationRoute.length < 2)
      return;
    const route = remainingNavigationRoute(this.model.navigationRoute, this.model.ship.position);
    if (route.length < 2) return;
    this.context.save();
    this.context.strokeStyle = 'rgba(224, 177, 88, 0.68)';
    this.context.lineWidth = 1.25;
    this.context.setLineDash([6, 6]);
    this.context.beginPath();
    drawRoundedRoute(this.context, route, (entry) =>
      this.camera.worldToScreen(entry, width, height)
    );
    this.context.stroke();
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
    drawDistressRammingShield(
      this.context,
      this.camera,
      this.model,
      this.canvas.clientWidth,
      this.canvas.clientHeight
    );
    this.drawPlayerCombatAnnotations(geometry);
  }
}
