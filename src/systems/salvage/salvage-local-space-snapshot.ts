import type { SalvageLocalSpaceSnapshot } from '../../core/salvage-types';
import { scanMeasurementProgress } from '../scanning/scanner-service';
import { salvageOperationProgressForCrew } from './salvage-operation-progress';

type SnapshotSystems = Pick<SalvageLocalSpaceSnapshot, 'shield' | 'hull' | 'shieldImpacts'>;

type SnapshotInput = Omit<
  SalvageLocalSpaceSnapshot,
  'componentRecoveryChances' | 'operationProgress' | 'longRangeScanProgress'
> & {
  readonly systems?: SnapshotSystems;
  readonly elapsed: number;
  readonly baseCycleSeconds: number;
  readonly crewSkill: number;
  readonly longRangeScanElapsed: number | null;
  readonly componentChance: (wreckId: string) => number | null;
};

export function createSalvageLocalSpaceSnapshot(input: SnapshotInput): SalvageLocalSpaceSnapshot {
  return {
    field: input.field,
    ship: input.ship,
    ...(input.systems?.shield ? { shield: input.systems.shield } : {}),
    ...(input.systems?.hull ? { hull: input.systems.hull } : {}),
    shieldImpacts: input.systems?.shieldImpacts ?? [],
    selectedWreckId: input.selectedWreckId,
    workTargetId: input.workTargetId,
    navigationTarget: input.navigationTarget,
    navigationRoute: input.navigationRoute,
    ...(input.navigationRouteIndex === undefined
      ? {}
      : { navigationRouteIndex: input.navigationRouteIndex }),
    phase: input.phase,
    operationProgress: salvageOperationProgressForCrew(
      input.phase,
      input.elapsed,
      input.baseCycleSeconds,
      input.crewSkill
    ),
    longRangeScanProgress:
      input.longRangeScanElapsed === null
        ? null
        : scanMeasurementProgress(input.longRangeScanElapsed),
    activeResourceId: input.activeResourceId,
    lastRecovery: input.lastRecovery,
    recoverySerial: input.recoverySerial,
    diagnosisSerial: input.diagnosisSerial,
    lastComponentRecovery: input.lastComponentRecovery,
    componentRecoverySerial: input.componentRecoverySerial,
    componentRecoveryChances: Object.fromEntries(
      input.field.wrecks
        .map((wreck) => [wreck.id, input.componentChance(wreck.id)] as const)
        .filter((entry): entry is readonly [string, number] => entry[1] !== null)
    ),
    salvageEvent: input.salvageEvent,
    salvageEventRecoverySeconds: input.salvageEventRecoverySeconds,
    lastEventResolution: input.lastEventResolution,
    eventResolutionSerial: input.eventResolutionSerial,
    salvageAvailable: input.salvageAvailable,
    scanAvailable: input.scanAvailable ?? true,
    cargoCapacityTons: input.cargoCapacityTons,
  };
}
