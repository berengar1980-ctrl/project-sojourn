import { npcDepotVisitActive } from '../../core/logistics-depot';
import { advanceDepotWorker } from './npc-local-depot-worker';
import { economyResourceById } from '../../data/economy/economy-resources';
import { salvagedComponentAppraisal } from '../ships/ship-component-service';
import {
  advanceWorkerScan,
  workerCargoFull,
  workerCombatSuspended,
  workerMustExit,
  workerStepSeconds,
  recoverWorkerApproach,
  rejectedWorkerTargets,
  resetWorkerApproach,
  validWorkerApproachRecovery,
} from './npc-worker-primitives';
import type {
  LocalNpcSalvagerState,
  NpcLocalSalvageService,
  NpcLocalSalvageOptions,
} from './npc-local-salvage-types';
import type { ManeuveringShipControls } from '../../core/physical-ship-state';
export type {
  LocalNpcSalvagePhase,
  LocalNpcSalvagerState,
  NpcLocalSalvageService,
  NpcLocalSalvageOptions,
} from './npc-local-salvage-types';
import { salvageStockId } from '../salvage/salvage-stock-id';
import { stabilizeSalvageWorkTarget } from '../salvage/salvage-container-motion';
import { WORK_TARGET_DRIFT_SPEED } from '../local-space/work-target-stabilization';
import { salvageDroneObstacleAsteroids } from '../salvage/salvage-patrol-geometry';
import { solidFieldRockObstacles } from '../local-space/local-asteroid-footprint';
import { moveFieldShip } from '../navigation/field-ship-routing';
import { endTrafficLeg } from '../navigation/field-traffic-priority';
import { trafficRouteBodies } from '../navigation/field-traffic-obstacles';
import { planWorkApproachRoute } from '../local-space/local-space-navigation';
import {
  FIELD_WORK_CLEARANCE,
  workPointFromDirection,
} from '../local-space/local-space-work-geometry';
import { distance } from '../../core/field-geometry';
import { workerGateAvailable } from './npc-local-field-arrivals';
import { FIELD_EXIT_RADIUS, seededLocalGate } from '../../core/local-space-exit';
import type { SectorNpcState } from '../../core/npc-types';
import type { SalvageWreck } from '../../core/salvage-types';
import type { WorldPoint } from '../../core/world-types';
import { shipFlightBounds } from '../../core/ship-flight-physics';
import {
  advanceSalvageWorkStationKeeping,
  salvageWorkInRange,
} from '../salvage/salvage-work-navigation';
import { createSalvageEventController } from '../salvage/salvage-event-service';
import { INSPECTION_SECONDS } from '../salvage/salvage-operation-progress';
import { createSalvageFieldService } from '../salvage/salvage-field-service';
import { ensurePhysicalShipVelocity } from '../../core/physical-ship-state';
import {
  createLocalNpcPhysicalPose,
  localNpcCruiseSpeed,
  localNpcFlightPerformance,
  npcWorkTractor,
  syncLocalNpcWorkerPose,
} from './npc-local-physical-pose';
import { resolveNpcSalvageLocalContacts } from './npc-local-salvage-contacts';
import { getShipDefinition, resolveShipRuntimeSetup } from '../ships';
import { ensureNpcInstalledComponents } from './npc-upgrade-service';
import {
  FLIGHT_SPEED,
  APPROACH_DISTANCE,
  salvageWorkerCycleSeconds,
  hashId,
  cargoUsed,
  eligible,
  wreckRemaining,
  chooseWreck,
  workPoint,
  chooseEventChoice,
  recoveryAmount,
} from './npc-local-salvage-helpers';

function assigned(npc: SectorNpcState, options: NpcLocalSalvageOptions): boolean {
  return options.depotTransfer
    ? npcDepotVisitActive(npc) &&
        npc.locationId === options.locationId &&
        !npc.travel &&
        npc.hullHp > 0 &&
        npc.retiredUntilDay === undefined &&
        !workerCombatSuspended(npc)
    : eligible(npc, options.locationId);
}

