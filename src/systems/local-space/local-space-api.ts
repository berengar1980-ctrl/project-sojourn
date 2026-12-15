import type { HullCondition } from '../../core/hull-scars';
import type {
  LocalShipState,
  LocalSpaceSnapshot,
  MiningEventResolution,
  MiningResourceSelection,
} from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import type { ManeuveringShipControls } from '../../core/physical-ship-state';
import type { PointRoutePlanningOptions, RoutePlanningOptions } from './local-space-navigation';

import type { ShieldCollisionImpact } from './local-space-collision';
import type { LocalSpaceScanClock } from './local-space-scan-clock';

export interface LocalSpaceService {
  readonly scanClock: LocalSpaceScanClock;
  applyExternalCollision(collision: ShieldCollisionImpact): void;
  getSnapshot(): LocalSpaceSnapshot;
  getShipWorldVelocity(): WorldPoint;
  getShipState?(): LocalShipState;
  selectAsteroid(id: string | null): LocalSpaceSnapshot;
  setMiningResourceSelection(resourceIds: MiningResourceSelection): LocalSpaceSnapshot;
  getMiningRouteOptions(): RoutePlanningOptions | null;
  getShortRangeScanRouteOptions(): RoutePlanningOptions | null;
  getPointRouteOptions(target: WorldPoint): PointRoutePlanningOptions;
  startLongRangeScan(sensorModifier?: number, crewSkill?: number): LocalSpaceSnapshot;
  cancelNavigation(): LocalSpaceSnapshot;
  startNavigation(target: WorldPoint, route: readonly WorldPoint[]): LocalSpaceSnapshot;
  startMining(route: readonly WorldPoint[]): LocalSpaceSnapshot;
  startShortRangeScan(route: readonly WorldPoint[]): LocalSpaceSnapshot;
  resolveMiningEvent(choiceId: string): MiningEventResolution | null;
  cancelMining(): LocalSpaceSnapshot;
  syncCombatPose(
    position: WorldPoint,
    headingRadians: number,
    velocity: WorldPoint,
    maneuvering?: Partial<ManeuveringShipControls>,
    condition?: HullCondition
  ): LocalSpaceSnapshot;
  tickCombatEnvironment(deltaSeconds: number): LocalSpaceSnapshot;
  tick(deltaSeconds: number, combatOwnsBodies?: boolean): LocalSpaceSnapshot;
}
