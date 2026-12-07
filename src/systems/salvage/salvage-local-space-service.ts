import type { HullCondition } from '../../core/hull-scars';
import type { SalvageLocalSpaceService, SalvageRuntimeOptions } from './salvage-local-space-types';
import type { ManeuveringShipControls } from '../../core/physical-ship-state';
import { shipFlightBounds } from '../../core/ship-flight-physics';
export type { SalvageLocalSpaceService } from './salvage-local-space-types';
import {
  clampPoint,
  createInitialSalvageShip,
  distressDiagnosisInRange,
  findSalvageWreck,
  planSalvageRoute,
  reviewSalvageNavigation,
  SALVAGE_WORK_PHASE,
  salvageCombatReturnRoute,
  salvageApproachInRange,
  salvageTrafficSolids,
  salvageWorkInRange,
  workPoint,
  type SalvageApproachPurpose,
} from './salvage-work-navigation';
import {
  advanceSalvageLocalMotion,
  resetSalvageWorkState,
  resolveSalvageLocalShipContacts,
  syncSalvageCombatState,
} from './salvage-local-motion';
import { resolveSalvageShieldContact } from './salvage-shield-contact';
import { scanMeasurementComplete } from '../scanning/scanner-service';
import { advanceSalvageLongRangeScan } from './salvage-field-scan';
import {
  INSPECTION_SECONDS,
  DISTRESS_DIAGNOSIS_SECONDS,
  advanceSalvageCycleProgress,
  salvageComponentCycleComplete,
} from './salvage-operation-progress';
import { createSalvageLocalSpaceSnapshot } from './salvage-local-space-snapshot';
import { createLocalSpaceShipSystems } from '../local-space/local-space-ship-systems';
import type {
  SalvageLocalPhase,
  SalvageLocalSpaceSnapshot,
  SalvageWreck,
} from '../../core/salvage-types';
import type { LocalShipState } from '../../core/local-space-types';
import type { EconomyResourceId } from '../../core/economy-types';
import type { WorldPoint } from '../../core/world-types';
import { advanceAutopilotRoute, resetAutopilotMotion } from '../local-space/local-space-autopilot';
import { fieldTrafficObstacles } from '../navigation/field-traffic-obstacles';
import { createSalvageEventController, resolveSalvageLocalEvent } from './salvage-event-service';
import { createSalvageFieldService, type SalvageFieldService } from './salvage-field-service';

export { DISTRESS_DIAGNOSIS_SECONDS } from './salvage-operation-progress';

const RESET_SALVAGE_WORK = { preserveWork: false, combatActive: false } as const;

class SalvageLocalSpaceRuntime implements SalvageLocalSpaceService {
  private readonly salvage: SalvageFieldService;
  private readonly events;
  private readonly ship: LocalShipState;
  private readonly collisionShields: ReturnType<typeof createLocalSpaceShipSystems> | null;
  private shipContactCooldown = 0;
  private combatOwnsShip = false;
  private selectedWreckId: string | null = null;
  private longRangeScanElapsed: number | null = null;
  workTargetId: string | null = null;
  phase: SalvageLocalPhase = 'idle';
  activeResourceId: EconomyResourceId | null = null;
  private stripResourceIds: readonly EconomyResourceId[] = [];
  navigationTarget: WorldPoint | null = null;
  navigationRoute: readonly WorldPoint[] = [];
  routeIndex = 0;
  private trafficReviewElapsed = 0;
  elapsed = 0;
  resumeWorkElapsed: number | null = null;
  approachPurpose: SalvageApproachPurpose | null = null;
  private lastRecovery: SalvageLocalSpaceSnapshot['lastRecovery'] = null;
  private recoverySerial = 0;
  private diagnosisSerial = 0;
  private lastComponentRecovery: SalvageLocalSpaceSnapshot['lastComponentRecovery'] = null;
  private componentRecoverySerial = 0;
  private lastEventResolution: SalvageLocalSpaceSnapshot['lastEventResolution'] = null;
  private eventResolutionSerial = 0;

