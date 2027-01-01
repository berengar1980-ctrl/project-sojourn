import { replenishMiningVisit } from './game-controller-field-debris-reset';
import { shipRoleSupports } from '../core/ship-types';
import { freightFor } from './game-controller-freight';
import type { WorldLocation } from '../core/world-types';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';
import { controllerShipRuntimeOptions, localSeed } from './game-controller-models';
import { miningLocationById } from './game-controller-local-model';
import { rememberMiningField } from './game-controller-career-install';
import { createMiningLocalSpace } from './game-controller-mining';
import { fieldWorldFor } from './game-controller-field-world-bridge';
import { resolveShipRuntimeSetup } from '../systems/ships';
import { miningTrafficObstacles } from './game-controller-mining-traffic';

/** Keep original mutable field/traffic objects when returning from boarding. */
export function ensureMiningCombatWorld(
  context: ControllerRuntimeContext,
  location: WorldLocation,
  preserveField: boolean
): void {
  const { state, economy } = context;
  if (preserveField && state.localSpace && state.localNpcMining) return;
  const field = fieldWorldFor(context).field(location.id);
  if (!field) return;
  state.localSpaceSeed = field.instance.seed;
  state.localSpace = createMiningLocalSpace(
    state.activeShip,
    state.localSpaceSeed,
    economy.mining,
    location,
    controllerShipRuntimeOptions(context, state.activeShip),
    context.shipOperations.snapshot(
      state.activeShip,
      resolveShipRuntimeSetup(
        state.activeShip,
        controllerShipRuntimeOptions(context, state.activeShip)
      ).hullMaxHp
    ).hullHp,
    (message) => context.systemLog.write(message),
    economy.asteroidClaims,
    (ownerId) => {
      const owner = state.localNpcMining?.ships.find((ship) => ship.npcId === ownerId);
      const player = state.localSpace?.getSnapshot().instance.ship;
      return Boolean(
        owner &&
        player &&
        Math.hypot(owner.position.x - player.position.x, owner.position.y - player.position.y) < 650
      );
    },
    field.instance,
    {
      recordField: (e) => {
        if (shipRoleSupports(state.activeShip.role, 'mining') && !context.world.inForeignSystem())
          freightFor(economy.trade)?.recordField(e);
      },
      hullScars:
        context.shipOperations.snapshot(
          state.activeShip,
          resolveShipRuntimeSetup(
            state.activeShip,
            controllerShipRuntimeOptions(context, state.activeShip)
          ).hullMaxHp
        ).hullScars ?? [],
      additionalObstacles: () => fieldWorldFor(context).combatWreckPhysicsBodies(location.id),
      getTrafficObstacles: () => miningTrafficObstacles(field.instance, 'player'),
      onAdditionalObstacleContact: () =>
        fieldWorldFor(context).syncCombatWreckContacts(location.id),
    }
  );
  // Both map rendering and background NPCs reference the same persistent field.
  state.localNpcMining = field.miners;
}

export function prepareControllerMining(
  context: ControllerRuntimeContext,
  reuseSeed: boolean,
  preserveField: boolean
): boolean {
  const { state } = context;
  const location = miningLocationById(
    context.navigation.getSnapshot().currentLocationId,
    context.economy.scenario.world
  );
  if (!location) return false;
  if (!preserveField) rememberMiningField(context);
  if (!reuseSeed || state.localSpaceSeed === 0) {
    state.localSpaceSeed = context.economy.asteroidClaims.seedFor(location.id, () =>
      localSeed((state.visitCounter += 1))
    );
  }
  if (!reuseSeed && !preserveField) replenishMiningVisit(context, location.id);
  ensureMiningCombatWorld(context, location, preserveField);
  if (state.selectedClaimTarget?.locationId === location.id)
    state.localSpace?.selectAsteroid(state.selectedClaimTarget.asteroidId);
  context.systemLog.write(
    reuseSeed ? 'TEST > SCHIFFSWECHSEL' : 'LOCAL OPS > ' + location.name.toUpperCase()
  );
  return Boolean(state.localSpace);
}
