import type { HullCondition } from '../../core/hull-scars';
import { boundedSimulationStep, LOCAL_PHYSICS_STEP_SECONDS } from '../../core/simulation-step';
import type {
  LocalAsteroid,
  LocalSpaceInstance,
  LocalSpaceSnapshot,
  MiningEventResolution,
  MiningImpact,
  MiningPhase,
  MiningResourceSelection,
} from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import { syncShipManeuvering, type ManeuveringShipControls } from '../../core/physical-ship-state';
import { shipFlightBounds } from '../../core/ship-flight-physics';
import { InertialNavigationRuntime } from '../navigation/inertial-navigation-runtime';
import { fieldTrafficObstacles } from '../navigation/field-traffic-obstacles';
import { solidFieldRockObstacles } from './local-asteroid-footprint';
import {
  createShieldWorldGeometry,
  type ShieldWorldGeometry,
  type ShieldCollisionImpact,
} from './local-space-collision';
import { faceAutopilotTarget, resetAutopilotMotion } from './local-space-autopilot';
import { stabilizeMiningTarget } from './work-target-stabilization';
import { advanceFieldBodies } from './field-body-runtime';
import { calculateMiningImpact } from './mining-impact';
import {
  localShipVelocity,
  ensureLocalShipPhysicalState,
  setLocalShipVelocity,
} from './local-space-ship-velocity';
import { hasMineableDeposits } from './mining-chunk-service';
import { advanceFieldMiningFormation } from './local-space-mining-formation';
import { selectedAsteroid } from './local-space-scanning';
import {
  createIdleStationKeepingState,
  resetIdleStationKeeping,
  type IdleStationKeepingState,
} from './local-space-station-keeping';
import type { LocalSpaceService } from './local-space-api';
import { createMiningEventController } from './mining-event-service';
import { MiningResourceRuntime } from './mining-resource-runtime';
import type { PointRoutePlanningOptions, RoutePlanningOptions } from './local-space-navigation';
import {
  pointWreckAwareRouteOptions,
  selectedWreckAwareRouteOptions,
} from './local-space-wreck-navigation';
import { LocalSpaceAutopilotHazards } from './local-space-autopilot-hazards';
import { applyFieldShipContacts } from './local-space-wreck-contacts';
import { LocalSpaceScanClock } from './local-space-scan-clock';
import type { LocalSpaceServiceOptions } from './local-space-options';
import { createLocalSpaceShipSystems } from './local-space-ship-systems';

class LocalSpaceRuntime implements LocalSpaceService {
  private readonly instance: LocalSpaceInstance;
  private readonly approachSpeed: number;
  private readonly turnRateMultiplier: number;
  private readonly shield: ShieldWorldGeometry;
  private readonly miningEnabled: boolean;
  private readonly miningCycleSeconds: number;
  private readonly shipSystems: ReturnType<typeof createLocalSpaceShipSystems>;
  private readonly miningEvents: ReturnType<typeof createMiningEventController>;
  private readonly miningResources: MiningResourceRuntime;
  private readonly hazards: LocalSpaceAutopilotHazards;
  readonly scanClock: LocalSpaceScanClock;
  private selectedAsteroidId: string | null = null;
  private miningTargetId: string | null = null;
  private scanTargetId: string | null = null;
  private approachPurpose: 'mining' | 'scan' | null = null;
  private miningPhase: MiningPhase = 'idle';
  private approachRoute: readonly WorldPoint[] = [];
  private approachIndex = 0;
  private navigationTarget: WorldPoint | null = null;
  private navigationRoute: readonly WorldPoint[] = [];
  private readonly inertialNavigation = new InertialNavigationRuntime();
  private miningAccumulator = 0;
  private miningHoldOffset: WorldPoint | null = null;
  private stationKeepingPosition: WorldPoint;
  private readonly idleStationKeeping: IdleStationKeepingState;

