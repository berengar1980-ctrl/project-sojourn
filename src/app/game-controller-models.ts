import type { WorldMap } from '../core/world-types';
import { withFieldInsignias } from './field-insignia-views';
import { controllerShipRuntimeOptions } from './game-controller-runtime-options';
export { controllerShipRuntimeOptions } from './game-controller-runtime-options';
import { getShipDefinition } from '../systems/ships';
import { miningResourceById } from '../data/resources/mining-resources';

import type { SystemLogService } from '../core/system-log-types';

import { engineSpeedMultiplier, resolveShipRuntimeSetup } from '../systems/ships';

import { createSystemLogService } from '../systems/system-log/system-log-service';

import { runSceneZoomTransition } from '../ui/scene-transition';

import { createControllerStarModel } from './game-controller-star-map';
import { controllerDepotOverview } from './game-controller-depot-overview';
import { patrolLocalModel } from './game-controller-patrol-local';
import { fieldWorldFor } from './game-controller-field-world-bridge';
import { fieldNpcCombatViews } from './local-npc-combat-contacts';
import { stationedDroneContact } from './game-controller-field-drone-contact';
import { forecastPlayerFuelRoute, fuelPerTravelUnit } from './game-controller-fuel-forecast';
import { assessRouteRisk } from '../systems/navigation/route-safety';
import { quoteEmergencyRefuel } from '../systems/ships/ship-operating-costs';
import { pirateThreatStrength } from '../systems/npcs/npc-pirate-classes';
import { visibleFuelJourneyRoute } from './fuel-journey-route-view';

import type { ControllerRuntimeContext, SceneMode } from './game-controller-runtime-types';

import {
  createControllerLocalModel,
  miningLocationById,
  salvageLocationById,
} from './game-controller-local-model';

export function createControllerLog(): SystemLogService {
  const log = createSystemLogService();
  log.write('SYSTEM ONLINE');
  return log;
}

export function createStarMapReturnAction(
  root: HTMLElement,
  systemLog: SystemLogService,
  mountStarMap: () => void
): () => void {
  return () => {
    systemLog.write('NAV > STERNKARTE');
    runSceneZoomTransition(root, mountStarMap);
  };
}

export function localSeed(visit: number): number {
  return (Date.now() + visit * 2654435761) >>> 0;
}

export function enteredMiningLocation(
  mode: SceneMode,
  previousId: string | null,
  currentId: string | null,
  world?: WorldMap
): boolean {
  return (
    mode === 'star-map' && previousId !== currentId && miningLocationById(currentId, world) !== null
  );
}

export function enteredSalvageLocation(
  mode: SceneMode,
  previousId: string | null,
  currentId: string | null,
  world?: WorldMap
): boolean {
  return (
    mode === 'star-map' &&
    previousId !== currentId &&
    salvageLocationById(currentId, world) !== null
  );
}

/** Dynamic traffic changes route exposure, never a location's permanent danger level. */
export function updateSectorNavigationThreats(context: ControllerRuntimeContext): void {
  const { economy } = context;
  // Current pirate raids and patrol cover affect navigation, not the permanent map zones.
  context.navigation.setThreatContacts(
    context.world.inForeignSystem()
      ? []
      : economy.sectorNpcs.npcs
          .filter((npc) => npc.hullHp > 0 && (npc.pirate || npc.job === 'patrol'))
          .map((npc) => ({
            position: economy.sectorNpcs.livePosition(npc),
            kind: npc.pirate ? ('pirate' as const) : ('patrol' as const),
            strength: pirateThreatStrength(npc),
          }))
  );
}

export function syncControllerNavigationCrewPerformance(context: ControllerRuntimeContext): void {
  const ship = context.state.activeShip;
  const runtime = resolveShipRuntimeSetup(ship, controllerShipRuntimeOptions(context, ship));
  const drive = engineSpeedMultiplier(runtime.installed);
  context.navigation.setCruiseSpeed(
    ship.navigation.cruiseSpeed * drive * runtime.crewEffects.piloting.travelSpeedMultiplier,
    drive * runtime.crewEffects.piloting.turnRateMultiplier
  );
}

