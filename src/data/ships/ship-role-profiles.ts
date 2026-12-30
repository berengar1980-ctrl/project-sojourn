import type {
  ShipDefinition,
  ShipGameplayProfile,
  ShipRole,
  ShipStationDefinition,
} from '../../core/ship-types';

/** Ordinary hull defaults; individual hulls may override these values. */
export const STANDARD_HULL_DEFAULTS: Readonly<
  Record<ShipRole, Pick<ShipDefinition, 'cargoCapacityTons' | 'navigation'>>
> = {
  allrounder: { cargoCapacityTons: 30, navigation: { cruiseSpeed: 300 } },
  patrol: { cargoCapacityTons: 120, navigation: { cruiseSpeed: 220 } },
  mining: { cargoCapacityTons: 360, navigation: { cruiseSpeed: 220 } },
  salvage: { cargoCapacityTons: 500, navigation: { cruiseSpeed: 220 } },
  freighter: { cargoCapacityTons: 900, navigation: { cruiseSpeed: 195 } },
};

const COMMON_STATIONS = [
  { id: 'helm', skill: 'piloting' },
  { id: 'sensor_station', skill: 'sensors' },
  { id: 'weapon_station', skill: 'weapons' },
  { id: 'engine_room', skill: 'engineering' },
] as const satisfies readonly ShipStationDefinition[];

const ROLE_PROFILES: Readonly<Record<ShipRole, ShipGameplayProfile>> = {
  allrounder: {
    combatBaseSpeed: 120,
    combatTurnRate: 1.15,
    combatAcceleration: 48,
    hullPoints: 45,
    shieldModifier: 0.45,
    fuelCapacity: 110,
    fuelUse: 0.6,
    weaponSlots: 0,
    crewBerths: 3,
    maxComponentTier: 1,
    stations: [
      ...COMMON_STATIONS,
      { id: 'cargo_control', skill: 'logistics' },
      { id: 'mining_station', skill: 'mining' },
      { id: 'salvage_control', skill: 'salvage' },
    ],
    specialCargo: null,
  },
  freighter: {
    combatBaseSpeed: 69,
    hullPoints: 115,
    shieldModifier: 1,
    fuelCapacity: 150,
    fuelUse: 0.82,
    weaponSlots: 4,
    crewBerths: 5,
    maxComponentTier: 3,
    stations: [...COMMON_STATIONS, { id: 'cargo_control', skill: 'logistics' }],
    specialCargo: null,
  },
  mining: {
    hullPoints: 72,
    shieldModifier: 0.875,
    fuelCapacity: 145,
    fuelUse: 0.86,
    weaponSlots: 3,
    crewBerths: 5,
    maxComponentTier: 3,
    stations: [...COMMON_STATIONS, { id: 'mining_station', skill: 'mining' }],
    specialCargo: { kind: 'mining' },
  },
  salvage: {
    hullPoints: 82,
    shieldModifier: 0.8125,
    fuelCapacity: 155,
    fuelUse: 0.88,
    weaponSlots: 3,
    crewBerths: 5,
    maxComponentTier: 3,
    stations: [...COMMON_STATIONS, { id: 'salvage_control', skill: 'salvage' }],
    specialCargo: { kind: 'salvage' },
  },
  patrol: {
    hullPoints: 96,
    shieldModifier: 1.1875,
    fuelCapacity: 140,
    fuelUse: 0.98,
    weaponSlots: 6,
    crewBerths: 5,
    maxComponentTier: 3,
    stations: [...COMMON_STATIONS, { id: 'damage_control', skill: 'engineering' }],
    specialCargo: null,
  },
};

export function getShipRoleProfile(role: ShipRole): ShipGameplayProfile {
  return ROLE_PROFILES[role];
}

/** Manning uses the same fixed role stations as resolved ship gameplay stats. */
export function shipCrewCapacity(ship: ShipDefinition): number {
  const profile = getShipRoleProfile(ship.role);
  return Math.max(1, Math.min(profile.crewBerths, profile.stations.length));
}
