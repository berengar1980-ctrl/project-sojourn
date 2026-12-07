import { SECURITY_DRONE_SHIP_ID } from '../core/security-drone';
import type { SectorNpcState } from '../core/npc-types';
import type { AsteroidSecurityDrone } from '../systems/operations/asteroid-security-drone';
import { getShipDefinition } from '../systems/ships';

/** Primary field security has a physical body, not a local pirate-traffic entry. */
export function stationedDroneTarget(
  locationId: string,
  drone: AsteroidSecurityDrone | null | undefined,
  id: string
): AsteroidSecurityDrone | undefined {
  return id === 'security-drone:' + locationId && drone?.snapshot().operational
    ? drone
    : undefined;
}

/** Share contact identity and live pose across mining and salvage view models. */
export function stationedDroneContact(
  locationId: string,
  drone: AsteroidSecurityDrone | null | undefined,
  npcs: readonly SectorNpcState[]
) {
  const id = 'security-drone:' + locationId;
  const body = stationedDroneTarget(locationId, drone, id);
  const definition = getShipDefinition(SECURITY_DRONE_SHIP_ID);
  const npc = npcs.find((entry) => entry.id === id);
  if (!body || !definition || !npc || npc.hullHp <= 0) return [];
  return [
    {
      id,
      name: npc.name,
      position: { ...body.position },
      headingRadians: body.headingRadians,
      speed: body.speed,
      phase: 'approaching' as const,
      scanProgress: 0,
      nominalLengthMeters: definition.nominalLengthMeters,
      spriteUrl: definition.sprite.assetUrl,
      spriteAspectRatio: definition.sprite.widthPx / definition.sprite.heightPx,
      hardpoints: definition.sprite.hardpoints,
    },
  ];
}
