import type { CombatRadioCrewProjection } from '../../core/crew-types';
import type { ShipInsignia } from '../../core/ship-insignia';
import type { InertialNavigationCheckpoint } from '../navigation/inertial-navigation-runtime';
import type { CombatPoint, CombatShieldGeometry, FlightIdentity } from './combat-geometry-types';
export type { CombatPoint, CombatShieldGeometry } from './combat-geometry-types';
import type { BoardingUnitTemplate } from '../../core/boarding-types';
import type { HullScar } from '../../core/hull-scars';
import type { ShipArmorProtection, ShipWeaponFamily } from '../../core/ship-types';
import type { CombatVisualAsteroid, SharedFieldCombatWorld } from './combat-field-body-types';
export type { CombatVisualAsteroid, SharedFieldCombatWorld } from './combat-field-body-types';
import type {
  SalvageDebrisVariant,
  SalvageSectionVariant,
  CombatWreckVariant,
  SalvageContainerVariant,
} from '../../core/salvage-types';
import type { MineContactLevel, ShipMineDefinition } from '../../core/combat-types';
import type { ShieldImpactEffect } from '../../core/shield-types';
import type { ShipComponentDefinition } from '../../data/ships/ship-component-catalog';
import type { CombatPowerBudget } from './combat-power-types';
import type { CombatRamState } from './combat-ram-approach-types';
import type { CombatSubsystemHealth } from './strategic-combat-checkpoint-types';
import type { ManeuveringShipControls, ManeuveringShipState } from '../../core/physical-ship-state';
export type {
  CareerStrategicCombatCheckpoint,
  CombatSubsystemHealth,
} from './strategic-combat-checkpoint-types';
export interface StrategicCombatObstacle {
  readonly onWeaponHit?: (hit: (target: MutableCombatant) => void) => void;
  readonly id: string;
  readonly position: CombatPoint;
  readonly radius: number;
  readonly velocity?: CombatPoint;
}
export type StrategicCombatSide = 'attacker' | 'defender';
export type CombatOutcomeReason = 'destruction' | 'escape' | 'boarding' | 'surrender';
export type CombatTactic = 'fight' | 'kite' | 'flee' | 'minefield';
export type CombatTargetSubsystem = 'hull' | 'engine' | 'tractor';
export type CombatDoctrine =
  | 'shield_breaker'
  | 'hull_breaker'
  | 'range_control'
  | 'broadside'
  | 'engine_intercept'
  | 'minefield'
  | 'tractor_intercept'
  | 'escape';
