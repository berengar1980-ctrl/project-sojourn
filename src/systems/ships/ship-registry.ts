import type {
  ResolvedShipGameplayStats,
  ShipDefinition,
  ShipHardpoint,
  ShipHardpoints,
  ShipRole,
} from '../../core/ship-types';
import { freighterVariantShips } from '../../data/ships/freighter-variant-ships';
import { careerMk4Ships } from '../../data/ships/career-mk4-ships';
import { minerVariantShips } from '../../data/ships/miner-variant-ships';
import { patrolVariantShips } from '../../data/ships/patrol-variant-ships';
import { playerVariantShips } from '../../data/ships/player-variant-ships';
import { pirateClassShips } from '../../data/ships/pirate-class-ships';
import { salvageVariantShips } from '../../data/ships/salvage-variant-ships';
import { SECURITY_DRONE_SHIP_ID } from '../../core/security-drone';
import { resolveShipGameplayStats } from './ship-stats';

function ensureUtilityHardpoints(definition: ShipDefinition): ShipDefinition {
  const points: ShipHardpoints = definition.sprite.hardpoints;
  const mount: ShipHardpoint = {
    id: 'utility-grapple',
    x: Math.max(0, Math.min(points.sourceWidth, points.pivot.x + points.sourceWidth * 0.24)),
    y: points.pivot.y,
    width: 3,
    layer: 'above',
  };
  const grappleMount: ShipHardpoint = {
    ...mount,
    id: 'utility-grapple',
    layer: 'below',
    x: Math.max(0, Math.min(points.sourceWidth, points.pivot.x - points.sourceWidth * 0.24)),
  };
  return {
    ...definition,
    sprite: {
      ...definition.sprite,
      hardpoints: {
        ...points,
        tractorBeams: points.tractorBeams?.length
          ? points.tractorBeams
          : [{ ...mount, id: 'utility-tractor' }],
        weaponMounts: points.weaponMounts ?? [],
        grapplingHooks: points.grapplingHooks?.length
          ? points.grapplingHooks.map((point) => ({ ...point, layer: 'below' as const }))
          : [grappleMount],
      },
    },
  };
}

/** GC-87 uses the existing round field sprite, with actual omnidirectional mounts. */
const securityDrone: ShipDefinition = {
  id: SECURITY_DRONE_SHIP_ID,
  name: 'GC-87 Sicherheitsdrohne',
  role: 'patrol',
  nominalLengthMeters: 24,
  cargoCapacityTons: 0,
  navigation: { cruiseSpeed: 250 },
  gameplayOverrides: {
    hullPoints: 160,
    shieldModifier: 1.6,
    maxComponentTier: 3,
    crewBerths: 0,
    weaponSlots: 3,
  },
  sprite: {
    assetUrl: '/drones/security-drone-gc87r8.webp',
    widthPx: 96,
    heightPx: 96,
    facing: 'right',
    hardpoints: {
      sourceWidth: 96,
      sourceHeight: 96,
      pivot: { x: 48, y: 48 },
      engines: [],
      maneuverThrusters: [],
      miningLasers: [],
      weaponMounts: [
        {
          id: 'gc87-laser-a',
          slotIndex: 0,
          x: 48,
          y: 24,
          width: 3,
          facing: 'forward',
          allowedMounts: ['turret'],
          allowedFamilies: ['pulse_laser'],
          arcDegrees: 360,
        },
        {
          id: 'gc87-laser-b',
          slotIndex: 1,
          x: 48,
          y: 72,
          width: 3,
          facing: 'forward',
          allowedMounts: ['turret'],
          allowedFamilies: ['pulse_laser'],
          arcDegrees: 360,
        },
        {
          id: 'gc87-missile',
          slotIndex: 2,
          x: 72,
          y: 48,
          width: 3,
          facing: 'forward',
          allowedMounts: ['guided'],
          allowedFamilies: ['guided_missile'],
          arcDegrees: 360,
        },
      ],
      shield: { centerX: 48, centerY: 48, radiusX: 72, radiusY: 72, maxHp: 100, modifier: 1 },
    },
  },
};

type ShipAvailability = 'player' | 'npc' | 'special';

interface RegisteredShip extends ShipDefinition {
  readonly availability: ShipAvailability;
}

function registerShips(
  ships: readonly ShipDefinition[],
  availability: ShipAvailability
): RegisteredShip[] {
  return ships.map((definition) => ({ ...ensureUtilityHardpoints(definition), availability }));
}

// One registry and one hardpoint normalization path for every hull.
const definitions: readonly RegisteredShip[] = [
  ...registerShips(
    [...patrolVariantShips, ...minerVariantShips, ...salvageVariantShips, ...freighterVariantShips],
    'npc'
  ),
  ...registerShips(playerVariantShips, 'player'),
  ...registerShips([securityDrone, ...pirateClassShips, ...careerMk4Ships], 'special'),
];

export const DEFAULT_PLAYER_SHIP_ID = 'salvage-100m-player-01';
const LEGACY_STARTER_SHIP_ID = 'salvage-100m-variant-01';

/** Preserve the original named hull in a pre-player-catalog career. */
export function starterShipIdForOwnedShips(ownedShipIds: readonly string[]): string {
  return ownedShipIds.includes(LEGACY_STARTER_SHIP_ID)
    ? LEGACY_STARTER_SHIP_ID
    : DEFAULT_PLAYER_SHIP_ID;
}

export function getShipDefinition(id: string): ShipDefinition | null {
  return definitions.find((definition) => definition.id === id) ?? null;
}

export function getShipGameplayStats(id: string): ResolvedShipGameplayStats | null {
  const definition = getShipDefinition(id);
  return definition ? resolveShipGameplayStats(definition) : null;
}

/** Standard NPC variants; special hulls remain resolvable by their stable IDs. */
export function getNpcShipDefinitions(): readonly ShipDefinition[] {
  return definitions.filter((definition) => definition.availability === 'npc');
}

export function getPlayerShipDefinitions(): readonly ShipDefinition[] {
  return definitions.filter((definition) => definition.availability === 'player');
}

export function getShipsByRole(role: ShipRole): readonly ShipDefinition[] {
  return getNpcShipDefinitions().filter((definition) => definition.role === role);
}

/** All ordinary hulls for shared validation and diagnostics, not player selection. */
export function getAllShipDefinitions(): readonly ShipDefinition[] {
  return definitions.filter((definition) => definition.availability !== 'special');
}