  constructor(private readonly options: SalvageRuntimeOptions) {
    this.salvage = createSalvageFieldService({
      field: options.field,
      setup: options.setup,
      crewSkill: options.crewSkill,
      collect: options.collect,
      ...(options.collectComponent ? { collectComponent: options.collectComponent } : {}),
    });
    this.events = createSalvageEventController(options.field.seed);
    this.collisionShields = options.hardpoints
      ? createLocalSpaceShipSystems(options.systems, options.hardpoints)
      : null;
    this.ship = createInitialSalvageShip(options.field);
  }

  getSnapshot(): SalvageLocalSpaceSnapshot {
    return createSalvageLocalSpaceSnapshot({
      field: this.options.field,
      ship: this.ship,
      ...(this.collisionShields ? { systems: this.collisionShields.snapshot() } : {}),
      selectedWreckId: this.selectedWreckId,
      workTargetId: this.workTargetId,
      navigationTarget: this.navigationTarget,
      navigationRoute: this.navigationRoute,
      phase: this.phase,
      activeResourceId: this.activeResourceId,
      lastRecovery: this.lastRecovery,
      recoverySerial: this.recoverySerial,
      diagnosisSerial: this.diagnosisSerial,
      lastComponentRecovery: this.lastComponentRecovery,
      componentRecoverySerial: this.componentRecoverySerial,
      elapsed: this.elapsed,
      baseCycleSeconds: this.options.setup.cycleSeconds,
      crewSkill: this.options.crewSkill,
      longRangeScanElapsed: this.longRangeScanElapsed,
      componentChance: (wreckId) => this.salvage.componentChance(wreckId),
      salvageEvent: this.events.pending,
      salvageEventRecoverySeconds: this.events.recoverySeconds,
      lastEventResolution: this.lastEventResolution,
      eventResolutionSerial: this.eventResolutionSerial,
      salvageAvailable: this.options.setup.available,
      scanAvailable: this.options.scanAvailable ?? true,
      cargoCapacityTons: this.options.setup.cargoCapacityTons,
    });
  }

  selectWreck(wreckId: string | null): SalvageLocalSpaceSnapshot {
    if (wreckId !== null && !findSalvageWreck(this.options.field, wreckId))
      return this.getSnapshot();
    const diagnosing = this.approachPurpose === 'diagnose' || this.phase === 'diagnosing';
    if (wreckId !== this.workTargetId && diagnosing) this.cancelOperation();
    this.selectedWreckId = wreckId;
    return this.getSnapshot();
  }

  recordShipShieldContact(normal: WorldPoint, overlap: number): void {
    this.shipContactCooldown = resolveSalvageShieldContact(
      this.collisionShields,
      this.ship,
      this.shipContactCooldown,
      normal,
      overlap,
      this.options.shipLengthMeters ?? 80
    );
  }

  startLongRangeScan(): SalvageLocalSpaceSnapshot {
    if (this.options.scanAvailable !== false) this.longRangeScanElapsed ??= 0;
    return this.getSnapshot();
  }

  startNavigation(target: WorldPoint): SalvageLocalSpaceSnapshot {
    const clamped = clampPoint(target, this.options.field.width, this.options.field.height);
    this.workTargetId = null;
    this.activeResourceId = null;
    this.stripResourceIds = [];
    this.approachPurpose = null;
    this.beginRoute(clamped, 'navigating');
    return this.getSnapshot();
  }

  startInspect(wreckId: string): SalvageLocalSpaceSnapshot {
    const wreck = findSalvageWreck(this.options.field, wreckId);
    if (!wreck) return this.getSnapshot();
    this.beginWorkAt(wreck, 'inspect', null, salvageWorkInRange(this.ship.position, wreck));
    return this.getSnapshot();
  }

  startDistressDiagnosis(wreckId: string): SalvageLocalSpaceSnapshot {
    const wreck = findSalvageWreck(this.options.field, wreckId);
    if (
      !wreck?.id.startsWith('event-wreck-salvage-distress-') ||
      wreckId !== this.selectedWreckId ||
      this.phase !== 'idle' ||
      this.events.blocked ||
      this.options.scanAvailable === false
    ) {
      return this.getSnapshot();
    }
    this.beginWorkAt(wreck, 'diagnose', null, distressDiagnosisInRange(this.ship.position, wreck));
    return this.getSnapshot();
  }

