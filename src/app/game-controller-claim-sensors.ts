import type { ControllerRuntimeContext } from './game-controller-runtime-types';
import { getShipDefinition, resolveShipRuntimeSetup } from '../systems/ships';
import { ensureNpcInstalledComponents } from '../systems/npcs/npc-upgrade-service';
import { longRangeScanRadius } from '../systems/scanning/scanner-service';

/** Use installed sensors, power admission and the existing crew scan formula. */
export function claimOwnerScanRadius(
  context: ControllerRuntimeContext,
  ownerId: string
): number {
  const npc = context.economy.sectorNpcs.npcs.find((entry) => entry.id === ownerId);
  if (ownerId !== 'player' && (!npc || npc.hullHp <= 0 || npc.travel)) return 0;
  const ship = npc ? getShipDefinition(npc.shipId) : context.state.activeShip;
  if (!ship) return 0;
  const runtime = resolveShipRuntimeSetup(
    ship,
    npc
      ? { installed: ensureNpcInstalledComponents(npc) }
      : { ...context.crew.runtimeOptions(ship), installed: context.loadouts.get(ship) }
  );
  return runtime.scanAvailable
    ? longRangeScanRadius({
        sensorModifier: runtime.sensorModifier,
        crewSkill: runtime.sensorCrewSkill,
      })
    : 0;
}
