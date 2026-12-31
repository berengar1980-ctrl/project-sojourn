import { isLogisticsDepotId } from '../core/logistics-depot';
import type { StrategicCombatSnapshot } from '../systems/combat/strategic-combat-service';
import type { ShipDefinition } from '../core/ship-types';
import type { WorldLocation } from '../core/world-types';
import { narrowsSector } from '../data/maps/narrows-sector';
import type { WorldMap } from '../core/world-types';
import { createLocalSpaceViewModel } from '../features/local-space/local-space-view-model';
import type { LocalSpaceService } from '../systems/local-space';
import type { NavigationService } from '../systems/navigation';
import type { NpcLocalMiningService } from '../systems/npcs/npc-local-mining-service';
import { getShipDefinition } from '../systems/ships';

function requireLocalSpace(service: LocalSpaceService | null): LocalSpaceService {
  if (!service) throw new Error('Local space is not active.');
  return service;
}

// prettier-ignore
function createActiveLocalModel(
  service: LocalSpaceService | null,
  ship: ShipDefinition,
  locationName: string,
  npcMining: NpcLocalMiningService | null,
  selectedNpcId: string | null,
  combat: StrategicCombatSnapshot | null
) {
  const npcShips = (npcMining?.ships ?? []).flatMap((npc) => {
    const definition = getShipDefinition(npc.shipId);
    if (!definition) return [];
    return [
      {
        id: npc.npcId,
        name: npc.name,
        position: npc.position,
        headingRadians: npc.headingRadians,
        speed: npc.speed,
        turnRateRadiansPerSecond: npc.turnRateRadiansPerSecond ?? 0,
        angularThrust: npc.angularThrust ?? 0,
        lateralThrust: npc.lateralThrust ?? 0,
        longitudinalThrust: npc.longitudinalThrust ?? 0,
        cruiseThrust: npc.cruiseThrust === true,
        lateralCruiseThrust: npc.lateralCruiseThrust ?? 0,
        phase: npc.phase,
        targetAsteroidId: npc.targetAsteroidId,
        laserActive: npc.laserActive,
        ...(npc.oreCollection ? { oreCollection: npc.oreCollection } : {}),
        scanProgress: npc.scanProgress,
        nominalLengthMeters: definition.nominalLengthMeters,
        spriteUrl: definition.sprite.assetUrl,
        spriteAspectRatio: definition.sprite.widthPx / definition.sprite.heightPx,
        hardpoints: definition.sprite.hardpoints,
      },
    ];
  });

  return createLocalSpaceViewModel(
    requireLocalSpace(service).getSnapshot(),
    ship,
    locationName + ' // Mining',
    npcShips,
    selectedNpcId,
    combat
  );
}

export function miningLocationById(
  locationId: string | null,
  world: WorldMap = narrowsSector
): WorldLocation | null {
  if (!locationId) return null;
  const location = world.locations.find((entry) => entry.id === locationId);
  return location?.activities.mine ? location : null;
}

export function salvageLocationById(
  locationId: string | null,
  world: WorldMap = narrowsSector
): WorldLocation | null {
  if (!locationId) return null;
  const location = world.locations.find((entry) => entry.id === locationId);
  return location && (location.activities.salvage || isLogisticsDepotId(location.id))
    ? location
    : null;
}

export function createControllerLocalModel(
  service: LocalSpaceService | null,
  ship: ShipDefinition,
  navigation: NavigationService,
  npcMining: NpcLocalMiningService | null,
  selectedNpcId: string | null = null,
  combat: StrategicCombatSnapshot | null = null,
  world: WorldMap = narrowsSector
) {
  const locationName = miningLocationById(navigation.getSnapshot().currentLocationId, world)?.name;
  return createActiveLocalModel(
    service,
    ship,
    locationName ?? 'Mining Zone',
    npcMining,
    selectedNpcId,
    combat
  );
}