  startStrip(
    wreckId: string,
    resourceIds: EconomyResourceId | readonly EconomyResourceId[]
  ): SalvageLocalSpaceSnapshot {
    const wreck = findSalvageWreck(this.options.field, wreckId);
    if (!wreck?.inspected || !this.options.setup.available || this.events.blocked) {
      return this.getSnapshot();
    }
    const selected = new Set(typeof resourceIds === 'string' ? [resourceIds] : resourceIds);
    const available = wreck.resources
      .filter((entry) => entry.remainingAmount > 0 && selected.has(entry.resourceId))
      .map((entry) => entry.resourceId);
    const first = available[0];
    if (first === undefined) return this.getSnapshot();
    this.stripResourceIds = available;
    this.beginWorkAt(wreck, 'strip', first, salvageWorkInRange(this.ship.position, wreck));
    return this.getSnapshot();
  }

  startComponentRecovery(wreckId: string): SalvageLocalSpaceSnapshot {
    const wreck = findSalvageWreck(this.options.field, wreckId);
    if (
      !wreck?.inspected ||
      wreck.componentStatus !== 'available' ||
      this.salvage.componentChance(wreckId) === null ||
      !this.options.setup.available ||
      this.events.blocked
    ) {
      return this.getSnapshot();
    }
    this.beginWorkAt(wreck, 'component', null, salvageWorkInRange(this.ship.position, wreck));
    return this.getSnapshot();
  }

  resolveSalvageEvent(choiceId: string): SalvageLocalSpaceSnapshot['lastEventResolution'] {
    const result = resolveSalvageLocalEvent(
      this.options.field,
      this.events,
      choiceId,
      this.options.onWreckEventResolved
    );
    if (!result) return null;
    this.lastEventResolution = result;
    this.eventResolutionSerial += 1;
    return result;
  }

  cancelOperation(): SalvageLocalSpaceSnapshot {
    this.finishIdle();
    return this.getSnapshot();
  }

  syncCombatPose(
    position: WorldPoint,
    headingRadians: number,
    velocity: WorldPoint,
    maneuvering?: Partial<ManeuveringShipControls>,
    condition?: HullCondition,
    options: { readonly preserveWork: boolean; readonly combatActive: boolean } = RESET_SALVAGE_WORK
  ): SalvageLocalSpaceSnapshot {
    const result = syncSalvageCombatState(
      {
        ship: this.ship,
        field: this.options.field,
        phase: this.phase,
        workTargetId: this.workTargetId,
        navigationTarget: this.navigationTarget,
        combatOwnsShip: this.combatOwnsShip,
      },
      clampPoint(position, this.options.field.width, this.options.field.height),
      headingRadians,
      velocity,
      maneuvering,
      condition,
      options,
      (shieldHp, hullHp) =>
        this.collisionShields?.syncCombatCondition(shieldHp, hullHp, condition?.hullScars)
    );
    this.combatOwnsShip = result.combatOwnsShip;
    if (result.resetWork) this.finishIdle();
    if (result.target) {
      const route = salvageCombatReturnRoute(this.phase, this.elapsed);
      this.approachPurpose = route.purpose ?? this.approachPurpose;
      this.resumeWorkElapsed = route.resumeWorkElapsed ?? null;
      this.beginRoute(result.target, route.phase, this.workTargetId ?? undefined);
    }
    return this.getSnapshot();
  }