  constructor(private readonly options: LocalSpaceServiceOptions) {
    this.instance = options.instance;
    ensureLocalShipPhysicalState(this.instance.ship);
    this.scanClock = new LocalSpaceScanClock(
      options.instance,
      options.flightPerformance,
      options.nominalLengthMeters
    );
    this.approachSpeed = options.approachSpeed;
    this.turnRateMultiplier = options.turnRateMultiplier ?? 1;
    this.miningEnabled = options.mining?.enabled ?? true;
    this.miningCycleSeconds = Math.max(0.05, options.mining?.cycleSeconds ?? 0.42);
    this.shipSystems = createLocalSpaceShipSystems(options.systems, options.hardpoints);
    this.miningEvents = createMiningEventController(options.instance.seed);
    this.miningResources = new MiningResourceRuntime(
      options.instance,
      options.hardpoints,
      options.nominalLengthMeters,
      Math.max(0, options.mining?.yieldMultiplier ?? 1),
      options.onMiningChunkCollected
    );
    this.shield = createShieldWorldGeometry(options.hardpoints, options.nominalLengthMeters);
    this.hazards = new LocalSpaceAutopilotHazards(
      this.instance,
      this.shield,
      this.approachSpeed,
      options.hazardCrew ?? { piloting: 0, sensors: 0 },
      options.avoidanceRandom ?? Math.random,
      options.onNavigationNotice ?? (() => {}),
      options.additionalObstacles,
      options.getTrafficObstacles
    );
    this.stationKeepingPosition = { ...options.instance.ship.position };
    this.idleStationKeeping = createIdleStationKeepingState(
      options.instance.seed,
      options.instance.ship
    );
  }

  getShipWorldVelocity(): WorldPoint {
    return localShipVelocity(this.instance.ship);
  }

  getSnapshot(): LocalSpaceSnapshot {
    return {
      instance: this.instance,
      selectedAsteroidId: this.selectedAsteroidId,
      miningTargetId: this.miningTargetId,
      scanTargetId: this.scanTargetId,
      navigationTarget: this.navigationTarget,
      navigationRoute: this.navigationRoute,
      longRangeScanProgress: this.scanClock.longProgress(),
      shortRangeScanProgress: this.scanClock.shortProgress(this.miningPhase === 'scanning'),
      miningPhase: this.miningPhase,
      miningAvailable: this.miningEnabled,
      miningResourceSelection: this.miningResources.selectionFor(this.selectedAsteroidId),
      miningEvent: this.miningEvents.pending,
      miningRecoverySeconds: this.miningEvents.recoverySeconds,
      ...this.shipSystems.snapshot(),
      ...this.miningResources.snapshot(),
      laserActive: this.miningPhase === 'extracting' && !this.miningEvents.extractionPaused,
      miningImpact: this.currentMiningImpact(),
    };
  }
  selectAsteroid(id: string | null): LocalSpaceSnapshot {
    const asteroid = this.findAsteroid(id);
    if (id && (!asteroid || asteroid.kind !== 'resource')) {
      throw new Error('Unknown mineable asteroid: ' + id);
    }
    this.selectedAsteroidId = id;
    return this.getSnapshot();
  }

  setMiningResourceSelection(resourceIds: MiningResourceSelection): LocalSpaceSnapshot {
    if (this.miningEvents.pending) return this.getSnapshot();
    // Retargeting a live mining beam must work between extraction cycles.
    // The mining runtime reads this per-asteroid selection on every new chunk.
    const asteroid = this.findAsteroid(this.selectedAsteroidId ?? this.miningTargetId);
    if (!asteroid || asteroid.scanLevel !== 'analyzed') return this.getSnapshot();
    this.miningResources.setSelection(asteroid, resourceIds);
    return this.getSnapshot();
  }

  getMiningRouteOptions(): RoutePlanningOptions | null {
    return selectedWreckAwareRouteOptions(this.options, this.selectedAsteroidId, this.shield);
  }

  getShortRangeScanRouteOptions(): RoutePlanningOptions | null {
    return this.getMiningRouteOptions();
  }