class LocalSalvageService implements NpcLocalSalvageService {
  readonly ships: LocalNpcSalvagerState[] = [];
  private readonly byId: Map<string, SectorNpcState>;
  private readonly events: Map<string, ReturnType<typeof createSalvageEventController>>;
  constructor(private readonly options: NpcLocalSalvageOptions) {
    this.byId = new Map(options.salvagers.map((npc) => [npc.id, npc]));
    this.events = new Map(
      options.salvagers.map((npc) => [
        npc.id,
        createSalvageEventController(hashId(options.locationId + ':' + npc.id)),
      ])
    );
    for (const saved of options.initialWorkers ?? []) {
      const npc = this.byId.get(saved.npcId);
      if (!npc || !assigned(npc, options) || npc.shipId !== saved.shipId) continue;
      const ship = structuredClone(saved);
      if (!validWorkerApproachRecovery(ship.workRecovery))
        throw new Error('Invalid saved worker approach recovery');
      ensurePhysicalShipVelocity(ship);
      if (
        ship.targetWreckId &&
        !options.field.wrecks.some((wreck) => wreck.id === ship.targetWreckId)
      ) {
        ship.phase = 'approaching';
        ship.targetWreckId = null;
        ship.salvageActive = false;
        delete ship.routeState;
      }
      this.ships.push(ship);
    }
    this.syncArrivals();
  }
  private beginExit = (ship: LocalNpcSalvagerState): void => {
    ship.phase = 'exiting';
    delete ship.routeState;
    ship.targetWreckId = null;
    delete ship.workRecovery;
    ship.salvageActive = false;
    ship.scanProgress = 0;
    ship.exitPoint = seededLocalGate(
      this.options.field.width,
      this.options.field.height,
      this.options.field.seed
    );
  };
  private syncArrivals = (): void => {
    const { initialPosition, getTrafficObstacles } = this.options;
    const active = new Set(this.ships.map((ship) => ship.npcId));
    for (const npc of this.options.salvagers) {
      if (this.byId.get(npc.id) !== npc) {
        this.byId.set(npc.id, npc);
        this.events.set(
          npc.id,
          createSalvageEventController(hashId(this.options.locationId + ':' + npc.id))
        );
      }
      if (active.has(npc.id) || !assigned(npc, this.options)) continue;
      const entry = seededLocalGate(
        this.options.field.width,
        this.options.field.height,
        this.options.field.seed
      );
      const explicit = initialPosition?.(npc.id);
      if (
        !explicit &&
        !workerGateAvailable(npc.id, npc.shipId, entry, this.ships, getTrafficObstacles)
      )
        continue;
      const speed = explicit || !getTrafficObstacles ? localNpcCruiseSpeed(npc, FLIGHT_SPEED) : 0;
      const worker: LocalNpcSalvagerState = {
        npcId: npc.id,
        name: npc.name,
        shipId: npc.shipId,
        ...createLocalNpcPhysicalPose(explicit ?? entry, 0, speed),
        phase: !this.options.depotTransfer && workerCargoFull(npc) ? 'exiting' : 'entering',
        targetWreckId: null,
        salvageActive: false,
        scanProgress: 0,
        workAccumulator: 0,
        exitPoint: { ...entry },
      };
      ensurePhysicalShipVelocity(worker);
      this.ships.push(worker);
    }
  };
  private assignTarget = (ship: LocalNpcSalvagerState, npc: SectorNpcState): boolean => {
    const occupied = new Set(
      this.ships
        .filter((candidate) => candidate.npcId !== ship.npcId && candidate.targetWreckId)
        .map((candidate) => candidate.targetWreckId as string)
    );
    for (const id of rejectedWorkerTargets(ship)) occupied.add(id);
    for (const wreck of this.options.field.wrecks) {
      if (this.options.canWorkWreck && !this.options.canWorkWreck(npc, wreck)) {
        occupied.add(wreck.id);
      }
    }
    const wreck = chooseWreck(npc, this.options.field, occupied);
    if (!wreck) {
      this.beginExit(ship);
      return false;
    }
    ship.targetWreckId = wreck.id;
    delete ship.routeState;
    endTrafficLeg(ship);
    ship.phase = 'approaching';
    ship.salvageActive = false;
    ship.scanProgress = 0;
    return true;
  };
  private resolveEvent = (
    ship: LocalNpcSalvagerState,
    npc: SectorNpcState,
    wreck: SalvageWreck
  ): void => {
    const controller = this.events.get(npc.id);
    const pending = controller?.inspect(wreck);
    if (!controller || !pending) return;
    const choice = chooseEventChoice(npc, pending.choices);
    if (!choice) return;
    const resolved = controller.resolve(wreck, choice.id);
    if (!resolved) return;
    const result = this.options.onWreckEventResolved?.(wreck, resolved) ?? resolved;
    npc.lastWorkEvent = {
      kind: 'salvage',
      title: result.title,
      choiceId: choice.id,
      risk: choice.risk,
      resultText: result.resultText,
    };
    npc.activityId = 'salvage-event';
    npc.activity = `${result.title} · ${choice.riskLabel}`;
    ship.workAccumulator = -controller.recoverySeconds;
  };
  private recoverComponent = (npc: SectorNpcState, wreck: SalvageWreck): boolean => {
    const component = wreck.component;
    if (!component || wreck.componentStatus !== 'available') return false;
    const stored = npc.salvageComponents ?? [];
    const cargo = stored.reduce(
      (sum, entry) => sum + 8 + 4 * Number(entry.componentId.match(/\\d+/)?.[0] ?? 1),
      0
    );
    if (cargoUsed(npc) + cargo + component.cargoTons > npc.cargoCapacity) return false;
    const ship = getShipDefinition(npc.shipId);
    if (!ship) return false;
    const salvage = createSalvageFieldService({
      field: this.options.field,
      setup: resolveShipRuntimeSetup(ship, { installed: ensureNpcInstalledComponents(npc) })
        .salvage,
      crewSkill: Math.min(90, 32 + npc.successfulRuns * 2),
      collect: () => 0,
      collectComponent: () => {
        stored.push({ type: component.type, componentId: component.componentId });
        npc.salvageComponents = stored;
        return true;
      },
    });
    salvage.inspectWreck(wreck.id);
    const result = salvage.recoverComponent(wreck.id);
    if (result?.outcome !== 'recovered') return false;
    this.options.onRecovered?.(
      npc,
      wreck,
      salvagedComponentAppraisal(component.type, component.componentId).sell
    );
    npc.activityId = 'salvage-component';
    npc.activity = 'Schiffskomponente geborgen';
    return true;
  };
  private recover = (
    ship: LocalNpcSalvagerState,
    npc: SectorNpcState,
    wreck: SalvageWreck
  ): void => {
    const deposit = [...wreck.resources]
      .filter((entry) => entry.remainingAmount > 0)
      .sort((a, b) => b.remainingAmount - a.remainingAmount)[0];
    if (!deposit) {
      if (!this.recoverComponent(npc, wreck) && wreck.componentStatus === 'available') {
        this.beginExit(ship);
      } else {
        this.assignTarget(ship, npc);
      }
      return;
    }
    const requested = Math.min(recoveryAmount(npc, wreck), deposit.remainingAmount);
    const accepted = this.options.recover(
      npc,
      deposit.resourceId,
      requested,
      salvageStockId(this.options.field, wreck)
    );
    if (accepted > 0) {
      deposit.remainingAmount = Math.max(0, deposit.remainingAmount - accepted);
      this.options.onRecovered?.(
        npc,
        wreck,
        accepted * (economyResourceById(deposit.resourceId)?.basePrice ?? 1)
      );
    }

    if (workerMustExit(npc, accepted)) {
      this.beginExit(ship);
    } else if (wreckRemaining(wreck) <= 0) {
      this.recoverComponent(npc, wreck);
      this.assignTarget(ship, npc);
    }
  };
  syncCombatPose = (
    npcId: string,
    position: WorldPoint,
    headingRadians: number,
    velocity: WorldPoint,
    maneuvering?: Partial<ManeuveringShipControls>
  ): void =>
    syncLocalNpcWorkerPose(
      this.ships,
      npcId,
      position,
      headingRadians,
      velocity,
      maneuvering,
      (ship) =>
        Object.assign(ship, {
          phase: 'approaching',
          targetWreckId: null,
          salvageActive: false,
          scanProgress: 0,
        }),
      this.options.field
    );
  private recoverApproach = (
    ship: LocalNpcSalvagerState,
    npc: SectorNpcState,
    wreck: SalvageWreck,
    dt: number,
    point: WorldPoint
  ): boolean => {
    const error = Math.abs(
      distance(ship.position, wreck.position) - wreck.radius - APPROACH_DISTANCE
    );
    return recoverWorkerApproach(
      ship,
      wreck.id,
      error,
      dt,
      false,
      () => {
        const points = planWorkApproachRoute(
          {
            start: ship.position,
            asteroids: [
              ...salvageDroneObstacleAsteroids(this.options.field),
              ...trafficRouteBodies(this.options.getTrafficObstacles?.(npc.id) ?? []),
            ],
            clearance: FIELD_WORK_CLEARANCE,
            width: this.options.field.width,
            height: this.options.field.height,
          },
          wreck.position,
          wreck.radius + APPROACH_DISTANCE,
          ship.position,
          point
        );
        const endpoint = points[points.length - 1];
        if (!endpoint || points.length < 2) return false;
        ship.routeState = { target: { ...endpoint }, points, index: 1 };
        ship.phase = 'approaching';
        ship.salvageActive = false;
        endTrafficLeg(ship);
        return true;
      },
      () => this.assignTarget(ship, npc)
    );
  };

