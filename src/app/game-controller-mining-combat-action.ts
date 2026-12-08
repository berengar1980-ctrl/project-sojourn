import type { ControllerRuntimeContext } from './game-controller-runtime-types';
import { fieldWorldFor } from './game-controller-field-world-bridge';
import { stationedDroneTarget } from './game-controller-field-drone-contact';
import { localMiningCombatArena } from './game-controller-combat';
import { controllerLocalModel } from './game-controller-models';
import {
  patrolLocalActive,
  patrolCombatTarget,
  markPatrolCombatStarted,
  patrolCombatArena,
} from './game-controller-patrol-local';

/** Enter the native duel from a mining map while keeping nearby wreck obstacles. */
export function startPlayerMiningCombat(
  context: ControllerRuntimeContext,
  id: string,
  playerInitiated = true
): void {
  const { state } = context;
  state.selectedNpcId = id;
  const local = state.localSpace?.getSnapshot();
  const locationId = local?.instance.sourceLocationId ?? '';
  const stationedDrone = context.economy.securityDrones.get(locationId);
  const drone = stationedDroneTarget(locationId, stationedDrone, id);
  const miner = state.localNpcMining?.ships.find((entry) => entry.npcId === id);
  const pirates = context.economy.localPirates.get(locationId);
  const pirateContacts = pirates?.snapshot(context.economy.sectorNpcs.npcs);
  const pirate = pirateContacts?.find((entry) => entry.npcId === id);
  const localTarget = miner ?? pirate ?? drone;
  const target = patrolLocalActive(context) ? patrolCombatTarget(context, id) : localTarget;
  if (!local || !target) return;
  const targetVelocity = patrolCombatTarget(context, id)?.velocity ?? drone?.velocity;
  const fallbackVelocity = {
    x: Math.cos(target.headingRadians) * target.speed,
    y: Math.sin(target.headingRadians) * target.speed,
  };
  const arena =
    patrolCombatArena(context) ??
    localMiningCombatArena(
      local.instance,
      state.localSpace!.getShipWorldVelocity(),
      fieldWorldFor(context).combatWrecks(local.instance.sourceLocationId)
    );
  const started = context.engagements.engageNpcInArena(
    id,
    {
      ...arena,
      defenderPosition: { ...target.position },
      defenderHeadingRadians: target.headingRadians,
      defenderVelocity: targetVelocity ?? fallbackVelocity,
    },
    playerInitiated
  );
  if (started) {
    markPatrolCombatStarted(context, id);
    state.embeddedCombat = 'local-space';
    context.systemLog.write('COMBAT > GEFECHT IM ASTEROIDENFELD');
    state.panels.local?.update(controllerLocalModel(context));
  }
}