  getPointRouteOptions(target: WorldPoint): PointRoutePlanningOptions {
    return pointWreckAwareRouteOptions(this.options, target, this.shield);
  }
  cancelNavigation(): LocalSpaceSnapshot {
    this.finishManualNavigation();
    return this.getSnapshot();
  }
  startNavigation(target: WorldPoint, _route: readonly WorldPoint[]): LocalSpaceSnapshot {
    if (this.miningEvents.pending) return this.getSnapshot();
    if (this.miningPhase !== 'idle') this.finishMining();
    this.navigationTarget = {
      x: Math.max(0, Math.min(this.instance.width, target.x)),
      y: Math.max(0, Math.min(this.instance.height, target.y)),
    };
    this.navigationRoute = [];
    this.inertialNavigation.reset();
    this.hazards.reset();
    resetAutopilotMotion(this.instance.ship);
    resetIdleStationKeeping(this.idleStationKeeping, this.instance.ship);
    return this.getSnapshot();
  }
  startLongRangeScan(sensorModifier?: number, crewSkill?: number): LocalSpaceSnapshot {
    if (!this.shipSystems.scanAvailable) return this.getSnapshot();
    this.scanClock.beginLong(
      sensorModifier ?? this.shipSystems.sensorModifier,
      crewSkill ?? this.shipSystems.sensorCrewSkill
    );
    return this.getSnapshot();
  }
  startMining(route: readonly WorldPoint[]): LocalSpaceSnapshot {
    if (!this.miningEnabled || this.miningEvents.pending) return this.getSnapshot();
    const asteroid = this.findAsteroid(this.selectedAsteroidId);
    const selection = this.miningResources.selectionFor(asteroid?.id ?? null);
    if (!asteroid || !hasMineableDeposits(asteroid, selection)) return this.getSnapshot();
    this.miningTargetId = asteroid.id;
    this.scanTargetId = null;
    this.approachPurpose = 'mining';
    this.miningPhase = 'approaching';
    this.prepareApproach(route);
    return this.getSnapshot();
  }

  startShortRangeScan(route: readonly WorldPoint[]): LocalSpaceSnapshot {
    if (!this.shipSystems.scanAvailable || this.miningEvents.pending) return this.getSnapshot();
    const asteroid = this.findAsteroid(this.selectedAsteroidId);
    if (!asteroid) return this.getSnapshot();
    this.scanTargetId = asteroid.id;
    this.miningTargetId = null;
    this.approachPurpose = 'scan';
    this.scanClock.resetShort();
    this.miningPhase = 'approaching';
    this.prepareApproach(route);
    return this.getSnapshot();
  }

  resolveMiningEvent(choiceId: string): MiningEventResolution | null {
    const asteroid = this.findAsteroid(this.miningTargetId);
    if (!asteroid) return null;
    const result = this.miningEvents.resolve(
      asteroid,
      choiceId,
      (fraction) => this.shipSystems.damageHullFraction(fraction),
      this.options.fundMiningBonus
    );
    if (
      result?.aborted ||
      !hasMineableDeposits(asteroid, this.miningResources.selectionFor(asteroid.id))
    ) {
      this.finishMining();
    }
    return result;
  }

  cancelMining(): LocalSpaceSnapshot {
    this.finishMining();
    return this.getSnapshot();
  }

  syncCombatPose(
    position: WorldPoint,
    headingRadians: number,
    velocity: WorldPoint,
    maneuvering?: Partial<ManeuveringShipControls>,
    condition?: HullCondition
  ): LocalSpaceSnapshot {
    this.instance.ship.position = {
      x: Math.max(0, Math.min(this.instance.width, position.x)),
      y: Math.max(0, Math.min(this.instance.height, position.y)),
    };
    this.instance.ship.headingRadians = headingRadians;
    this.stationKeepingPosition = { ...this.instance.ship.position };
    this.navigationTarget = null;
    this.navigationRoute = [];
    this.inertialNavigation.reset();
    this.approachRoute = [];
    this.approachIndex = 0;
    this.miningPhase = 'idle';
    this.miningTargetId = null;
    this.scanTargetId = null;
    this.approachPurpose = null;
    resetIdleStationKeeping(this.idleStationKeeping, this.instance.ship);
    setLocalShipVelocity(this.instance.ship, velocity);
    if (maneuvering) syncShipManeuvering(this.instance.ship, maneuvering);
    if (condition)
      this.shipSystems.syncCombatCondition(
        condition.shieldHp,
        condition.hullHp,
        condition.hullScars
      );
    return this.getSnapshot();
  }

  tickCombatEnvironment(deltaSeconds: number): LocalSpaceSnapshot {
    const clamped = boundedSimulationStep(deltaSeconds, LOCAL_PHYSICS_STEP_SECONDS);
    this.shipSystems.advance(clamped, true);
    this.scanClock.advanceLong(clamped);
    this.miningResources.advanceChunks(this.instance.ship, clamped);
    return this.getSnapshot();
  }

  applyExternalCollision(collision: ShieldCollisionImpact): void {
    this.shipSystems.applyCollision(collision, this.instance.ship);
  }

