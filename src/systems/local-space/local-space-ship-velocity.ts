import type { LocalShipState } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import { ensurePhysicalShipVelocity } from '../../core/physical-ship-state';

export function ensureLocalShipPhysicalState(ship: LocalShipState): void {
  ensurePhysicalShipVelocity(ship, true);
}

export function localShipVelocity(ship: LocalShipState): WorldPoint {
  ensureLocalShipPhysicalState(ship);
  return { ...ship.velocity };
}

export function setLocalShipVelocity(ship: LocalShipState, velocity: WorldPoint): void {
  ensureLocalShipPhysicalState(ship);
  ship.velocity = { ...velocity };
}
