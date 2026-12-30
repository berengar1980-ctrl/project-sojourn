import type { ShipInsignia } from '../../core/ship-insignia';
import type { CargoMarketScanner } from '../../systems/economy/cargo-market-scanner';
import type { NpcCombatMovementMode } from '../../core/npc-types';
import type { ShipDefinition, ShipHardpoints } from '../../core/ship-types';
import type {
  LocationActivities,
  LocationKind,
  PlanetBiome,
  PlanetRingStyle,
  StationType,
  StarBody,
  WorldLocation,
  WorldMap,
  WorldPoint,
} from '../../core/world-types';
import type { NavigationSnapshot } from '../../systems/navigation/navigation-types';
import type { RoutePlan } from '../../systems/navigation/route-planner';
import type { FuelRoutePlan } from '../../systems/navigation/fuel-route-planner';

export interface StarMapLocationView {
  readonly id: string;
  readonly name: string;
  readonly kind: LocationKind;
  readonly position: WorldPoint;
  readonly radius: number;
  readonly orbitRadius?: number;
  readonly parentLocationId?: string;
  readonly planetBiome?: PlanetBiome;
  readonly ringStyle?: PlanetRingStyle;
  readonly stationType?: StationType;
  readonly showOrbit?: boolean;
  readonly spriteUrl?: string;
  readonly description: string;
  readonly activities: LocationActivities;
  readonly dangerLevel: 0 | 1 | 2 | 3;
  readonly isCurrent: boolean;
  readonly isSelected: boolean;
}

export interface NpcShipMapView {
  readonly careerCharacter?: {
    readonly portraitUrl: string;
    readonly shipName: string;
    readonly hullName: string;
  };
  readonly insignia?: ShipInsignia;
  readonly id: string;
  readonly name: string;
  /** The true station/planet where the NPC is docked or holding position. */
  readonly locationId?: string;
  readonly job: 'freighter' | 'miner' | 'salvager' | 'patrol' | 'pirate';
  readonly factionId?: 'civilian' | 'pirates' | 'pirates2';
  readonly pirateMark?: 'broken-spear' | 'black-tide';
  readonly position: WorldPoint;
  readonly headingRadians: number;
  readonly isTravelling: boolean;
  readonly activity: string;
  readonly combatMode: NpcCombatMovementMode | null;
  readonly nominalLengthMeters: number;
  readonly spriteUrl: string;
  readonly spriteAspectRatio: number;
  readonly hardpoints: ShipHardpoints;
  readonly isSelected?: boolean;
  readonly isPursuitTarget?: boolean;
  readonly isBountyTarget?: boolean;
  readonly isInspectionTarget?: boolean;
}

export interface PlayerShipMapView {
  readonly insignia?: ShipInsignia;
  readonly role?: ShipDefinition['role'];
  readonly name: string;
  readonly position: WorldPoint;
  readonly headingRadians: number;
  readonly turnRateRadiansPerSecond: number;
  readonly angularThrust: number;
  readonly lateralThrust: number;
  readonly isTravelling: boolean;
  readonly speed: number;
  readonly nominalLengthMeters: number;
  readonly spriteUrl: string;
  readonly spriteAspectRatio: number;
  readonly hardpoints: ShipHardpoints;
}

export interface StarMapFuelView {
  readonly fuel: number;
  readonly capacity: number;
  readonly fuelPerHundred: number;
  readonly emergencyQuote?: { readonly units: number; readonly cost: number };
  readonly planned: FuelRoutePlan | null;
  readonly unreachable: boolean;
  readonly estimatedSeconds?: number;
  readonly personalRisk?: {
    readonly tier: 'low' | 'medium' | 'high';
    readonly score: number;
    readonly contactCount: number;
    readonly worldDanger: number;
  };
}

export type WorldEventKind = 'trade' | 'mining' | 'salvage' | 'patrol' | 'blockade' | 'distress';

export interface StarMapWorldEvent {
  readonly id: string;
  readonly kind: WorldEventKind;
  readonly freight?: 'contract' | 'distress' | 'delivery';
  readonly title: string;
  readonly detail: string;
  readonly locationId: string | null;
  readonly dangerLevel: 0 | 1 | 2 | 3;
}

export interface DepotMapView {
  readonly id: string;
  readonly name: string;
  readonly stock: number;
  readonly resources: readonly {
    readonly id: string;
    readonly name: string;
    readonly quantity: number;
  }[];
  readonly occupiedSlots: number;
  readonly slots: number;
  readonly playerState: 'none' | 'waiting' | 'licensed';
  readonly remaining?: number;
  readonly expiresIn?: number;
  readonly outstanding?: boolean;
  readonly grantSerial?: number;
}

export interface StarMapViewModel {
  readonly depots?: readonly DepotMapView[];
  readonly worldEvents?: readonly StarMapWorldEvent[];
  readonly fuelStatus?: StarMapFuelView;
  readonly worldId: string;
  readonly title: string;
  readonly cargoScanner?: CargoMarketScanner;
  readonly width: number;
  readonly height: number;
  readonly star: StarBody;
  readonly locations: readonly StarMapLocationView[];
  readonly regions: WorldMap['regions'];
  readonly defaultDangerLevel?: WorldMap['defaultDangerLevel'];
  readonly npcShips: readonly NpcShipMapView[];
  readonly route: RoutePlan | null;
  readonly playerShip: PlayerShipMapView;
  readonly navigation: NavigationSnapshot;
}

export function createStarMapViewModel(
  world: WorldMap,
  navigation: NavigationSnapshot,
  ship: ShipDefinition,
  npcShips: readonly NpcShipMapView[] = [],
  selectedNpcId: string | null = null,
  dynamicLocations: readonly WorldLocation[] = []
): StarMapViewModel {
  return {
    worldId: world.id,
    title: world.name,
    width: world.width,
    height: world.height,
    star: world.star,
    regions: world.regions,
    defaultDangerLevel: world.defaultDangerLevel,
    npcShips: npcShips.map((npc) => ({
      ...npc,
      isSelected: npc.id === selectedNpcId,
      isPursuitTarget: npc.id === navigation.pursuitTargetId,
    })),
    route: navigation.activeRoute ?? navigation.previewRoute,
    navigation,
    playerShip: {
      role: ship.role,
      name: ship.name,
      position: navigation.currentPosition,
      headingRadians: navigation.headingRadians,
      turnRateRadiansPerSecond: navigation.turnRateRadiansPerSecond,
      angularThrust: navigation.angularThrust,
      lateralThrust: navigation.lateralThrust,
      isTravelling: navigation.isTravelling,
      speed: navigation.speed,
      ...(ship.insignia ? { insignia: ship.insignia } : {}),
      nominalLengthMeters: ship.nominalLengthMeters,
      spriteUrl: ship.sprite.assetUrl,
      spriteAspectRatio: ship.sprite.widthPx / ship.sprite.heightPx,
      hardpoints: ship.sprite.hardpoints,
    },
    locations: [...world.locations, ...dynamicLocations].map((location) => ({
      ...location,
      isCurrent: location.id === navigation.currentLocationId,
      isSelected: location.id === navigation.selectedDestinationId,
    })),
  };
}
