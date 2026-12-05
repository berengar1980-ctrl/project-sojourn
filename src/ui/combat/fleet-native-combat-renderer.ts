import { isSecurityDrone } from '../../core/security-drone';
import { FleetNativeShipSprites } from './fleet-native-ship-sprites';
import { drawCombatAsteroids } from './combat-asteroid-renderer';
import { drawFleetFieldWrecks } from './fleet-field-wreck-renderer';
import {
  paintParallelNativeDuels,
  fleetRenderSources,
  liveFleetCombatView,
  updateParallelNativeImpacts,
  updateParallelAutocannonBursts,
} from './parallel-native-duel-overlay';
import {
  paintNativeProjectile,
  paintNativeAutocannonBursts,
  paintNativeMines,
  paintNativeTractorThrows,
} from './combat-native-weapon-painters';
import {
  DRONE_ROTATION_PERIOD_SECONDS,
  drawDroneShield,
  drawDroneShieldHits,
} from '../local-space/local-security-drone-visual';
import { CombatAsteroidBackdrop } from './combat-asteroid-backdrop';
import type {
  Point,
  AutocannonVisualBurst,
  VisibleCombatImpact,
} from './strategic-combat-renderer-types';
import { drawCombatPlayerMarker } from './combat-ship-detail-renderer';
import type { FleetDisplayPreferences } from './fleet-display-menu';
import { FleetEngagementMarkerPainter } from './fleet-engagement-markers';
import type {
  ParallelNativeDuelSnapshot,
  NativeFleetEngagement,
} from '../../systems/combat/parallel-native-duels';
import { drawCombatRamEffect, ramCameraImpulse } from './combat-ram-effect-renderer';
import { CombatEffectClock, combatEffectSource } from './combat-effect-clock';
import { drawCombatImpactBatch } from './combat-impact-visual-batch';
import { CombatCamera, type CombatCameraPose } from './combat-camera';
import { ProceduralSpaceBodyRenderer } from '../space/procedural-space-body-renderer';
import { drawCombatShipBody } from './combat-ship-detail-renderer';
import { drawCombatEscapeGate } from './combat-escape-gate-renderer';
import { drawCombatBeamVisual } from './combat-beam-visual';
import { clamp01 } from './strategic-combat-renderer-math';
import { drawCombatBackground } from './combat-background-renderer';
import { type CombatHullParticles, drawCombatDamageParticles } from './combat-damage-visual';
import { paintNativeDuelDestruction } from './fleet-native-destruction-visual';
import { CombatFleetWreckEffects, nativeFleetVisibility } from './combat-fleet-wreck-effects';
import { drawCombatGrapple } from './combat-grapple-renderer';
import type {
  CombatBeamSnapshot,
  CombatProjectileSnapshot,
  StrategicCombatSnapshot,
} from '../../systems/combat/strategic-combat-service';
import { getShipDefinition } from '../../systems/ships';
import { drawEmbeddedCombatThrusters } from './embedded-combat-thrusters';
import { projectHardpoint, type ShipScreenGeometry } from '../ships/ship-hardpoint-projector';
import { drawPirateInsignia } from '../ships/pirate-insignia-renderer';
import { ShipLightingRenderer } from '../ships/ship-lighting-renderer';
import { ShieldImpactRenderer } from '../ships/shield-impact-renderer';
import { pickNativeCombatShip } from './fleet-native-ship-picker';
import {
  drawVisibleCombatBeams,
  drawVisibleCombatProjectiles,
} from './fleet-native-combat-weapon-visibility';
import { CinematicDirector } from './cinematic/cinematic-director';
import { CinematicReplay } from './cinematic/cinematic-replay';
import { applyCinematicRotation } from './cinematic/cinematic-controls';
import { collectShips, living } from './cinematic/cinematic-events';
import {
  createCinematicOverlay,
  paintCinematicBars,
  type CinematicOverlay,
} from './cinematic/cinematic-overlay';

