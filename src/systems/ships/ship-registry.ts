import type {
  ResolvedShipGameplayStats,
  ShipDefinition,
  ShipHardpoint,
  ShipHardpoints,
  ShipRole,
  ShipUpgradeStage,
} from '../../core/ship-types';
import {
  type CatalogShip,
  selectCatalogShips,
  standardShipCatalog,
  withShipAvailability,
} from '../../data/ships/ship-catalog';
import { careerMk4Ships } from '../../data/ships/career-mk4-ships';
import { pirateClassShips } from '../../data/ships/pirate-class-ships';
import { CAREER_STARTER_SHIP_ID } from '../../core/career-cast';
import { SECURITY_DRONE_SHIP_ID } from '../../core/security-drone';
import { resolveShipGameplayStats } from './ship-stats';
import { shipWithUpgradeStage } from '../../data/ships/ship-upgrade-rules';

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
  const tractorBeams = points.tractorBeams?.length
    ? points.tractorBeams
    : [{ ...mount, id: 'utility-tractor' }];
  const collectionPoints = points.collectionPoints?.length
    ? points.collectionPoints
    : tractorBeams.map((point, index) => ({ ...point, id: 'collection-' + (index + 1) }));
  return {
    ...definition,
    sprite: {
      ...definition.sprite,
      hardpoints: {
        ...points,
        tractorBeams,
        collectionPoints,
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
      hull: { centerX: 48, centerY: 48, radiusX: 63.36, radiusY: 63.36 },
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

// One registry and one hardpoint normalization path for every hull.
const definitions: readonly CatalogShip[] = [
  ...standardShipCatalog,
  ...withShipAvailability([securityDrone, ...pirateClassShips, ...careerMk4Ships], 'special'),
].map((ship) => ({ ...ensureUtilityHardpoints(ship), availability: ship.availability }));

export const DEFAULT_PLAYER_SHIP_ID = CAREER_STARTER_SHIP_ID;
const PREVIOUS_PLAYER_STARTER_SHIP_ID = 'salvage-100m-player-01';
const LEGACY_STARTER_SHIP_ID = 'salvage-100m-variant-01';

/** Preserve the original named hull in a pre-player-catalog career. */
export function starterShipIdForOwnedShips(ownedShipIds: readonly string[]): string {
  if (ownedShipIds.includes(DEFAULT_PLAYER_SHIP_ID)) return DEFAULT_PLAYER_SHIP_ID;
  if (ownedShipIds.includes(LEGACY_STARTER_SHIP_ID)) return LEGACY_STARTER_SHIP_ID;
  if (ownedShipIds.includes(PREVIOUS_PLAYER_STARTER_SHIP_ID))
    return PREVIOUS_PLAYER_STARTER_SHIP_ID;
  return DEFAULT_PLAYER_SHIP_ID;
}

const expandedDefinitions = new Map<string, ShipDefinition>();

export function getShipDefinition(id: string): ShipDefinition | null {
  const cached = expandedDefinitions.get(id);
  if (cached) return cached;
  const exact = definitions.find((definition) => definition.id === id);
  if (exact) return exact;
  const match = /^(.*)-upgrade-([23])$/.exec(id);
  if (!match) return null;
  const base = definitions.find(
    (definition) =>
      definition.id === match[1] &&
      definition.availability !== 'special' &&
      definition.role !== 'allrounder'
  );
  if (!base) return null;
  const expanded = { ...shipWithUpgradeStage(base, Number(match[2]) as ShipUpgradeStage), id };
  expandedDefinitions.set(id, expanded);
  return expanded;
}

/** Upgraded NPC model IDs are resolvable in all world modes and saved checkpoints. */
export function npcUpgradeShipDefinition(
  ship: ShipDefinition,
  stage: ShipUpgradeStage
): ShipDefinition | null {
  const baseId = ship.id.replace(/-upgrade-[23]$/, '').replace(/-mk4$/, '-variant-01');
  return getShipDefinition(stage === 1 ? baseId : baseId + '-upgrade-' + stage);
}

export function getShipGameplayStats(id: string): ResolvedShipGameplayStats | null {
  const definition = getShipDefinition(id);
  return definition ? resolveShipGameplayStats(definition) : null;
}

/** Standard NPC variants; special hulls remain resolvable by their stable IDs. */
export function getNpcShipDefinitions(role?: ShipRole): readonly ShipDefinition[] {
  return selectCatalogShips(definitions, 'npc', role);
}

export function getPlayerShipDefinitions(role?: ShipRole): readonly ShipDefinition[] {
  return selectCatalogShips(definitions, 'player', role);
}

export function getPlayerShipDefinition(id: string): ShipDefinition | null {
  return getPlayerShipDefinitions().find((ship) => ship.id === id) ?? null;
}

export function getShipsByRole(role: ShipRole): readonly ShipDefinition[] {
  return getNpcShipDefinitions(role);
}

/** All ordinary hulls for shared validation and diagnostics, not player selection. */
export function getAllShipDefinitions(): readonly ShipDefinition[] {
  return definitions.filter((definition) => definition.availability !== 'special');
}
