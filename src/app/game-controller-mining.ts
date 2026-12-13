import type { FieldEvidence } from '../systems/operations/field-assignments';
import { resolveWorkTractor } from '../systems/local-space/work-target-stabilization';
import type { HullScar } from '../core/hull-scars';
import type { LocalSpaceInstance } from '../core/local-space-types';
import type { LocalSpaceServiceOptions } from '../systems/local-space/local-space-options';
import type { ShipDefinition } from '../core/ship-types';
import type { WorldLocation } from '../core/world-types';
import { miningResourceById } from '../data/resources/mining-resources';
import type { AsteroidClaimRegistry } from '../systems/operations/asteroid-claim-registry';
import type { MiningEconomyService } from '../systems/economy/mining-economy-service';
import { miningWorkCycleSeconds } from '../systems/local-space/mining-operation-progress';
import {
  createLocalSpaceService,
  generateMiningSpace,
  type LocalSpaceService,
} from '../systems/local-space';
import {
  resolveShipCombatMovementStats,
  resolveShipRuntimeSetup,
  type ShipRuntimeOptions,
} from '../systems/ships';

type FieldInteractionOptions = Pick<
  LocalSpaceServiceOptions,
  'additionalObstacles' | 'onAdditionalObstacleContact' | 'getTrafficObstacles'
> & {
  readonly recordField?: (e: FieldEvidence) => void;
  readonly hullScars?: readonly HullScar[];
};
export function createMiningLocalSpace(
  ship: ShipDefinition,
  seed: number,
  mining: MiningEconomyService,
  location: Pick<WorldLocation, 'id' | 'minedResourceIds'>,
  runtimeOptions: ShipRuntimeOptions = {},
  currentHullHp?: number,
  onNavigationNotice?: (message: string) => void,
  claims?: AsteroidClaimRegistry,
  isTheftDetected?: (ownerId: string, asteroidId: string) => boolean,
  persistentField?: LocalSpaceInstance,
  wreckPhysics?: FieldInteractionOptions
): LocalSpaceService {
  const runtime = resolveShipRuntimeSetup(ship, runtimeOptions);
  const flightPerformance = resolveShipCombatMovementStats(
    ship,
    runtime.installed,
    runtime.stationSkills.piloting
  );

  const instance =
    persistentField ?? generateMiningSpace(location.id, seed, location.minedResourceIds);
  if (!persistentField) claims?.restoreField(location.id, instance.asteroids);
  return createLocalSpaceService({
    instance,
    ...wreckPhysics,
    approachSpeed: flightPerformance.combatSpeed,
    flightPerformance,
    hardpoints: ship.sprite.hardpoints,
    nominalLengthMeters: ship.nominalLengthMeters,
    workTractor: resolveWorkTractor(ship, runtime.installed),
    hazardCrew: {
      piloting: runtime.stationSkills.piloting,
      sensors: runtime.stationSkills.sensors,
    },
    ...(onNavigationNotice ? { onNavigationNotice } : {}),
    mining: {
      enabled: runtime.mining.available,
      cycleSeconds: miningWorkCycleSeconds(
        runtime.mining.cycleSeconds,
        runtime.crewEffects.mining.workTimeMultiplier
      ),
      yieldMultiplier: runtime.mining.yieldMultiplier * runtime.crewEffects.mining.yieldMultiplier,
    },
    systems: miningShipSystems(runtime, currentHullHp, wreckPhysics?.hullScars),
    onShortScan: (rock) => wreckPhysics?.recordField?.({ fieldId: location.id, rock, owner: null }),
    fundMiningBonus: (asteroidId, id, amount) =>
      mining.fundDiscoveredOre?.(id, JSON.stringify([location.id, asteroidId]), amount) ?? 0,
    onMiningChunkCollected: (resourceId, amount, asteroidId) => {
      const accepted = mining.collect(
        resourceId,
        amount,
        runtime.cargoCapacityTons,
        location.id,
        asteroidId ? JSON.stringify([location.id, asteroidId]) : undefined
      );
      if (accepted > 0 && asteroidId && claims) {
        const rock = instance.asteroids.find((candidate) => candidate.id === asteroidId);
        const owner = rock ? claims.claim(location.id, rock) : null;
        if (rock)
          wreckPhysics?.recordField?.({
            fieldId: location.id,
            rock,
            owner: owner?.ownerId ?? null,
            extraction: { resourceId, amount: accepted },
          });
        if (owner && owner.ownerId !== 'player') {
          const unitValue = miningResourceById(resourceId)?.baseValue ?? 1;
          claims.recordUnauthorizedExtraction(
            location.id,
            asteroidId,
            'player',
            accepted,
            unitValue
          );
          const detected = isTheftDetected?.(owner.ownerId, asteroidId) ?? false;
          if (detected) {
            const conflict = claims.recordTheft(
              location.id,
              asteroidId,
              'player',
              accepted,
              true,
              unitValue
            );
            if (conflict)
              onNavigationNotice?.(
                'MINING > FREMDER KONZESSIONSINHABER HAT UNBEFUGTEN ABBAU ENTDECKT'
              );
          }
        }
      }
      return accepted;
    },
  });
}

function miningShipSystems(
  runtime: ReturnType<typeof resolveShipRuntimeSetup>,
  currentHullHp: number | undefined,
  hullScars: readonly HullScar[] | undefined
) {
  return {
    shieldMaxHp: runtime.shieldMaxHp,
    shieldModifier: runtime.shieldModifier,
    hullMaxHp: runtime.hullMaxHp,
    ...(currentHullHp === undefined ? {} : { hullCurrentHp: currentHullHp }),
    ...(hullScars ? { hullScars } : {}),
    scanAvailable: runtime.scanAvailable,
    sensorModifier: runtime.sensorModifier,
    sensorCrewSkill: runtime.sensorCrewSkill,
    reactorOutput: runtime.energy.output,
    reactorContinuousUsed: runtime.energy.baseUsed,
    shieldRegenMultiplier: runtime.crewEffects.engineering.shieldRegenMultiplier,
  };
}