  tick(deltaSeconds: number, combatOwnsBodies?: boolean): SalvageLocalSpaceSnapshot {
    let remaining = Math.max(0, Math.min(0.15, deltaSeconds));
    while (remaining > 0.000001) {
      const delta = Math.min(0.05, remaining);
      remaining -= delta;
      this.events.tick(delta);
      this.collisionShields?.advance(delta, this.combatOwnsShip);
      this.shipContactCooldown = Math.max(0, this.shipContactCooldown - delta);
      this.longRangeScanElapsed = advanceSalvageLongRangeScan(
        this.longRangeScanElapsed,
        delta,
        this.options.field,
        this.ship.position,
        this.options.sensorModifier ?? 1,
        this.options.sensorCrewSkill ?? this.options.crewSkill
      );
      advanceSalvageLocalMotion(
        this.options.field,
        this.ship,
        this.phase,
        this.workTargetId,
        delta,
        this.options.flightPerformance,
        combatOwnsBodies === true
      );
      if (this.phase === 'navigating' || this.phase === 'approaching') {
        this.updateRoute(delta);
      } else if (this.phase === 'inspecting') {
        this.updateInspection(delta);
      } else if (this.phase === 'diagnosing') {
        this.updateDiagnosis(delta);
      } else if (this.phase === 'stripping') {
        this.updateStripping(delta);
      } else if (this.phase === 'extracting-component') {
        this.updateComponentRecovery(delta);
      }
      resolveSalvageLocalShipContacts(
        this.options.field,
        this.ship,
        this.options.hardpoints,
        this.options.shipLengthMeters,
        this.collisionShields
      );
    }
    return this.getSnapshot();
  }

  private beginApproach(wreck: SalvageWreck, purpose: SalvageApproachPurpose): void {
    this.approachPurpose = purpose;
    const target = clampPoint(
      workPoint(this.ship, wreck),
      this.options.field.width,
      this.options.field.height
    );
    this.beginRoute(target, 'approaching', wreck.id);
  }

  private beginWorkAt(
    wreck: SalvageWreck,
    purpose: SalvageApproachPurpose,
    resourceId: EconomyResourceId | null,
    inRange: boolean
  ): void {
    this.selectedWreckId = wreck.id;
    this.workTargetId = wreck.id;
    this.activeResourceId = resourceId;
    if (purpose !== 'strip') this.stripResourceIds = [];
    if (!inRange) return this.beginApproach(wreck, purpose);
    this.beginWorkPhase(SALVAGE_WORK_PHASE[purpose]);
  }

  private beginRoute(target: WorldPoint, phase: SalvageLocalPhase, workWreckId?: string): void {
    this.phase = phase;
    this.elapsed = 0;
    this.navigationTarget = target;
    const { field } = this.options;
    this.navigationRoute = planSalvageRoute(
      field,
      this.ship.position,
      target,
      this.options.shipLengthMeters ?? 70,
      workWreckId
    );
    this.routeIndex = 1;
    this.trafficReviewElapsed = 0;
  }

  private reviewTraffic(deltaSeconds: number): void {
    this.trafficReviewElapsed += deltaSeconds;
    if (this.trafficReviewElapsed < 0.65) return;
    this.trafficReviewElapsed = 0;
    const result = reviewSalvageNavigation(
      this.options.field,
      this.ship,
      this.phase,
      this.workTargetId,
      this.navigationRoute,
      this.routeIndex,
      this.options.shipLengthMeters ?? 70,
      this.navigationTarget ?? undefined
    );
    this.navigationTarget = result.target ?? this.navigationTarget;
    this.navigationRoute = result.route;
    this.routeIndex = result.index;
  }

  private updateRoute(deltaSeconds: number): void {
    this.reviewTraffic(deltaSeconds);
    const result = advanceAutopilotRoute(
      this.ship,
      this.navigationRoute,
      this.routeIndex,
      this.options.approachSpeed,
      deltaSeconds,
      true,
      true,
      this.options.turnRateMultiplier ?? 1,
      {
        obstacles: fieldTrafficObstacles(this.options.field, 'player'),
        ...(this.navigationTarget ? { destination: this.navigationTarget } : {}),
        solids: () => salvageTrafficSolids(this.options.field),
        clearance: Math.max(32, (this.options.shipLengthMeters ?? 70) * 0.46),
      },
      this.options.flightPerformance,
      shipFlightBounds(this.options.field.width, this.options.field.height)
    );
    this.routeIndex = result.nextIndex;
    if (!result.completed) return;

    this.navigationRoute = [];
    this.navigationTarget = null;
    if (this.phase === 'navigating') {
      this.finishIdle();
      return;
    }
    const target = findSalvageWreck(this.options.field, this.workTargetId);
    if (
      target &&
      !salvageApproachInRange(this.ship.position, target, this.approachPurpose === 'diagnose')
    ) {
      this.beginApproach(target, this.approachPurpose ?? 'inspect');
      return;
    }
    if (this.approachPurpose) {
      this.beginWorkPhase(SALVAGE_WORK_PHASE[this.approachPurpose], this.resumeWorkElapsed ?? 0);
      this.resumeWorkElapsed = null;
    } else this.finishIdle();
  }

