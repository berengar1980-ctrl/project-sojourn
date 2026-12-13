import type { StrategicCombatObstacle } from './strategic-combat-types';
import type { WorldPoint } from '../../core/world-types';

/** A live field pose remains owned by its field service. */
export interface FieldContactPose {
  position: WorldPoint;
  velocity: { x: number; y: number };
  headingRadians: number;
}

export interface FieldBystanderContact {
  readonly pose: Readonly<FieldContactPose>;
  readonly mass: number;
  /** Apply one correction to the original field pose; null means ownership changed. */
  apply(normal: WorldPoint, distance: number, velocityDelta: WorldPoint): number | null;
}

/** Local civilian collider seen by native PvP, never an extra combat target. */
export interface StrategicCombatBystander {
  readonly onWeaponHit?: NonNullable<StrategicCombatObstacle['onWeaponHit']>;
  readonly id: string;
  readonly shipId: string;
  readonly shieldActive?: boolean;
  readonly position: WorldPoint;
  readonly headingRadians: number;
  readonly fieldContact?: FieldBystanderContact;
}