export class FleetNativeCombatRenderer {
  private readonly context: CanvasRenderingContext2D;
  private readonly spaceBodies: ProceduralSpaceBodyRenderer;
  private readonly asteroidBackdrop: CombatAsteroidBackdrop;
  private readonly sprites = new FleetNativeShipSprites(() => this.draw());
  private readonly damageParticles = new Map<string, CombatHullParticles>();
  private readonly paintedShips = new Set<string>();
  private readonly fleetWreckEffects = new CombatFleetWreckEffects();
  private hiddenShipIds: ReadonlySet<string> = new Set();
  private hiddenDamageIds: ReadonlySet<string> = new Set();
  private destructionStartedAt: number | null = null;
  private readonly lighting = new ShipLightingRenderer();
  private readonly shieldImpacts = new ShieldImpactRenderer();
  private readonly autocannonBursts = new Map<string, AutocannonVisualBurst>();
  private model: StrategicCombatSnapshot;
  private active = true;
  private parallelDuels: readonly StrategicCombatSnapshot[] = [];
  private supportingFromIndex = Number.POSITIVE_INFINITY;
  private readonly fleetMarkers = new FleetEngagementMarkerPainter();
  private readonly seenImpacts = new Map<string, number>();
  private readonly visibleImpacts = new Map<string, VisibleCombatImpact[]>();
  private effectClock = new CombatEffectClock();
  private readonly cinematic = new CinematicDirector();
  private readonly cinematicReplay = new CinematicReplay();
  private cinematicOverlay: CinematicOverlay | null = null;
  constructor(
    private readonly canvas: HTMLCanvasElement,
    model: StrategicCombatSnapshot,
    private readonly drawCareerActors?: (
      pose: CombatCameraPose,
      width: number,
      height: number,
      timeSeconds: number
    ) => void,
    private readonly camera = new CombatCamera(),
    private readonly drawField?: (width: number, height: number, time: number) => void
  ) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Strategic combat canvas context unavailable.');
    this.context = context;
    this.spaceBodies = new ProceduralSpaceBodyRenderer(context);
    this.asteroidBackdrop = new CombatAsteroidBackdrop(context, model.arena);
    this.model = model;
    this.resize();
  }
  /** Retain sprite and camera resources, but reset transient effects for a new fight. */
  beginEncounter(model: StrategicCombatSnapshot): void {
    this.active = true;
    this.cinematic.stop(this.camera);
    this.cinematicReplay.reset();
    this.cinematicOverlay?.setActive(false);
    this.model = model;
    this.parallelDuels = [];
    this.hiddenShipIds = new Set();
    this.hiddenDamageIds = new Set();
    this.supportingFromIndex = Number.POSITIVE_INFINITY;
    this.seenImpacts.clear();
    this.visibleImpacts.clear();
    this.autocannonBursts.clear();
    this.damageParticles.clear();
    this.fleetWreckEffects.reset();
    this.destructionStartedAt = null;
    this.effectClock = new CombatEffectClock();
  }
  /** Pause native drawing while the normal mining/salvage scene owns the canvas. */
  suspend(): void {
    this.active = false;
    this.cinematic.stop(this.camera);
    this.cinematicReplay.reset();
    this.cinematicOverlay?.dispose();
    this.cinematicOverlay = null;
  }
  updateEncounter(
    model: StrategicCombatSnapshot,
    fleet?: ParallelNativeDuelSnapshot | null,
    display?: FleetDisplayPreferences
  ): void {
    const sources = fleet && fleetRenderSources(model, fleet.duels, fleet.supporters);
    // The player result can be frozen before later fleet wrecks are created.
    const liveArena = fleet?.duels[0]?.arena;
    this.update(
      liveArena
        ? { ...model, arena: { ...model.arena, asteroids: liveArena.asteroids ?? [] } }
        : model,
      sources?.additional,
      sources?.supportingFromIndex,
      fleet?.escapedShipIds,
      fleet?.engagements,
      display,
      fleet?.elapsedSeconds
    );
  }
  update(
    model: StrategicCombatSnapshot,
    parallelDuels: readonly StrategicCombatSnapshot[] = [],
    supportingFromIndex = Number.POSITIVE_INFINITY,
    departedIds: readonly string[] = [],
    engagements: readonly NativeFleetEngagement[] = [],
    display?: FleetDisplayPreferences,
    fleetElapsed?: number
  ): void {
    this.markedPlayerId = display?.playerMarker ? model.attacker.id : null;
    model = liveFleetCombatView(model, parallelDuels);
    this.parallelDuels = parallelDuels;
    this.supportingFromIndex = supportingFromIndex;
    const visibility = nativeFleetVisibility(model, parallelDuels, departedIds);
    this.hiddenShipIds = visibility.escaped;
    this.hiddenDamageIds = visibility.damageHidden;
    const visibleDuels = [model, ...parallelDuels];
    if (display) this.fleetMarkers.update(visibleDuels, engagements, visibility.escaped, display);
    if (model.winner !== null && this.model.winner === null)
      this.destructionStartedAt = performance.now() / 1000;
    if (model.winner === null) this.destructionStartedAt = null;
    const sharedElapsed =
      fleetElapsed ??
      Math.max(model.elapsedSeconds, ...parallelDuels.map((duel) => duel.elapsedSeconds));
    const allFinished =
      model.winner !== null && parallelDuels.every((duel) => duel.winner !== null);
    this.effectClock.update(sharedElapsed, allFinished, performance.now() / 1000);
    updateParallelAutocannonBursts([model, ...parallelDuels], this.autocannonBursts, sharedElapsed);
    updateParallelNativeImpacts(
      visibleDuels,
      sharedElapsed,
      this.effectClock.elapsed(performance.now() / 1000),
      this.seenImpacts,
      this.visibleImpacts
    );
    this.model = model;
    this.updateCinematicControls();
    this.draw();
  }
  private updateCinematicControls(): void {
    if (!this.active) return;
    this.cinematicOverlay ??= createCinematicOverlay(
      this.canvas,
      () => this.toggleCinematic(),
      (settings) => {
        this.cinematic.configure(settings);
        this.cinematicReplay.reset(this.cinematic.highlight);
      }
    );
    if (!this.cinematic.active) return;
    const ships = collectShips([this.model, ...this.parallelDuels]);
    this.cinematicOverlay?.updateShips(
      [...ships.values()]
        .filter((ship) => living(ship, this.hiddenShipIds))
        .map(({ id, name }) => ({ id, name }))
    );
  }
  private toggleCinematic(): void {
    if (this.cinematic.active) this.cinematic.stop(this.camera);
    else this.cinematic.start(this.camera, performance.now() / 1000);
    this.cinematicReplay.reset();
    this.cinematicOverlay?.setActive(this.cinematic.active);
    this.updateCinematicControls();
    this.draw();
  }
  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    this.canvas.width = Math.round(rect.width * ratio);
    this.canvas.height = Math.round(rect.height * ratio);
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.draw();
  }
  pan(dx: number, dy: number): void {
    if (this.cinematic.active) return;
    this.camera.pan(dx, dy);
    this.draw();
  }
  zoomAt(factor: number, x: number, y: number): void {
    if (this.cinematic.active) return;
    const rect = this.canvas.getBoundingClientRect();
    this.camera.zoomAt(factor, x, y, rect.width, rect.height);
    this.draw();
  }
  pickShip(x: number, y: number): string | null {
    if (this.cinematic.active) return null;
    const rect = this.canvas.getBoundingClientRect();
    const ships = new Map<string, StrategicCombatSnapshot['attacker']>();
    for (const duel of [this.model, ...this.parallelDuels]) {
      ships.set(duel.attacker.id, duel.attacker);
      ships.set(duel.defender.id, duel.defender);
    }
    return pickNativeCombatShip([...ships.values()], this.hiddenShipIds, x, y, (ship) =>
      this.shipGeometry(ship, rect.width, rect.height)
    );
  }
  private screen(point: Point, width: number, height: number): Point {
    return this.camera.project(
      point,
      width,
      height,
      this.model.arena.width,
      this.model.arena.height
    );
  }
  private shipGeometry(
    combatant: StrategicCombatSnapshot['attacker'],
    width: number,
    height: number
  ): ShipScreenGeometry {
    return this.sprites.geometry(combatant, width, height, this.camera, this.model.arena);
  }

  private drawArena(width: number, height: number, timeSeconds: number): void {
    drawCombatBackground(
      this.context,
      width,
      height,
      this.model.attacker.id,
      this.model.defender.id
    );
    this.asteroidBackdrop.draw(width, height, this.camera);
    drawCombatAsteroids(
      this.spaceBodies,
      this.model.arena.asteroids ?? [],
      this.camera.scale(width, height, this.model.arena.width, this.model.arena.height),
      (point) => this.screen(point, width, height),
      this.context,
      timeSeconds
    );
  }
  private draw(): void {
    if (!this.active) return;
    this.paintedShips.clear();
    const rect = this.canvas.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    const timeSeconds = performance.now() / 1000;
    const visualElapsed = this.effectClock.elapsed(timeSeconds);
    this.updateCinematicCamera(width, height, timeSeconds);
    this.context.clearRect(0, 0, width, height);
    const shake = ramCameraImpulse(this.model.attacker, this.model.defender, visualElapsed);
    this.context.save();
    this.context.translate(shake.x, shake.y);
    if (this.cinematic.active)
      applyCinematicRotation(this.context, width, height, this.cinematic.angle);
    if (this.drawField) {
      this.drawField(width, height, timeSeconds);
      drawFleetFieldWrecks(
        this.spaceBodies,
        this.model.arena.asteroids ?? [],
        this.camera.scale(width, height, this.model.arena.width, this.model.arena.height),
        (point) => this.screen(point, width, height),
        this.context,
        timeSeconds
      );
    } else this.drawArena(width, height, timeSeconds);
    paintNativeTractorThrows(
      this.context,
      this.model.winner === null ? this.model.thrownAsteroids : [],
      this.camera.scale(width, height, this.model.arena.width, this.model.arena.height),
      (point) => this.screen(point, width, height),
      timeSeconds
    );
    if (!this.cinematic.active) {
      drawCombatEscapeGate(this.context, this.screen(this.model.exitPoint, width, height));
      this.fleetMarkers.drawLines(this.context, (ship) => this.shipGeometry(ship, width, height));
    }
    this.drawMines(width, height, timeSeconds);
    drawVisibleCombatProjectiles(this.model, false, (shot) =>
      this.drawProjectile(shot, width, height)
    );
    this.drawAutocannonBursts(width, height);
    drawVisibleCombatBeams(this.model, false, (beam) => this.drawBeam(beam, width, height));
    drawCombatGrapple(this.context, this.model, (side) => {
      const combatant = this.model[side];
      const geometry = this.shipGeometry(combatant, width, height);
      const points = getShipDefinition(combatant.shipId)?.sprite.hardpoints;
      const mount = points?.grapplingHooks?.[0];
      return points && mount ? projectHardpoint(mount, points, geometry) : geometry.center;
    });
    if (this.model.winner === null || this.model.attacker.hullHp > 0)
      this.drawShip(this.model.attacker, width, height, timeSeconds, visualElapsed);
    if (this.model.winner === null || this.model.defender.hullHp > 0)
      this.drawShip(this.model.defender, width, height, timeSeconds, visualElapsed);
    drawVisibleCombatProjectiles(this.model, true, (shot) =>
      this.drawProjectile(shot, width, height)
    );
    drawVisibleCombatBeams(this.model, true, (beam) => this.drawBeam(beam, width, height));
    drawCombatImpactBatch(
      this.context,
      this.visibleImpacts.get(combatEffectSource(this.model)) ?? [],
      visualElapsed,
      (point) => this.screen(point, width, height),
      (side) => this.shipGeometry(this.model[side], width, height).height,
      (side) => this.screen(this.model[side].position, width, height),
      (side) => this.model[side]
    );
    this.destructionStartedAt = paintNativeDuelDestruction(
      this.context,
      this.model,
      (ship) => this.shipGeometry(ship, width, height),
      timeSeconds,
      this.destructionStartedAt,
      this.hiddenDamageIds
    );
    this.drawAdditionalDuels(width, height, timeSeconds, visualElapsed);
    this.fleetWreckEffects.draw(
      this.context,
      this.model.arena.asteroids ?? [],
      (point) => this.screen(point, width, height),
      this.camera.scale(width, height, this.model.arena.width, this.model.arena.height),
      timeSeconds,
      width,
      height
    );
    if (!this.cinematic.active)
      this.fleetMarkers.drawBadges(this.context, (ship) => this.shipGeometry(ship, width, height));
    this.drawCareerActors?.(this.camera.pose(), width, height, timeSeconds);
    this.context.restore();
    if (this.cinematic.active) this.drawCinematicFinish(width, height, timeSeconds);
  }
  private updateCinematicCamera(width: number, height: number, now: number): void {
    if (!this.cinematic.active) return;
    this.cinematic.update(
      this.camera,
      [this.model, ...this.parallelDuels],
      this.hiddenShipIds,
      width,
      height,
      now,
      (shipId) => getShipDefinition(shipId)?.nominalLengthMeters ?? 60
    );
  }
  private drawCinematicFinish(width: number, height: number, now: number): void {
    paintCinematicBars(this.context, width, height);
    if (!this.cinematic.replayEnabled) return;
    this.cinematicReplay.draw(
      this.canvas,
      this.context,
      width,
      height,
      now,
      this.cinematic.highlight
    );
  }
  private drawAdditionalDuels(
    width: number,
    height: number,
    timeSeconds: number,
    visualElapsed: number
  ): void {
    paintParallelNativeDuels({
      context: this.context,
      duels: this.parallelDuels,
      supportingFromIndex: this.supportingFromIndex,
      hiddenIds: this.hiddenDamageIds,
      scale: this.camera.scale(width, height, this.model.arena.width, this.model.arena.height),
      project: (point) => this.screen(point, width, height),
      geometry: (ship) => this.shipGeometry(ship, width, height),
      paintShip: (ship) => this.drawShip(ship, width, height, timeSeconds, visualElapsed),
      paintBeam: (beam) => this.drawBeam(beam, width, height),
      paintProjectile: (shot) => this.drawProjectile(shot, width, height),
      visibleImpacts: this.visibleImpacts,
      width,
      height,
      timeSeconds,
      visualElapsed,
    });
  }
  private drawBeam(beam: CombatBeamSnapshot, width: number, height: number): void {
    const start = this.screen(beam.origin, width, height);
    const end = this.screen(beam.end, width, height);
    drawCombatBeamVisual(
      this.context,
      beam,
      start,
      end,
      this.camera.scale(width, height, this.model.arena.width, this.model.arena.height)
    );
  }
  private drawAutocannonBursts(width: number, height: number): void {
    if (this.model.winner !== null && !this.parallelDuels.some((duel) => !duel.winner)) return;
    paintNativeAutocannonBursts(
      this.context,
      this.autocannonBursts.values(),
      (point) => this.screen(point, width, height),
      this.effectClock.elapsed(performance.now() / 1000),
      this.camera.scale(width, height, this.model.arena.width, this.model.arena.height)
    );
  }
  private drawProjectile(
    projectile: CombatProjectileSnapshot,
    width: number,
    height: number
  ): void {
    paintNativeProjectile(
      this.context,
      projectile,
      this.screen(projectile.position, width, height),
      this.screen(projectile.target, width, height),
      this.model.elapsedSeconds,
      this.camera.scale(width, height, this.model.arena.width, this.model.arena.height)
    );
  }
  private drawMines(width: number, height: number, timeSeconds: number): void {
    paintNativeMines(
      this.context,
      this.model.mines,
      (point) => this.screen(point, width, height),
      this.camera.scale(width, height, this.model.arena.width, this.model.arena.height),
      timeSeconds
    );
  }
  private markedPlayerId: string | null = null;

  private drawShip(
    combatant: StrategicCombatSnapshot['attacker'],
    width: number,
    height: number,
    timeSeconds: number,
    visualElapsed: number
  ): void {
    if (combatant.hullHp <= 0 || this.hiddenShipIds.has(combatant.id)) return;
    if (this.paintedShips.has(combatant.id)) return;
    this.paintedShips.add(combatant.id);
    const definition = getShipDefinition(combatant.shipId);
    const isDrone = isSecurityDrone(combatant.id);
    const geometry = this.shipGeometry(combatant, width, height);
    const spriteGeometry = isDrone
      ? { ...geometry, angle: (timeSeconds * Math.PI * 2) / DRONE_ROTATION_PERIOD_SECONDS }
      : geometry;
    const hullRatio = clamp01(combatant.hullHp / Math.max(1, combatant.hullMaxHp));
    const hardpoints = isDrone ? undefined : definition?.sprite.hardpoints;
    if (hardpoints) {
      drawEmbeddedCombatThrusters(
        this.context,
        hardpoints,
        geometry,
        combatant,
        timeSeconds,
        'below'
      );
    }
    drawCombatShipBody(
      this.context,
      spriteGeometry,
      hullRatio,
      this.sprites.image(combatant.shipId, isDrone),
      hardpoints,
      this.lighting
    );
    const image = this.sprites.image(combatant.shipId, isDrone);
    const scale = this.camera.scale(width, height, this.model.arena.width, this.model.arena.height);
    drawCombatDamageParticles(
      this.context,
      combatant,
      spriteGeometry,
      this.damageParticles,
      timeSeconds,
      image,
      hardpoints,
      definition?.nominalLengthMeters ?? 60,
      scale
    );
    if (isDrone) {
      drawDroneShield(
        this.context,
        geometry.center.x,
        geometry.center.y,
        geometry.width * 0.62,
        combatant.shieldHp / Math.max(1, combatant.shieldMaxHp),
        combatant.shieldImpacts.length > 0 ? 0.85 : 0
      );
      drawDroneShieldHits(
        this.context,
        geometry.center.x,
        geometry.center.y,
        geometry.width * 0.62,
        combatant.shieldImpacts
      );
    }
    if (combatant.pirateMark) drawPirateInsignia(this.context, combatant.pirateMark, geometry);
    if (hardpoints) {
      drawEmbeddedCombatThrusters(
        this.context,
        hardpoints,
        geometry,
        combatant,
        timeSeconds,
        'above'
      );
      this.shieldImpacts.draw(this.context, combatant.shieldImpacts, hardpoints, geometry);
    }
    if (this.cinematic.active) {
      drawCombatRamEffect(this.context, combatant, geometry, visualElapsed);
    } else {
      this.fleetMarkers.paintAnnotations(
        this.context,
        combatant,
        geometry,
        hullRatio,
        visualElapsed
      );
    }
    if (!this.cinematic.active && combatant.id === this.markedPlayerId && hullRatio > 0) {
      drawCombatPlayerMarker(this.context, geometry);
    }
  }
}