export function controllerStarModel(context: ControllerRuntimeContext) {
  const runtime = resolveShipRuntimeSetup(
    context.state.activeShip,
    controllerShipRuntimeOptions(context)
  );
  const base = createControllerStarModel(
    context.navigation,
    context.state.activeShip,
    context.economy,
    context.state.selectedNpcId,
    runtime.sensorCrewSkill,
    runtime.sensorModifier,
    context.world.world(),
    context.world.inForeignSystem(),
    context.state.activeShip.role === 'freighter' ? 0 : 0.1,
    context.state.missionTestLevel ?? 1
  );
  const tank = context.shipOperations.snapshot(context.state.activeShip, runtime.hullMaxHp);
  const nav = context.navigation.getSnapshot();
  const journey = context.fuelJourney.plan();
  // Forecasting a new fuel-feasible itinerary is unnecessary once the ship
  // follows a committed route. Keep the immutable plan during the flight.
  const forecast = journey || nav.isTravelling ? null : forecastPlayerFuelRoute(context);
  const planned = journey ?? forecast;
  const route = journey
    ? visibleFuelJourneyRoute(journey, context.fuelJourney.snapshot().remainingIds, nav)
    : forecast?.route;
  const target = nav.selectedDestinationId;
  const worldTarget = context.world.world().locations.some((location) => location.id === target);
  return {
    ...base,
    depots: controllerDepotOverview(context),
    ...(route ? { route } : {}),
    fuelStatus: {
      fuel: tank.fuel,
      emergencyQuote: quoteEmergencyRefuel(
        tank.fuel,
        tank.fuelCapacity,
        context.economy.trade.player.credits
      ),
      capacity: tank.fuelCapacity,
      fuelPerHundred: fuelPerTravelUnit(context) * 100,
      planned,
      ...(route
        ? {
            personalRisk: {
              ...assessRouteRisk(route, nav.threatContacts, {
                hull: runtime.hullMaxHp,
                shield: runtime.shieldMaxHp,
                piloting: runtime.stationSkills.piloting,
                sensors: runtime.stationSkills.sensors,
              }),
              worldDanger: route.dangerLevel,
            },
            ...(planned
              ? {
                  estimatedSeconds:
                    planned.totalDistance /
                    Math.max(1, context.state.activeShip.navigation.cruiseSpeed),
                }
              : {}),
          }
        : {}),
      unreachable: Boolean(nav.previewRoute && worldTarget && !forecast),
    },
  };
}

function localNpcCombatSnapshots(
  context: ControllerRuntimeContext,
  locationId: string | null | undefined
) {
  const sector = context.economy.sectorNpcs;
  const fieldSeed = context.state.localSpace?.getSnapshot().instance.seed;
  if (fieldSeed === undefined) return [];
  const byId = sector.indexById?.() ?? new Map(sector.npcs.map((npc) => [npc.id, npc]));
  return (context.engagements.activeNpcCombatSnapshots?.() ?? []).filter((duel) => {
    if (duel.arena.backdropSeed !== fieldSeed) return false;
    const first = byId.get(duel.attacker.id);
    const second = byId.get(duel.defender.id);
    return first?.locationId === locationId && second?.locationId === locationId;
  });
}

function currentPlayerFleet(context: ControllerRuntimeContext) {
  return context.engagements.activePlayerFleet?.()?.getSnapshot() ?? null;
}

function fieldDepartures(context: ControllerRuntimeContext) {
  return context.engagements.escapedFieldShipIds?.() ?? new Set<string>();
}

export function controllerLocalModel(context: ControllerRuntimeContext) {
  const patrol = patrolLocalModel(context);
  const model = patrol ?? standardControllerLocalModel(context);
  return {
    ...model,
    npcShips: withFieldInsignias(model.npcShips, context.economy.sectorNpcs.npcs),
  };
}

