import { DEPOT_TRANSFER_SECONDS, isLogisticsDepotId } from '../core/logistics-depot';
import { getShipDefinition } from '../systems/ships';
import type { LocalPirateTraffic } from '../systems/npcs/npc-local-pirate-service';
import type { SectorNpcState } from '../core/npc-types';
import type { NpcLocalSalvageService } from '../systems/npcs/npc-local-salvage-service';

export function salvageNpcShips(npcSalvage: NpcLocalSalvageService) {
  return npcSalvage.ships.flatMap((npc) => {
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
        targetWreckId: npc.targetWreckId,
        salvageActive: npc.salvageActive,
        scanProgress: npc.scanProgress,
        ...(isLogisticsDepotId(npc.targetWreckId) && npc.workAccumulator > 0
          ? {
              depotTransfer: {
                depotId: npc.targetWreckId!,
                pickup: definition.role === 'freighter',
                progress: Math.min(1, npc.workAccumulator / DEPOT_TRANSFER_SECONDS),
              },
            }
          : {}),
        nominalLengthMeters: definition.nominalLengthMeters,
        spriteUrl: definition.sprite.assetUrl,
        spriteAspectRatio: definition.sprite.widthPx / definition.sprite.heightPx,
        hardpoints: definition.sprite.hardpoints,
      },
    ];
  });
}

/** Pirates in wreck fields use the same ship sprites and native local layer as salvagers. */
export function salvagePirateShips(traffic: LocalPirateTraffic, npcs: readonly SectorNpcState[]) {
  return traffic.snapshot(npcs).flatMap((pirate) => {
    const definition = getShipDefinition(pirate.shipId);
    if (!definition) return [];
    return [
      {
        id: pirate.npcId,
        name: pirate.name,
        ...(pirate.pirateMark && { pirateMark: pirate.pirateMark }),
        position: pirate.position,
        headingRadians: pirate.headingRadians,
        speed: pirate.speed,
        turnRateRadiansPerSecond: pirate.turnRateRadiansPerSecond ?? 0,
        angularThrust: pirate.angularThrust ?? 0,
        lateralThrust: pirate.lateralThrust ?? 0,
        longitudinalThrust: pirate.longitudinalThrust ?? 0,
        cruiseThrust: pirate.cruiseThrust === true,
        lateralCruiseThrust: pirate.lateralCruiseThrust ?? 0,
        phase: 'approaching' as const,
        targetWreckId: null,
        salvageActive: false,
        scanProgress: 0,
        nominalLengthMeters: definition.nominalLengthMeters,
        spriteUrl: definition.sprite.assetUrl,
        spriteAspectRatio: definition.sprite.widthPx / definition.sprite.heightPx,
        hardpoints: definition.sprite.hardpoints,
      },
    ];
  });
}