export type CombatPlanPhase = 'reach_range' | 'align_weapons' | 'fire' | 'regroup';
export interface CombatLogEntry extends FlightIdentity {
  readonly timeSeconds: number;
  readonly side: StrategicCombatSide | 'system';
  readonly event: 'start' | 'plan' | 'phase' | 'state' | 'impact' | 'action' | 'result';
  readonly detail: string;
}
export interface CombatStrategyPlan {
  /** Target damage layer at the last review; optional for legacy checkpoints. */
  readonly targetShielded?: boolean;
  /** Start of the selected weapon posture, for actual firing progress. */
  readonly postureSince?: number;
  readonly doctrine?: CombatDoctrine;
  readonly phase?: CombatPlanPhase;
  readonly targetSubsystem?: CombatTargetSubsystem;
  readonly broadsideFacing?: 'port' | 'starboard';
  readonly kind:
    'frontal' | 'broadside' | 'skirmish' | 'minefield' | 'tractor_lock' | 'approach' | 'escape';
  readonly focus: 'forward' | 'broadside' | 'turret' | 'mine';
  readonly desiredRange: number;
  readonly score: number;
  readonly reason: string;
}
export type CombatImpactLayer = 'shield' | 'hull' | 'miss' | 'obstacle';
export type CombatProjectileKind = 'plasma' | 'missile' | 'autocannon';
export type CombatBeamKind = 'laser' | 'rail' | 'tractor';
export interface CombatWeaponMount {
  readonly slotIndex: number;
  readonly x: number;
  readonly y: number;
  readonly facing: 'port' | 'starboard' | 'forward';
  readonly arcDegrees?: number;
  readonly allowedMounts?: readonly ('forward' | 'broadside' | 'turret' | 'guided')[];
  readonly allowedFamilies?: readonly ShipWeaponFamily[];
}
export interface CombatGrapple {
  readonly owner: StrategicCombatSide;
  readonly success: boolean;
  readonly elapsed: number;
  readonly duration: number;
  readonly origin: CombatPoint;
  readonly target: CombatPoint;
  readonly resolved: boolean;
  /** Maximum separation allowed by the winch after the hook attaches. */
  readonly ropeLength: number;
  readonly tension: number;
  readonly tractorAssisted: boolean;
}
export interface StrategicCombatantSetup extends CombatRadioCrewProjection {
  readonly boardingCrew?: readonly BoardingUnitTemplate[];
  readonly boardingRepairBudget?: number;
  readonly boardingRiskTolerance?: number;
  readonly id: string;
  readonly name: string;
  readonly shipId: string;
  readonly nominalLengthMeters?: number;
  readonly shieldHp: number;
  /** Maximum capacity is separate so a damaged shield stays damaged, not smaller. */
  readonly shieldMaxHp?: number;
  readonly shieldGeometry?: CombatShieldGeometry;
  readonly hullHp: number;
  /** Maximum capacity is separate so persistent hull damage is not normalized away. */
  readonly hullMaxHp?: number;
  readonly hullScars?: readonly HullScar[];
  readonly armor?: ShipArmorProtection;
  readonly power?: CombatPowerBudget;
  readonly weapons: readonly ShipComponentDefinition[];
  readonly weaponMounts?: readonly CombatWeaponMount[];
  readonly hitChance: number;
  readonly dodgeChance: number;
  readonly damageMultiplier: number;
  readonly criticalChance: number;
  readonly cycleTimeMultiplier: number;
  readonly preferredTactic?: CombatTactic;
  readonly combatSpeed?: number;
  readonly turnRateRadiansPerSecond?: number;
  readonly accelerationMetersPerSecond2?: number;
  readonly mines?: readonly ShipMineDefinition[];
  readonly tractorRangeMeters?: number;
  /** Industrial cargo/rock/mine handling; normal maneuver/boarding tractors cannot throw. */
  readonly tractorCanManipulateObjects?: boolean;
  readonly sensorCrewSkill?: number;
  readonly sensorTier?: number;
  readonly sensorRangeMeters?: number;
  readonly sensorRangeMultiplier?: number;
  readonly aiControlled?: boolean;
  readonly aiAggression?: number;
  readonly factionId?: 'civilian' | 'pirates' | 'pirates2';
  readonly pirateMark?: 'broken-spear' | 'black-tide';
  readonly insignia?: ShipInsignia;
}
export interface WeaponTelemetry {
  readonly slotIndex: number;
  readonly weaponId: string;
  readonly weaponName: string;
  shotsFired: number;
  shieldDamageDealt: number;
  hullDamageDealt: number;
  lastFiredAt: number | null;
}
export interface WeaponTelemetrySnapshot extends Readonly<WeaponTelemetry> {
  readonly cooldownRemaining: number;
  readonly cooldownSeconds: number;
  readonly mountLabel: string;
  readonly displayOrder: number;
}
export interface StrategicCombatantSnapshot extends CombatRadioCrewProjection {
  readonly boardingCrew?: readonly BoardingUnitTemplate[];
  readonly hullScars?: readonly HullScar[];
  readonly id: string;
  readonly name: string;
  readonly shipId: string;
  readonly shieldHp: number;
  readonly shieldMaxHp: number;
  readonly hullHp: number;
  readonly hullMaxHp: number;
  readonly subsystems: CombatSubsystemHealth;
  readonly position: CombatPoint;
  readonly velocity: CombatPoint;
  readonly headingRadians: number;
  readonly speed: number;
  readonly turnRateRadiansPerSecond: number;
  readonly angularThrust: number;
  readonly lateralThrust?: number;
  readonly rcsOnly?: boolean;
  readonly longitudinalThrust?: number;
  readonly cruiseThrust?: boolean;
  readonly lateralCruiseThrust?: number;
  readonly boostSeconds: number;
  readonly boostActive: boolean;
  readonly boostCooldownSeconds: number;
  readonly power?: CombatPowerBudget;
  readonly powerFault?: 'weapons' | 'total';
  readonly combatIntent?: string;
  readonly ramPhase?: 'flank' | 'impact';
  readonly ramImpactAt?: number;
  readonly mineCount: number;
  readonly readyWeapons: number;
  readonly installedWeapons: number;
  readonly weaponTelemetry: readonly WeaponTelemetrySnapshot[];
  readonly tractorRangeMeters: number;
  readonly tactic: CombatTactic;
  readonly strategy: CombatStrategyPlan | null;
  readonly nextStrategyReviewAt: number;
  readonly tractorLocked?: boolean;
  readonly factionId?: 'civilian' | 'pirates' | 'pirates2';
  readonly pirateMark?: 'broken-spear' | 'black-tide';
  readonly insignia?: ShipInsignia;
  readonly shieldImpacts: readonly ShieldImpactEffect[];
}
export interface CombatProjectileSnapshot extends FlightIdentity {
  readonly missileAgeSeconds?: number;
  readonly id: number;
  readonly owner: StrategicCombatSide;
  readonly kind: CombatProjectileKind;
  readonly family: ShipWeaponFamily;
  readonly origin: CombatPoint;
  readonly position: CombatPoint;
  readonly target: CombatPoint;
  readonly ttlSeconds: number;
  readonly direction: CombatPoint;
  readonly missed?: boolean;
}
export interface CombatBeamSnapshot {
  readonly targetLocal?: CombatPoint;
  readonly tractorMotion?: 'pull' | 'push';
  /** Animation time for a continuous, snapshot-only tractor link. */
  readonly tractorElapsedSeconds?: number;
  readonly id: number;
  readonly owner: StrategicCombatSide;
  readonly kind: CombatBeamKind;
  readonly family: ShipWeaponFamily;
  readonly origin: CombatPoint;
  readonly end: CombatPoint;
  readonly weaponIndex: number;
  readonly ttlSeconds: number;
  readonly maxTtlSeconds: number;
  readonly missed?: boolean;
}
export interface CombatMineSnapshot extends FlightIdentity {
  readonly id: number;
  readonly owner: StrategicCombatSide;
  readonly mineId: string;
  readonly kind: ShipMineDefinition['kind'];
  readonly name: string;
  readonly tier: number;
  readonly position: CombatPoint;
  readonly armed: boolean;
  readonly homingHeading?: number;
  readonly homingSpeed?: number;
  readonly radius: number;
  readonly detection: MineContactLevel;
}
export interface CombatImpactSnapshot extends FlightIdentity {
  readonly targetLocal?: CombatPoint;
  readonly serial: number;
  readonly target: StrategicCombatSide;
  readonly layer: CombatImpactLayer;
  readonly subsystem?: CombatTargetSubsystem;
  readonly position: CombatPoint;
  readonly damage: number;
  readonly weaponKind?: CombatProjectileKind | CombatBeamKind;
  readonly weaponFamily?: ShipWeaponFamily;
  readonly source?: 'tractor_asteroid';
  readonly mineBlast?: {
    readonly kind: ShipMineDefinition['kind'];
    readonly radiusMeters: number;
    readonly heading: number;
  };
}
interface ThrowAppearance {
  readonly asteroidKind?: 'resource' | 'debris';
  readonly initialRotation?: number;
  readonly debrisVariant?: SalvageDebrisVariant;
  readonly sectionVariant?: SalvageSectionVariant;
  readonly combatWreckVariant?: CombatWreckVariant;
  readonly containerVariant?: SalvageContainerVariant;
  readonly rotation3d?: Readonly<{ x: number; y: number; z: number }>;
  readonly effectSeed?: number;
}
export interface ThrownAsteroidSnapshot extends FlightIdentity, ThrowAppearance {
  readonly owner: StrategicCombatSide;
  readonly asteroidId: string;
  readonly mineDefinition?: ShipMineDefinition;
  readonly position: CombatPoint;
  readonly radius: number;
  readonly collisionRadius?: number;
  readonly velocity: CombatPoint;
  readonly ageSeconds: number;
  readonly phase: 'capture' | 'charge' | 'flight';
  readonly origin: CombatPoint;
}
export interface StrategicCombatSnapshot {
  readonly attacker: StrategicCombatantSnapshot;
  readonly defender: StrategicCombatantSnapshot;
  readonly elapsedSeconds: number;
  readonly exitPoint: CombatPoint;
  readonly winner: StrategicCombatSide | 'draw' | null;
  readonly outcomeReason?: CombatOutcomeReason | null;
  readonly boardingInitiator: StrategicCombatSide | null;
  readonly grapple: CombatGrapple | null;
  readonly grappleUsed: Readonly<Record<StrategicCombatSide, boolean>>;
  readonly lastEvent: string;
  readonly combatLog: readonly CombatLogEntry[];
  readonly projectiles: readonly CombatProjectileSnapshot[];
  readonly beams: readonly CombatBeamSnapshot[];
  readonly mines: readonly CombatMineSnapshot[];
  readonly thrownAsteroids: readonly ThrownAsteroidSnapshot[];
  readonly lastImpact: CombatImpactSnapshot | null;
  readonly recentImpacts: readonly CombatImpactSnapshot[];
  readonly arena: {
    readonly width: number;
    readonly height: number;
    readonly obstacles?: readonly StrategicCombatObstacle[];
    readonly asteroids?: readonly CombatVisualAsteroid[];
    readonly backdropSeed?: number;
  };
}
export interface StrategicCombatArenaOptions {
  readonly fieldWorld?: SharedFieldCombatWorld;
  readonly useFieldBounds?: boolean;
  readonly width: number;
  readonly height: number;
  readonly attackerPosition?: CombatPoint;
  readonly defenderPosition?: CombatPoint;
  readonly attackerVelocity?: CombatPoint;
  readonly defenderVelocity?: CombatPoint;
  readonly attackerHeadingRadians?: number;
  readonly defenderHeadingRadians?: number;
  readonly attackerManeuvering?: Partial<ManeuveringShipControls>;
  readonly defenderManeuvering?: Partial<ManeuveringShipControls>;
  readonly obstacles?: readonly StrategicCombatObstacle[];
  readonly asteroids?: readonly CombatVisualAsteroid[];
  readonly exitPoint?: CombatPoint;
  readonly backdropSeed?: number;
}
export interface MutableCombatant extends ManeuveringShipState, CombatRamState {
  navigationCheckpoint?: InertialNavigationCheckpoint;
  navigationOrder?: string;
  hullScars?: HullScar[];
  hullScarSerial?: number;
  readonly setup: StrategicCombatantSetup;
  readonly shieldMaxHp: number;
  readonly hullMaxHp: number;
  readonly cooldowns: number[];
  readonly weaponTelemetry: WeaponTelemetry[];
  /** Next permitted coordinated firing decision. Individual reloads remain authoritative. */
  nextFireDecisionAt?: number;
  /** Round-robin tie-breaker for identical gun mounts. */
  lastFiredWeaponIndex?: number;
  readonly speed: number;
  boostSeconds?: number;
  boostActive?: boolean;
  powerStress?: number;
  powerFaultRemaining?: number;
  powerFault?: 'weapons' | 'total';
  combatIntent?: string;
  /** Alternate escape gate selected only when the current gate is blocked. */
  escapeGate?: CombatPoint;
  /** Stable side while clearing an enemy hull on the escape corridor. */
  escapeAvoidanceSide?: -1 | 1;
  /** Current geometric flyby, owned only by the ship's tactical flight controller. */
  flightPass?: {
    readonly direction: CombatPoint;
    readonly focus?: CombatStrategyPlan['focus'];
    readonly broadsideFacing?: CombatStrategyPlan['broadsideFacing'];
    /** Stable world-space commitment point along the chosen attack lane. */
    readonly destination?: CombatPoint;
    readonly startRange: number;
    closestRange: number;
    ageSeconds: number;
  };
  boostRampSeconds?: number;
  boostCooldownSeconds?: number;
  tactic: CombatTactic;
  strategy: CombatStrategyPlan | null;
  nextStrategyReviewAt: number;
  nextWeaponReviewAt?: number;
  nextBoardingReviewAt?: number;
  boardingApproach?: { targetId: string; startedAt: number };
  regularManeuver?: {
    label: 'approach' | 'orbit' | 'pass' | 'extend' | 'flank' | 'cover';
    remaining: number;
  };
  lastPlanPhaseChangeAt?: number;
  combatTacticLocked?: boolean;
  nextCommitmentReviewAt?: number;
  escapeCommittedAt?: number;
  escapeAbandonedAt?: number;
  lastEnemyHpObserved?: number;
  lastProgressAt?: number;
  lastContactReviewAt?: number;
  nextAsteroidRouteAt?: number;
  asteroidRoute?: { x: number; y: number }[];
  asteroidRouteOrigin?: { x: number; y: number };
  asteroidRouteGoal?: CombatPoint;
  stalledPlanKind?: CombatStrategyPlan['kind'];
  stalledPlanFacing?: CombatStrategyPlan['broadsideFacing'];
  shieldHp: number;
  hullHp: number;
  subsystems: { engine: number; tractor: number; maximum: number };
  shieldImpacts: ShieldImpactEffect[];
  mineStock: ShipMineDefinition[];
  mineCooldown: number;
  /** Brief window after a real enemy tractor action, not mere tractor ownership. */
  tractorThreatenedUntil?: number;
  /** Source of an acquired sustained lock; retained only through the release buffer. */
  tractorLockSourceId?: string;
  tractorPulseCooldown?: number;
  tractorThrowCooldown?: number;
}
export interface MutableProjectile {
  /** Optional for legacy in-flight saves; new missiles start with an ejection phase. */
  missileAgeSeconds?: number;
  /** Fixed launch endpoint for ballistic tracer visuals; absent in legacy saves. */
  visualAim?: CombatPoint;
  id: number;
  weaponIndex?: number;
  owner: StrategicCombatSide;
  kind: CombatProjectileKind;
  family: ShipWeaponFamily;
  origin: { x: number; y: number };
  position: { x: number; y: number };
  target: StrategicCombatSide;
  speed: number;
  direction: { x: number; y: number };
  ttlSeconds: number;
  shieldDamage: number;
  hullDamage: number;
  critical: boolean;
  missed?: boolean;
  targetSubsystem?: CombatTargetSubsystem;
}
interface MutableBeam {
  targetLocal?: CombatPoint;
  tractorMotion?: 'pull' | 'push';
  id: number;
  owner: StrategicCombatSide;
  kind: CombatBeamKind;
  family: ShipWeaponFamily;
  origin: CombatPoint;
  end: CombatPoint;
  weaponIndex: number;
  ttlSeconds: number;
  maxTtlSeconds: number;
  missed?: boolean;
}
export interface MutableMine {
  id: number;
  owner: StrategicCombatSide;
  position: { x: number; y: number };
  armedSeconds: number;
  pursuitRemaining: number;
  homingSpeed?: number;
  homingHeading?: number;
  definition: ShipMineDefinition;
}
export type { ShieldSegmentHit } from './combat-shield-segment-types';
export interface MutableThrownAsteroid extends ThrowAppearance {
  owner: StrategicCombatSide;
  heldRock?: CombatVisualAsteroid;
  heldMine?: MutableMine;
  asteroidId: string;
  mineDefinition?: ShipMineDefinition;
  position: { x: number; y: number };
  radius: number;
  collisionRadius?: number;
  velocity: CombatPoint;
  ageSeconds: number;
  phase: 'capture' | 'charge' | 'flight';
  origin: CombatPoint;
}
export interface PendingVolley {
  sourceId: string;
  targetId: string;
  aim: CombatPoint;
  owner: StrategicCombatSide;
  projectiles: MutableProjectile[];
  mines: MutableMine[];
  thrownAsteroids: MutableThrownAsteroid[];
}
export interface StrategicCombatRuntime {
  pending?: PendingVolley[];
  readonly seed: number;
  randomCalls: number;
  readonly arena: StrategicCombatArenaOptions;
  readonly attacker: MutableCombatant;
  readonly defender: MutableCombatant;
  readonly random: () => number;
  readonly projectiles: MutableProjectile[];
  readonly beams: MutableBeam[];
  readonly mines: MutableMine[];
  readonly thrownAsteroids: MutableThrownAsteroid[];
  elapsedSeconds: number;
  lastRamImpactAt?: number;
  winner: StrategicCombatSide | 'draw' | null;
  outcomeReason?: CombatOutcomeReason | null;
  boardingInitiator: StrategicCombatSide | null;
  grapple: CombatGrapple | null;
  grappleUsed: Record<StrategicCombatSide, boolean>;
  lastEvent: string;
  combatLog: CombatLogEntry[];
  firstPlanner: StrategicCombatSide;
  lastLoggedImpact: number;
  lastLoggedSampleSecond: number;
  projectileSerial: number;
  beamSerial: number;
  mineSerial: number;
  impactSerial: number;
  lastImpact: CombatImpactSnapshot | null;
  recentImpacts: CombatImpactSnapshot[];
}
