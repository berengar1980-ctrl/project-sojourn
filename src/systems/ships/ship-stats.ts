import { SECURITY_DRONE_SHIP_ID } from '../../core/security-drone';
import type {
  ResolvedShipGameplayStats,
  ShipDefinition,
  ShipGameplayProfile,
} from '../../core/ship-types';
import {
  SHIP_UPGRADE_RULES,
  shipUpgradeStage,
  shipModuleTierLimit,
} from '../../data/ships/ship-upgrade-rules';
import { getShipRoleProfile } from '../../data/ships/ship-role-profiles';
import {
  pilotingTravelSpeedMultiplier,
  pilotingTurnRateMultiplier,
} from '../crew/crew-skill-effects';
import {
  componentHullBonus,
  componentShieldBonus,
  engineSpeedMultiplier,
} from './ship-component-service';
import type { InstalledShipComponents } from './ship-component-service';
import { shipActiveCombatWeaponMounts } from './ship-combat-role-policy';

export function resolveShipGameplayStats(ship: ShipDefinition): ResolvedShipGameplayStats {
  const role = getShipRoleProfile(ship.role);
  const overrides = ship.gameplayOverrides;
  const rules = SHIP_UPGRADE_RULES[shipUpgradeStage(ship)];
  const base = { ...role, ...overrides };

  return {
    ...base,
    hullPoints: Math.round(base.hullPoints * rules.hull),
    shieldModifier: base.shieldModifier * rules.shield,
    fuelCapacity: Math.round(base.fuelCapacity * rules.fuel),
    maxComponentTier: shipModuleTierLimit(ship),
    weaponSlots: ship.sprite.hardpoints.weaponMounts
      ? shipActiveCombatWeaponMounts(ship).length
      : role.weaponSlots,
    stations: role.stations,
    specialCargo:
      overrides && 'specialCargo' in overrides
        ? (overrides.specialCargo ?? null)
        : role.specialCargo,
    cargoCapacityTons: Math.round(ship.cargoCapacityTons * rules.cargo),
    cruiseSpeed: ship.navigation.cruiseSpeed,
  };
}

/** Canonical combat movement values for either player or NPCs in the same hull. */
export function resolveShipCombatMovementStats(
  ship: ShipDefinition,
  installed?: InstalledShipComponents,
  pilotingSkill = 0
): {
  readonly combatSpeed: number;
  readonly omnidirectional?: boolean;
  readonly turnRateRadiansPerSecond: number;
  readonly accelerationMetersPerSecond2: number;
} {
  const normalBaseSpeed = Math.max(78, Math.min(160, ship.navigation.cruiseSpeed * 0.28));
  const baseSpeed =
    ship.gameplayOverrides?.combatBaseSpeed ??
    getShipRoleProfile(ship.role).combatBaseSpeed ??
    normalBaseSpeed;
  const patrolSpeedFactor = ship.role === 'patrol' ? 1.3 : 1;
  const drive = installed ? engineSpeedMultiplier(installed) : 1;
  const crewSpeed = pilotingTravelSpeedMultiplier(pilotingSkill);
  const crewTurn = pilotingTurnRateMultiplier(pilotingSkill);
  const role = getShipRoleProfile(ship.role);
  const acceleration =
    role.combatAcceleration ?? Math.max(20, Math.min(38, 46 - ship.nominalLengthMeters * 0.18));
  return {
    combatSpeed: Math.round(baseSpeed * patrolSpeedFactor * drive * crewSpeed),
    ...(ship.id === SECURITY_DRONE_SHIP_ID ? { omnidirectional: true } : {}),
    turnRateRadiansPerSecond:
      (role.combatTurnRate ??
        Math.max(0.4, Math.min(0.86, 1.02 - ship.nominalLengthMeters * 0.006))) *
      drive *
      crewTurn,
    accelerationMetersPerSecond2: acceleration * (1 + (drive - 1) * 0.5),
  };
}

/** Unboosted local travel uses the same hull speed as ordinary combat thrust. */
export function resolveShipLocalCruiseSpeed(
  ship: ShipDefinition,
  installed?: InstalledShipComponents,
  pilotingSkill = 0
): number {
  return resolveShipCombatMovementStats(ship, installed, pilotingSkill).combatSpeed;
}

export function shipShieldMaxHp(
  ship: ShipDefinition,
  baseShieldHp = ship.sprite.hardpoints.shield.maxHp
): number {
  const stats = resolveShipGameplayStats(ship);
  return Math.max(1, Math.round(baseShieldHp * stats.shieldModifier));
}

export function shipHullMaxHp(ship: ShipDefinition, hullBonus = 0): number {
  return Math.max(1, Math.round(resolveShipGameplayStats(ship).hullPoints + hullBonus));
}

/** The same installed components and engineering effect set both local and combat capacity. */
export function resolveShipDurability(
  ship: ShipDefinition,
  installed: InstalledShipComponents,
  shieldStrengthMultiplier: number
): { readonly hullMaxHp: number; readonly shieldMaxHp: number } {
  return {
    hullMaxHp: shipHullMaxHp(ship, componentHullBonus(installed)),
    shieldMaxHp: Math.max(
      1,
      Math.round(
        (shipShieldMaxHp(ship) + componentShieldBonus(installed)) * shieldStrengthMultiplier
      )
    ),
  };
}

export function shipRoleGameplayProfile(ship: ShipDefinition): ShipGameplayProfile {
  return getShipRoleProfile(ship.role);
}
