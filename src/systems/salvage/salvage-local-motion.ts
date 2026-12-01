import type { LocalShipState } from '../../core/local-space-types';
import type { ManeuveringShipControls } from '../../core/physical-ship-state';
import type { SalvageField, SalvageLocalPhase } from '../../core/salvage-types';
import type { ShipHardpoints } from '../../core/ship-types';
import {
  brakeShip,
  shipFlightBounds,
  type ShipFlightPerformance,
} from '../../core/ship-flight-physics';
import type { WorldPoint } from '../../core/world-types';
import type { EconomyResourceId } from '../../core/economy-types';
import type { LocalSpaceShipSystems } from '../local-space/local-space-ship-systems';
import { resetAutopilotMotion } from '../local-space/local-space-autopilot';
import {
  advanceSalvageContainerDrift,
  resolveSalvageShieldContacts,
} from './salvage-container-motion';
import {
  advanceSalvageFieldWorkPosition,
  salvageTargetAfterCombat,
} from './salvage-work-navigation';

export function resetSalvageWorkState(
  state: {
    phase: SalvageLocalPhase;
    elapsed: number;
    navigationTarget: WorldPoint | null;
    navigationRoute: readonly WorldPoint[];
    routeIndex: number;
    approachPurpose: 'inspect' | 'diagnose' | 'strip' | 'component' | null;
    resumeWorkElapsed: number | null;
    activeResourceId: EconomyResourceId | null;
    workTargetId: string | null;
  },
  ship: LocalShipState
): void {
  state.phase = 'idle';
  state.elapsed = 0;
  state.navigationTarget = null;
  state.navigationRoute = [];
  state.routeIndex = 0;
  state.approachPurpose = null;
  state.resumeWorkElapsed = null;
  state.activeResourceId = null;
  state.workTargetId = null;
  resetAutopilotMotion(ship);
}

export function advanceSalvageLocalMotion(
  field: SalvageField,
  ship: LocalShipState,
  phase: SalvageLocalPhase,
  workTargetId: string | null,
  deltaSeconds: number,
  performance: ShipFlightPerformance | undefined,
  combatOwnsBodies: boolean
): void {
  if (!combatOwnsBodies) {
    advanceSalvageContainerDrift(field, deltaSeconds);
    if (phase === 'idle') {
      brakeShip(ship, deltaSeconds, performance, shipFlightBounds(field.width, field.height));
    }
  }
  advanceSalvageFieldWorkPosition(
    phase,
    workTargetId,
    field,
    ship,
    deltaSeconds,
    performance,
    combatOwnsBodies
  );
}

export function resolveSalvageLocalShipContacts(
  field: SalvageField,
  ship: LocalShipState,
  hardpoints: ShipHardpoints | undefined,
  shipLengthMeters: number | undefined,
  shields: Pick<LocalSpaceShipSystems, 'applyCollision' | 'snapshot'> | null
): void {
  if (!hardpoints || !shipLengthMeters || !shields) return;
  const collisions = resolveSalvageShieldContacts(
    field,
    ship,
    hardpoints,
    shipLengthMeters,
    shields.snapshot().shield.currentHp > 0
  );
  for (const collision of collisions) {
    shields.applyCollision(collision);
  }
}

export function syncSalvageCombatState(
  state: {
    readonly ship: LocalShipState;
    readonly field: SalvageField;
    readonly phase: SalvageLocalPhase;
    readonly workTargetId: string | null;
    readonly navigationTarget: WorldPoint | null;
    readonly combatOwnsShip: boolean;
  },
  position: WorldPoint,
  headingRadians: number,
  velocity: WorldPoint,
  maneuvering: Partial<ManeuveringShipControls> | undefined,
  condition: { readonly shieldHp: number; readonly hullHp: number } | undefined,
  options: { readonly preserveWork: boolean; readonly combatActive: boolean },
  syncCondition?: (shieldHp: number, hullHp: number) => void
): {
  readonly combatOwnsShip: boolean;
  readonly resetWork: boolean;
  readonly target?: WorldPoint;
} {
  const returningFromCombat = state.combatOwnsShip && !options.combatActive;
  const combatOwnsShip = options.preserveWork && options.combatActive;
  const ship = state.ship;
  ship.position = { ...position };
  ship.headingRadians = headingRadians;
  ship.velocity = { ...velocity };
  if (maneuvering) {
    ship.turnRateRadiansPerSecond = maneuvering.turnRateRadiansPerSecond ?? 0;
    ship.angularThrust = maneuvering.angularThrust ?? 0;
    ship.lateralThrust = maneuvering.lateralThrust ?? 0;
    ship.longitudinalThrust = maneuvering.longitudinalThrust ?? 0;
  }
  if (condition) syncCondition?.(condition.shieldHp, condition.hullHp);
  const target = returningFromCombat
    ? salvageTargetAfterCombat(
        state.field,
        ship,
        state.phase,
        state.workTargetId,
        state.navigationTarget
      )
    : null;
  return {
    combatOwnsShip,
    resetWork: !options.preserveWork,
    ...(target ? { target } : {}),
  };
}
