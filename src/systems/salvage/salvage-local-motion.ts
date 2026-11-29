import type { LocalShipState } from '../../core/local-space-types';
import type { SalvageField, SalvageLocalPhase } from '../../core/salvage-types';
import type { ShipHardpoints } from '../../core/ship-types';
import type { ShipFlightPerformance } from '../../core/ship-flight-physics';
import {
  advanceSalvageContainerDrift,
  resolveSalvageShieldContacts,
} from './salvage-container-motion';
import { advanceSalvageFieldWorkPosition } from './salvage-work-navigation';

export function advanceSalvageLocalMotion(
  field: SalvageField,
  ship: LocalShipState,
  phase: SalvageLocalPhase,
  workTargetId: string | null,
  deltaSeconds: number,
  performance: ShipFlightPerformance | undefined,
  combatOwnsBodies: boolean
): void {
  if (!combatOwnsBodies) advanceSalvageContainerDrift(field, deltaSeconds);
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
  shields: {
    applyCollision: (collision: ReturnType<typeof resolveSalvageShieldContacts>[number]) => unknown;
  } | null
): void {
  if (!hardpoints || !shipLengthMeters || !shields) return;
  for (const collision of resolveSalvageShieldContacts(field, ship, hardpoints, shipLengthMeters)) {
    shields.applyCollision(collision);
  }
}