  private advanceApproaching = (
    ship: LocalNpcSalvagerState,
    npc: SectorNpcState,
    dt: number
  ): void => {
    const wreck = this.options.field.wrecks.find((entry) => entry.id === ship.targetWreckId);
    if (!wreck || (wreckRemaining(wreck) <= 0 && wreck.componentStatus !== 'available')) {
      this.assignTarget(ship, npc);
      return;
    }
    const saved = ship.routeState?.target;
    const point = saved
      ? workPointFromDirection(wreck.position, wreck.radius, APPROACH_DISTANCE, {
          x: saved.x - wreck.position.x,
          y: saved.y - wreck.position.y,
        })
      : workPoint(npc.id, wreck);
    if (this.recoverApproach(ship, npc, wreck, dt, point)) return;
    if (
      moveFieldShip(
        ship,
        point,
        localNpcCruiseSpeed(npc, FLIGHT_SPEED),
        dt,
        [
          ...solidFieldRockObstacles(salvageDroneObstacleAsteroids(this.options.field)),
          ...(this.options.getTrafficObstacles?.(npc.id) ?? []),
        ],
        FIELD_WORK_CLEARANCE,
        localNpcFlightPerformance(npc, FLIGHT_SPEED),
        shipFlightBounds(this.options.field.width, this.options.field.height)
      )
    ) {
      ship.phase = 'scanning';
      ship.scanProgress = 0;
    }
    return;
  };
  private advanceScanning = (
    ship: LocalNpcSalvagerState,
    npc: SectorNpcState,
    dt: number
  ): void => {
    const wreck = this.options.field.wrecks.find((entry) => entry.id === ship.targetWreckId);
    if (!wreck) {
      this.beginExit(ship);
      return;
    }
    this.holdAtWorkPoint(ship, npc, wreck, dt);
    if (!salvageWorkInRange(ship.position, wreck)) {
      this.recoverApproach(ship, npc, wreck, dt, workPoint(npc.id, wreck));
      return;
    }
    if (!advanceWorkerScan(ship, dt, INSPECTION_SECONDS)) return;
    wreck.inspected = true;
    wreck.scanLevel = 'analyzed';
    if (this.options.registerWreck && !this.options.registerWreck(npc, wreck)) {
      this.assignTarget(ship, npc);
      return;
    }
    this.resolveEvent(ship, npc, wreck);
    ship.phase = 'salvaging';
    ship.salvageActive = true;
    npc.activityId = 'salvage';
    npc.activity = 'Bergung nach Wrackscan';
    return;
  };
  private advanceSalvaging = (
    ship: LocalNpcSalvagerState,
    npc: SectorNpcState,
    dt: number
  ): void => {
    const wreck = this.options.field.wrecks.find((entry) => entry.id === ship.targetWreckId);
    if (!wreck) {
      this.beginExit(ship);
      return;
    }
    this.holdAtWorkPoint(ship, npc, wreck, dt);
    ship.salvageActive = salvageWorkInRange(ship.position, wreck);
    if (!ship.salvageActive) {
      this.recoverApproach(ship, npc, wreck, dt, workPoint(npc.id, wreck));
      return;
    }
    resetWorkerApproach(ship);
    ship.workAccumulator += dt;
    if (ship.workAccumulator < 0) return;
    const cycleSeconds = salvageWorkerCycleSeconds(npc);
    while (ship.workAccumulator >= cycleSeconds && ship.phase === 'salvaging') {
      ship.workAccumulator -= cycleSeconds;
      this.recover(ship, npc, wreck);
    }
    return;
  };
  private holdAtWorkPoint = (
    ship: LocalNpcSalvagerState,
    npc: SectorNpcState,
    wreck: SalvageWreck,
    dt: number
  ): void => {
    const performance = localNpcFlightPerformance(npc, FLIGHT_SPEED);
    advanceSalvageWorkStationKeeping(
      ship,
      workPointFromDirection(wreck.position, wreck.radius, APPROACH_DISTANCE, {
        x: ship.position.x - wreck.position.x,
        y: ship.position.y - wreck.position.y,
      }),
      wreck.position,
      dt,
      performance,
      shipFlightBounds(this.options.field.width, this.options.field.height),
      wreck.driftVelocity
    );
  };
  tick = (deltaSeconds: number, combatantId?: string, skipPlayer = false): void => {
    const dt = workerStepSeconds(deltaSeconds);
    if (dt <= 0) return;
    this.syncArrivals();

    for (let index = this.ships.length - 1; index >= 0; index -= 1) {
      const ship = this.ships[index]!;
      const npc = this.byId.get(ship.npcId);
      // Keep the combatant under duel authority; do not remove or move it.
      if (ship.npcId === combatantId) continue;
      if (
        !npc ||
        npc.hullHp <= 0 ||
        npc.retiredUntilDay !== undefined ||
        npc.travel ||
        npc.locationId !== this.options.locationId
      ) {
        this.ships.splice(index, 1);
        continue;
      }

      // The native PvP combat actor owns this ship while engaged. Suspend
      // work without moving the salvager or losing its field identity.
      if (workerCombatSuspended(npc)) {
        // The duel pose was mirrored before this tick; preserve its velocity.
        ship.salvageActive = false;
        ship.targetWreckId = null;
        ship.phase = 'approaching';
        delete ship.routeState;
        continue;
      }

      if (
        this.options.depotTransfer
          ? !npcDepotVisitActive(npc)
          : npc.workLocationId !== this.options.locationId || npc.autonomy?.phase !== 'working'
      ) {
        this.ships.splice(index, 1);
        continue;
      }
      if (!this.options.depotTransfer && workerCargoFull(npc) && ship.phase !== 'exiting')
        this.beginExit(ship);

      if (this.advanceWorker(ship, npc, dt)) this.ships.splice(index, 1);
    }

    if (this.options.resolveLocalCollisions !== false)
      this.resolveLocalCollisions(combatantId, skipPlayer);
  };
  private advanceWorker(ship: LocalNpcSalvagerState, npc: SectorNpcState, dt: number): boolean {
    if (this.options.depotTransfer && ship.phase !== 'exiting') {
      advanceDepotWorker(ship, npc, dt, this.options, () => this.beginExit(ship));
      return false;
    }
    if (ship.phase === 'entering') {
      if (!this.assignTarget(ship, npc)) return false;
    }

    const target = this.options.field.wrecks.find((wreck) => wreck.id === ship.targetWreckId);
    if (
      target?.driftVelocity &&
      ship.phase !== 'exiting' &&
      Math.hypot(target.driftVelocity.x, target.driftVelocity.y) > WORK_TARGET_DRIFT_SPEED
    ) {
      stabilizeSalvageWorkTarget(this.options.field, ship, target.id, npcWorkTractor(npc), dt);
    }
    if (ship.phase === 'approaching') {
      this.advanceApproaching(ship, npc, dt);
      return false;
    }

    if (ship.phase === 'scanning') {
      this.advanceScanning(ship, npc, dt);
      return false;
    }

    if (ship.phase === 'salvaging') {
      this.advanceSalvaging(ship, npc, dt);
      return false;
    }

    ship.salvageActive = false;
    if (
      moveFieldShip(
        ship,
        ship.exitPoint,
        localNpcCruiseSpeed(npc, FLIGHT_SPEED),
        dt,
        [
          ...solidFieldRockObstacles(salvageDroneObstacleAsteroids(this.options.field)),
          ...(this.options.getTrafficObstacles?.(npc.id) ?? []),
        ],
        65,
        localNpcFlightPerformance(npc, FLIGHT_SPEED),
        shipFlightBounds(this.options.field.width, this.options.field.height),
        { radius: FIELD_EXIT_RADIUS }
      )
    ) {
      this.options.depart(npc);
      return true;
    }
    return false;
  }
  private resolveLocalCollisions = (combatantId?: string, skipPlayer = false): void =>
    resolveNpcSalvageLocalContacts(this.options, this.ships, this.byId, combatantId, skipPlayer);
}

export function createNpcLocalSalvageService(
  options: NpcLocalSalvageOptions
): NpcLocalSalvageService {
  return new LocalSalvageService(options);
}