function localPirateContacts(context: ControllerRuntimeContext, locationId: string | undefined) {
  return locationId
    ? (
        context.economy.localPirates.get(locationId)?.snapshot(context.economy.sectorNpcs.npcs) ??
        []
      ).flatMap((contact) => {
        const definition = getShipDefinition(contact.shipId);
        if (!definition) return [];
        return [
          {
            id: contact.npcId,
            name: contact.name,
            ...(contact.pirateMark && { pirateMark: contact.pirateMark }),
            position: contact.position,
            headingRadians: contact.headingRadians,
            speed: contact.speed,
            turnRateRadiansPerSecond: contact.turnRateRadiansPerSecond ?? 0,
            angularThrust: contact.angularThrust ?? 0,
            lateralThrust: contact.lateralThrust ?? 0,
            longitudinalThrust: contact.longitudinalThrust ?? 0,
            cruiseThrust: contact.cruiseThrust === true,
            lateralCruiseThrust: contact.lateralCruiseThrust ?? 0,
            phase: 'approaching' as const,
            targetAsteroidId: null,
            laserActive: false,
            scanProgress: 0,
            nominalLengthMeters: definition.nominalLengthMeters,
            spriteUrl: definition.sprite.assetUrl,
            spriteAspectRatio: definition.sprite.widthPx / definition.sprite.heightPx,
            hardpoints: definition.sprite.hardpoints,
            isSelected: context.state.selectedNpcId === contact.npcId,
            isPirate: contact.pirate,
          },
        ];
      })
    : [];
}

function standardControllerLocalModel(context: ControllerRuntimeContext) {
  const model = createControllerLocalModel(
    context.state.localSpace,
    context.state.activeShip,
    context.navigation,
    context.state.localNpcMining,
    context.state.selectedNpcId,
    context.state.embeddedCombat === 'local-space'
      ? (context.engagements.activePlayerCombat()?.getSnapshot() ?? null)
      : null,
    context.economy.scenario.world
  );
  const locationId = context.state.localSpace?.getSnapshot().instance.sourceLocationId;
  const asteroidId = model.selectedAsteroid?.id;
  const knownClaims = locationId ? context.economy.asteroidClaims.claimsAt(locationId) : [];
  const claimByAsteroid = new Map(knownClaims.map((claim) => [claim.asteroidId, claim]));
  const owner = asteroidId ? (claimByAsteroid.get(asteroidId)?.ownerId ?? null) : null;
  const pirateShips = localPirateContacts(context, locationId);
  const escaped = fieldDepartures(context);
  const npcCombats = localNpcCombatSnapshots(context, locationId);
  const drone = locationId ? context.economy.securityDrones.get(locationId) : null;
  const droneShips = stationedDroneContact(
    locationId ?? '',
    drone,
    context.economy.sectorNpcs.npcs
  ).map((contact) => ({
    ...contact,
    targetAsteroidId: null,
    laserActive: false,
    isSelected: context.state.selectedNpcId === contact.id,
  }));
  const asteroids = model.asteroids.map((asteroid) => ({
    ...asteroid,
    claimOwnerId: claimByAsteroid.get(asteroid.id)?.ownerId ?? null,
    ...(claimByAsteroid.has(asteroid.id)
      ? {
          registeredOre: Object.entries(claimByAsteroid.get(asteroid.id)!.oreAtRegistration).map(
            ([resourceId, amount]) => ({
              resourceName: miningResourceById(resourceId)?.name ?? resourceId,
              amount,
            })
          ),
        }
      : {}),
  }));
  return {
    ...model,
    selectedAsteroidClaimOwner: owner,
    npcShips: fieldNpcCombatViews(
      [...model.npcShips, ...pirateShips, ...droneShips],
      npcCombats,
      context.economy.sectorNpcs.npcs,
      escaped,
      context.state.selectedNpcId
    ),
    fleet: currentPlayerFleet(context),
    npcCombats,
    combatWrecks: locationId ? fieldWorldFor(context).combatWrecks(locationId) : [],
    asteroids,
    selectedAsteroid: asteroids.find((asteroid) => asteroid.isSelected) ?? null,
    miningTarget: asteroids.find((asteroid) => asteroid.isMiningTarget) ?? null,
    scanTarget: asteroids.find((asteroid) => asteroid.isScanTarget) ?? null,
    securityDrone: drone?.snapshot() ?? null,
  };
}