  private beginWorkPhase(
    phase: 'inspecting' | 'diagnosing' | 'stripping' | 'extracting-component',
    elapsed = 0
  ): void {
    this.phase = phase;
    this.elapsed = elapsed;
    this.approachPurpose = null;
    resetAutopilotMotion(this.ship);
  }

  private updateInspection(deltaSeconds: number): void {
    const target = findSalvageWreck(this.options.field, this.workTargetId);
    if (!target) return this.finishIdle();
    if (!salvageWorkInRange(this.ship.position, target)) return;
    this.elapsed += deltaSeconds;
    if (!scanMeasurementComplete(this.elapsed, INSPECTION_SECONDS)) return;
    const wreck = this.salvage.inspectWreck(target.id);
    if (wreck) this.events.inspect(wreck);
    this.finishIdle();
  }

  private updateDiagnosis(deltaSeconds: number): void {
    const target = findSalvageWreck(this.options.field, this.workTargetId);
    if (!target) return this.finishIdle();
    if (!distressDiagnosisInRange(this.ship.position, target)) {
      this.beginApproach(target, 'diagnose');
      return;
    }
    this.elapsed += deltaSeconds;
    if (!scanMeasurementComplete(this.elapsed, DISTRESS_DIAGNOSIS_SECONDS)) return;
    this.diagnosisSerial += 1;
    this.finishIdle();
  }

  private updateStripping(deltaSeconds: number): void {
    const target = findSalvageWreck(this.options.field, this.workTargetId);
    if (!target) return this.finishIdle();
    this.activeResourceId = this.nextStripResource(target);
    if (!this.activeResourceId) return this.finishIdle();
    if (!salvageWorkInRange(this.ship.position, target)) return;
    const cycle = advanceSalvageCycleProgress(
      this.elapsed,
      deltaSeconds,
      this.options.setup.cycleSeconds,
      this.options.crewSkill
    );
    this.elapsed = cycle.elapsed;
    if (!cycle.completed) return;
    if (!this.workTargetId || !this.activeResourceId) return this.finishIdle();
    const result = this.salvage.recoverResource(this.workTargetId, this.activeResourceId);
    if (!result) return this.finishIdle();
    this.lastRecovery = result;
    this.recoverySerial += 1;
    if (result.remaining <= 0 || result.depleted) {
      this.activeResourceId = this.nextStripResource(target);
      if (!this.activeResourceId) this.finishIdle();
    }
  }

  private nextStripResource(wreck: SalvageWreck): EconomyResourceId | null {
    return (
      this.stripResourceIds.find((resourceId) =>
        wreck.resources.some(
          (entry) => entry.resourceId === resourceId && entry.remainingAmount > 0
        )
      ) ?? null
    );
  }

  private updateComponentRecovery(deltaSeconds: number): void {
    const target = findSalvageWreck(this.options.field, this.workTargetId);
    if (!target) return this.finishIdle();
    if (!salvageWorkInRange(this.ship.position, target)) return;
    this.elapsed += deltaSeconds;
    if (
      !salvageComponentCycleComplete(
        this.elapsed,
        this.options.setup.cycleSeconds,
        this.options.crewSkill
      )
    )
      return;
    if (!this.workTargetId) return this.finishIdle();

    const result = this.salvage.recoverComponent(this.workTargetId);
    if (result) {
      this.lastComponentRecovery = result;
      this.componentRecoverySerial += 1;
    }
    this.finishIdle();
  }

  private finishIdle(): void {
    this.stripResourceIds = [];
    resetSalvageWorkState(this, this.ship);
  }
}

export const createSalvageLocalSpaceService = (options: SalvageRuntimeOptions) =>
  new SalvageLocalSpaceRuntime(options);
