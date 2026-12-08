import type { SalvageField } from '../core/salvage-types';
import type { SalvageSceneRuntime } from './game-controller-salvage-types';
import type { AsteroidSecurityDrone } from '../systems/operations/asteroid-security-drone';
import { stationedDroneTarget } from './game-controller-field-drone-contact';
import type { NpcLocalSalvageService } from '../systems/npcs/npc-local-salvage-service';
import type { LocalPirateTraffic } from '../systems/npcs/npc-local-pirate-service';
import type { SalvageLocalSpaceService } from '../systems/salvage/salvage-local-space-service';
import { salvageFieldCombatArena } from '../systems/combat/field-combat-arena';
import type { SectorNpcState } from '../core/npc-types';
import type { WorldPoint } from '../core/world-types';
import type { CombatVisualAsteroid } from '../systems/combat/strategic-combat-types';

export interface SalvageNpcAttackArena {
  readonly width: number;
  readonly height: number;
  readonly attackerPosition: WorldPoint;
  readonly defenderPosition: WorldPoint;
  readonly defenderHeadingRadians?: number;
  readonly defenderVelocity?: WorldPoint;
  readonly attackerVelocity?: WorldPoint;
  readonly attackerHeadingRadians?: number;
  readonly asteroids?: readonly CombatVisualAsteroid[];
  readonly obstacles?: readonly {
    readonly id: string;
    readonly position: WorldPoint;
    readonly radius: number;
  }[];
}

interface SalvageNpcAttackOptions {
  readonly sectorNpcs: readonly SectorNpcState[];
  readonly onAttackNpc?: (
    id: string,
    arena: SalvageNpcAttackArena,
    playerInitiated?: boolean
  ) => void;
}

/** Reuse the native PvP arena for player attacks on salvagers and pirates. */
export function attackSalvageNpc(
  options: SalvageNpcAttackOptions,
  field: SalvageField,
  service: SalvageLocalSpaceService,
  salvage: NpcLocalSalvageService,
  pirates: LocalPirateTraffic,
  id: string,
  playerInitiated = true,
  drone?: AsteroidSecurityDrone
): void {
  const stationed = stationedDroneTarget(field.sourceLocationId, drone, id);
  const target =
    salvage.ships.find((entry) => entry.npcId === id) ??
    pirates.snapshot(options.sectorNpcs).find((entry) => entry.npcId === id) ??
    stationed;
  if (!target) return;
  const playerShip = service.getSnapshot().ship;
  options.onAttackNpc?.(
    id,
    {
      ...salvageFieldCombatArena(field),
      attackerPosition: { ...playerShip.position },
      defenderPosition: { ...target.position },
      attackerHeadingRadians: playerShip.headingRadians,
      defenderHeadingRadians: target.headingRadians,
      defenderVelocity: stationed?.velocity ?? {
        x: Math.cos(target.headingRadians) * target.speed,
        y: Math.sin(target.headingRadians) * target.speed,
      },
      attackerVelocity: {
        x: Math.cos(playerShip.headingRadians) * playerShip.speed,
        y: Math.sin(playerShip.headingRadians) * playerShip.speed,
      },
    },
    playerInitiated
  );
}

export function attackSceneNpc(
  context: SalvageSceneRuntime,
  id: string,
  playerInitiated = true
): void {
  attackSalvageNpc(
    context.options,
    context.field,
    context.service,
    context.npcSalvage,
    context.pirates,
    id,
    playerInitiated,
    context.drone
  );
}
