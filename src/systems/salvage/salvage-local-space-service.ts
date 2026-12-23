import { manualFlightInput } from '../navigation/manual-flight-control';
import type { HullCondition } from '../../core/hull-scars';
import type { SalvageLocalSpaceService, SalvageRuntimeOptions } from './salvage-local-space-types';
import type { ManeuveringShipControls } from '../../core/physical-ship-state';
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
  salvageWorkInRange,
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
import { resetAutopilotMotion } from '../local-space/local-space-autopilot';
import { InertialNavigationRuntime } from '../navigation/inertial-navigation-runtime';
import {
  advanceSalvageInertialNavigation,
  advanceSalvageManualFlight,
  salvageNavigationArrived,
  salvageSpeedMatched,
  salvageApproachPoint,
} from './salvage-inertial-navigation';
import { createSalvageEventController, resolveSalvageLocalEvent } from './salvage-event-service';
import {
  createSalvageFieldService,
  SalvageMaterialWork,
  type SalvageFieldService,
} from './salvage-field-service';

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
  private readonly materialWork: SalvageMaterialWork;
  navigationTarget: WorldPoint | null = null;
  navigationRoute: readonly WorldPoint[] = [];
  routeIndex = 0;
  private trafficReviewElapsed = 0;
  private readonly inertialNavigation = new InertialNavigationRuntime();
  elapsed = 0;
  resumeWorkElapsed: number | null = null;
  approachPurpose: SalvageApproachPurpose | null = null;
  private diagnosisSerial = 0;
  private lastComponentRecovery: SalvageLocalSpaceSnapshot['lastComponentRecovery'] = null;
  private componentRecoverySerial = 0;
  private lastEventResolution: SalvageLocalSpaceSnapshot['lastEventResolution'] = null;
  private eventResolutionSerial = 0;
  constructor(private readonly options: SalvageRuntimeOptions) {
    this.salvage = createSalvageFieldService(options);
    this.materialWork = new SalvageMaterialWork(this.salvage, options.setup, options.crewSkill);
    this.events = createSalvageEventController(options.field.seed);
    this.collisionShields = options.hardpoints
      ? createLocalSpaceShipSystems(options.systems, options.hardpoints)
      : null;
    this.ship = createInitialSalvageShip(options.field);
  }
  receiveCrossfire({ shieldHp, hullHp, hullScars }: HullCondition): void {
    this.collisionShields?.syncCombatCondition(shieldHp, hullHp, hullScars);
  }
  getShipState(): LocalShipState {
    return this.ship;
  }
  getShipSystems(): Pick<SalvageLocalSpaceSnapshot, 'shield' | 'hull'> {
    return this.collisionShields?.snapshot() ?? {};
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
      lastRecovery: this.materialWork.lastRecovery,
      recoverySerial: this.materialWork.recoverySerial,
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
    this.materialWork.clear();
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
    const first = this.materialWork.start(wreck, resourceIds);
    if (first === null) return this.getSnapshot();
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
      () => {
        if (condition) this.receiveCrossfire(condition);
      }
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
      const manual = this.combatOwnsShip ? undefined : manualFlightInput(this.ship);
      if (manual && this.phase !== 'idle') this.finishIdle();
      const stabilizing = advanceSalvageLocalMotion(
        this.options.field,
        this.ship,
        this.phase,
        this.workTargetId,
        delta,
        this.options.flightPerformance,
        combatOwnsBodies === true,
        this.combatOwnsShip ? undefined : this.options.workTractor,
        this.options.shipLengthMeters,
        !this.combatOwnsShip && !manual
      );
      if (manual) {
        advanceSalvageManualFlight(this.options, this.ship, manual, delta);
      } else if (this.phase === 'navigating' || this.phase === 'approaching') {
        this.updateRoute(delta);
      } else if (this.phase === 'inspecting' && !stabilizing) {
        this.updateInspection(delta);
      } else if (this.phase === 'diagnosing' && !stabilizing) {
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
    this.beginRoute(salvageApproachPoint(this.options, this.ship, wreck), 'approaching', wreck.id);
  }

  private beginWorkAt(
    wreck: SalvageWreck,
    purpose: SalvageApproachPurpose,
    resourceId: EconomyResourceId | null,
    inRange: boolean
  ): void {
    this.resumeWorkElapsed = null;
    this.selectedWreckId = wreck.id;
    this.workTargetId = wreck.id;
    this.activeResourceId = resourceId;
    if (purpose !== 'strip') this.materialWork.clear();
    if (!inRange || !salvageSpeedMatched(this.ship, wreck)) {
      return this.beginApproach(wreck, purpose);
    }
    this.beginWorkPhase(SALVAGE_WORK_PHASE[purpose]);
  }

  private beginRoute(target: WorldPoint, phase: SalvageLocalPhase, workWreckId?: string): void {
    this.inertialNavigation.reset();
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
    if (result.target) this.inertialNavigation.reset();
    this.navigationTarget = result.target ?? this.navigationTarget;
    this.navigationRoute = result.route;
    this.routeIndex = result.index;
  }

  private updateRoute(deltaSeconds: number): void {
    this.reviewTraffic(deltaSeconds);
    const targetPoint = this.navigationRoute.at(-1) ?? this.navigationTarget;
    if (!targetPoint) return;
    const wreck = findSalvageWreck(this.options.field, this.workTargetId);
    const work = this.phase === 'approaching' ? wreck : null;
    const diagnosing = this.approachPurpose === 'diagnose';
    if (!salvageNavigationArrived(this.ship, targetPoint, work, diagnosing)) {
      advanceSalvageInertialNavigation(
        this.inertialNavigation,
        this.options,
        this.ship,
        targetPoint,
        deltaSeconds,
        work
      );
      return;
    }
    this.inertialNavigation.reset();

    this.navigationRoute = [];
    this.navigationTarget = null;
    if (this.phase === 'navigating') {
      this.finishIdle();
      return;
    }
    if (!wreck) return this.finishIdle();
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
      this.resumeWorkElapsed = this.elapsed;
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
    const step = this.materialWork.advance(
      target,
      this.elapsed,
      salvageWorkInRange(this.ship.position, target) ? deltaSeconds : 0
    );
    this.elapsed = step.elapsed;
    this.activeResourceId = step.activeResourceId;
    if (!step.activeResourceId) this.finishIdle();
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
    this.resumeWorkElapsed = null;
    this.inertialNavigation.reset();
    this.materialWork.clear();
    resetSalvageWorkState(this, this.ship);
  }
}
export const createSalvageLocalSpaceService = (options: SalvageRuntimeOptions) =>
  new SalvageLocalSpaceRuntime(options);