  tick(deltaSeconds: number, combatOwnsBodies?: boolean): LocalSpaceSnapshot {
    const clamped = boundedSimulationStep(deltaSeconds, LOCAL_PHYSICS_STEP_SECONDS);
    this.shipSystems.advance(clamped);
    this.scanClock.advanceLong(clamped);
    if (!combatOwnsBodies) {
      advanceFieldBodies(
        this.instance.asteroids,
        clamped,
        this.instance.width,
        this.instance.height
      );
    }
    const asteroid = this.findAsteroid(this.activeTargetId());
    const stabilizing = stabilizeMiningTarget(
      this.options,
      asteroid,
      clamped,
      this.miningPhase !== 'idle' && !combatOwnsBodies
    );
    if (!asteroid && this.miningPhase !== 'idle') {
      this.finishMining();
    } else if (this.miningPhase === 'idle' && this.navigationTarget) {
      this.updateManualNavigation(clamped);
    } else if (this.miningPhase === 'idle') {
      this.scanClock.keepStation(clamped, this.idleStationKeeping, this.stationKeepingPosition);
    } else if (asteroid && this.miningPhase === 'approaching') {
      this.updateApproach(clamped, asteroid);
    } else if (asteroid && this.miningPhase === 'scanning') {
      const complete = this.scanClock.advanceWorkShort(
        clamped,
        asteroid,
        this.idleStationKeeping,
        this.stationKeepingPosition,
        stabilizing,
        this.miningHoldOffset,
        this.shield.radiusX
      );
      if (complete) this.finishMining();
    } else if (asteroid && this.miningPhase === 'extracting') {
      this.updateMining(clamped, asteroid);
    }
    applyFieldShipContacts(
      this.shipSystems,
      this.instance.ship,
      this.instance.ship.velocity,
      this.instance.asteroids,
      this.options.additionalObstacles?.() ?? [],
      this.shield,
      this.options.nominalLengthMeters,
      this.options.onAdditionalObstacleContact,
      () => {
        this.hazards.noteSolidContact();
        this.inertialNavigation.reset();
      }
    );
    this.miningResources.advanceChunks(this.instance.ship, clamped);
    return this.getSnapshot();
  }
  private prepareApproach(route: readonly WorldPoint[]): void {
    this.finishManualNavigation();
    this.miningAccumulator = 0;
    resetAutopilotMotion(this.instance.ship);
    this.miningHoldOffset = null;
    this.approachRoute = route;
    this.hazards.reset();
    this.approachIndex = this.approachRoute.length > 1 ? 1 : 0;
  }
  private activeTargetId(): string | null {
    return this.approachPurpose === 'scan' ? this.scanTargetId : this.miningTargetId;
  }
  private findAsteroid(id: string | null): LocalAsteroid | null {
    return selectedAsteroid(this.instance, id);
  }
  private currentMiningImpact(): MiningImpact | null {
    if (this.miningPhase !== 'extracting' || this.miningEvents.extractionPaused) return null;
    const asteroid = this.findAsteroid(this.miningTargetId);
    if (!asteroid) return null;
    const { hardpoints, nominalLengthMeters } = this.options;
    return calculateMiningImpact(this.instance.ship, asteroid, hardpoints, nominalLengthMeters);
  }
  private finishMining(): void {
    this.inertialNavigation.reset();
    this.miningPhase = 'idle';
    this.miningTargetId = null;
    this.scanTargetId = null;
    this.approachPurpose = null;
    this.miningAccumulator = 0;
    this.miningEvents.clear();
    this.scanClock.resetShort();
    this.approachRoute = [];
    this.approachIndex = 0;
    resetAutopilotMotion(this.instance.ship);
    this.miningHoldOffset = null;
    this.stationKeepingPosition = { ...this.instance.ship.position };
    resetIdleStationKeeping(this.idleStationKeeping, this.instance.ship);
  }
  private updateManualNavigation(deltaSeconds: number): void {
    const target = this.navigationTarget;
    if (!target) return;
    const ship = this.instance.ship;
    if (
      Math.hypot(ship.position.x - target.x, ship.position.y - target.y) <= 0.5 &&
      Math.hypot(ship.velocity.x, ship.velocity.y) <= 0.1
    ) {
      this.finishManualNavigation();
      return;
    }
    this.navigationRoute = this.advanceInertial(target, deltaSeconds);
  }

