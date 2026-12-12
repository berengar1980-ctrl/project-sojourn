import type { AsteroidPhysics } from '../../core/local-space-types';
import type {
  SalvageDebrisVariant,
  SalvageSectionVariant,
  CombatWreckVariant,
  SalvageContainerVariant,
} from '../../core/salvage-types';
import type { CombatPoint } from './combat-geometry-types';

export interface CombatVisualAsteroid {
  readonly destroyedShipId?: string;
  readonly contactGeometry?: 'circle';
  readonly debrisVariant?: SalvageDebrisVariant;
  readonly sectionVariant?: SalvageSectionVariant;
  readonly combatWreckVariant?: CombatWreckVariant;
  readonly containerVariant?: SalvageContainerVariant;
  rotation3d?: { x: number; y: number; z: number };
  readonly spin3d?: Readonly<{ x: number; y: number; z: number }>;
  readonly effectSeed?: number;
  readonly id: string;
  readonly position: { x: number; y: number };
  readonly velocity: CombatPoint;
  readonly angularVelocity: number;
  readonly physics?: AsteroidPhysics;
  readonly radius: number;
  /** Solid contact radius, separate from the nominal visual envelope. */
  readonly collisionRadius?: number;
  rotation: number;
  readonly kind: 'resource' | 'debris';
  /** Physical route classification carried across combat/local-space transitions. */
  readonly routeBlocking?: boolean;
}
export interface StrategicCombatObstacle {
  readonly id: string;
  readonly position: CombatPoint;
  readonly radius: number;
  readonly velocity?: CombatPoint;
}
export interface SharedFieldCombatWorld {
  readonly asteroids: CombatVisualAsteroid[];
  readonly removedIds: Set<string>;
  advanced: boolean;
}