  private advanceInertial(target: WorldPoint, deltaSeconds: number): readonly WorldPoint[] {
    return this.inertialNavigation.advance(
      {
        ship: this.instance.ship,
        target,
        performance: this.options.flightPerformance ?? {
          combatSpeed: this.approachSpeed,
          accelerationMetersPerSecond2: 30,
          turnRateRadiansPerSecond: 1.15 * this.turnRateMultiplier,
        },
        obstacles: [
          ...solidFieldRockObstacles([
            ...this.instance.asteroids,
            ...(this.options.additionalObstacles?.() ?? []),
          ]),
          ...(this.options.getTrafficObstacles?.() ??
            fieldTrafficObstacles(this.instance, 'player')),
        ],
        adaptiveSearch: true,
        preferForwardTravel: true,
        clearance: Math.max(this.shield.radiusX, this.shield.radiusY),
        bounds: shipFlightBounds(this.instance.width, this.instance.height),
      },
      deltaSeconds
    );
  }
  private finishManualNavigation(): void {
    this.navigationTarget = null;
    this.navigationRoute = [];
    this.inertialNavigation.reset();
    resetAutopilotMotion(this.instance.ship);
    this.stationKeepingPosition = { ...this.instance.ship.position };
    resetIdleStationKeeping(this.idleStationKeeping, this.instance.ship);
  }
  private updateApproach(deltaSeconds: number, asteroid: LocalAsteroid): void {
    const reviewed = this.hazards.review(
      deltaSeconds,
      this.approachRoute,
      this.approachIndex,
      asteroid
    );
    this.approachRoute = reviewed.route;
    this.approachIndex = reviewed.index;
    if (this.approachRoute.length && this.approachIndex >= this.approachRoute.length) {
      this.finishApproachFacing(deltaSeconds, asteroid);
      return;
    }
    const target = this.approachRoute.at(-1);
    if (!target) return;
    const ship = this.instance.ship;
    if (
      Math.hypot(ship.position.x - target.x, ship.position.y - target.y) <= 0.5 &&
      Math.hypot(ship.velocity.x, ship.velocity.y) <= 0.1
    ) {
      this.approachIndex = this.approachRoute.length;
      this.inertialNavigation.reset();
      return;
    }
    this.advanceInertial(target, deltaSeconds);
  }
  private finishApproachFacing(deltaSeconds: number, asteroid: LocalAsteroid): void {
    const ship = this.instance.ship;
    const turnRateMultiplier = this.turnRateMultiplier;
    if (
      !faceAutopilotTarget(
        ship,
        asteroid.position,
        deltaSeconds,
        turnRateMultiplier,
        this.options.flightPerformance,
        shipFlightBounds(this.instance.width, this.instance.height)
      )
    )
      return;
    this.miningHoldOffset = {
      x: ship.position.x - asteroid.position.x,
      y: ship.position.y - asteroid.position.y,
    };
    if (this.approachPurpose === 'scan') {
      resetAutopilotMotion(ship);
      this.stationKeepingPosition = { ...ship.position };
      this.scanClock.resetShort();
      this.miningPhase = 'scanning';
      return;
    }
    if (!hasMineableDeposits(asteroid, this.miningResources.selectionFor(asteroid.id))) {
      this.finishMining();
      return;
    }
    this.stationKeepingPosition = { ...ship.position };
    this.miningEvents.begin(asteroid);
    this.miningPhase = 'extracting';
  }
  private updateMining(deltaSeconds: number, asteroid: LocalAsteroid): void {
    advanceFieldMiningFormation(
      this.instance,
      asteroid,
      this.miningHoldOffset,
      this.shield.radiusX,
      deltaSeconds,
      this.options.flightPerformance
    );
    if (this.miningEvents.pauseExtraction(asteroid, deltaSeconds)) return;
    this.miningAccumulator += deltaSeconds;
    const cycleSeconds = this.miningEvents.cycleSeconds(this.miningCycleSeconds);
    const result = this.miningResources.advanceExtraction(
      asteroid,
      this.miningAccumulator,
      cycleSeconds
    );
    this.miningAccumulator = result.remaining;
    if (result.exhausted) this.finishMining();
  }
}

export function createLocalSpaceService(options: LocalSpaceServiceOptions): LocalSpaceService {
  return new LocalSpaceRuntime(options);
}
