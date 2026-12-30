import { shipRoleSupports } from '../../core/ship-types';
import type { ShipComponentType, ShipDefinition, ShipWeaponProfile } from '../../core/ship-types';
import { shipMineSlots, shipModuleTierLimit } from '../../data/ships/ship-upgrade-rules';
import { SHIP_COMPONENT_CATALOG } from '../../data/ships/ship-component-catalog';
import type { InstalledShipComponents } from './ship-component-service';
import { getShipComponent } from './ship-component-service';
import { defaultInstalledShipComponents } from './ship-mining-capability';
import { resolveShipGameplayStats } from './ship-stats';
import {
  isShipCombatWeaponSlotActive,
  shipActiveCombatWeaponMounts,
} from './ship-combat-role-policy';

export type ShipLoadoutSnapshot = Readonly<Record<string, InstalledShipComponents>>;

export interface ShipLoadoutService {
  snapshot(): ShipLoadoutSnapshot;
  get(ship: ShipDefinition): InstalledShipComponents;
  preview(ship: ShipDefinition): InstalledShipComponents;
  canSetSlot(
    ship: ShipDefinition,
    type: ShipComponentType,
    index: number,
    componentId: string | null
  ): boolean;
  setSlot(
    ship: ShipDefinition,
    type: ShipComponentType,
    index: number,
    componentId: string | null
  ): boolean;
}

function cloneInstalled(installed: InstalledShipComponents): InstalledShipComponents {
  const copy: Partial<Record<ShipComponentType, readonly string[]>> = {};
  for (const [type, ids] of Object.entries(installed)) {
    copy[type as ShipComponentType] = [...(ids ?? [])];
  }
  return copy;
}

export function fitsWeaponHardpoint(
  ship: ShipDefinition,
  index: number,
  weapon: ShipWeaponProfile
): boolean {
  if (!isShipCombatWeaponSlotActive(ship, index)) return false;
  const mounts = ship.sprite.hardpoints.weaponMounts;
  if (!mounts) return index < resolveShipGameplayStats(ship).weaponSlots;
  const point = mounts.find((mount) => mount.slotIndex === index);
  if (!point) return false;
  return (
    (!point.allowedMounts || point.allowedMounts.includes(weapon.mount ?? 'turret')) &&
    (!point.allowedFamilies || point.allowedFamilies.includes(weapon.family))
  );
}

export function shipCanFitWeapon(ship: ShipDefinition, weapon: ShipWeaponProfile): boolean {
  const slots = ship.sprite.hardpoints.weaponMounts;
  if (!slots?.length) return resolveShipGameplayStats(ship).weaponSlots > 0;
  return shipActiveCombatWeaponMounts(ship).some((slot) =>
    fitsWeaponHardpoint(ship, slot.slotIndex, weapon)
  );
}

export function shipComponentSlotLimit(ship: ShipDefinition, type: ShipComponentType): number {
  if (shipModuleTierLimit(ship, type) === 0) return 0;
  if (type === 'weapon')
    return (
      ship.sprite.hardpoints.weaponMounts?.length ?? resolveShipGameplayStats(ship).weaponSlots
    );
  if (type === 'mine') return shipMineSlots(ship);
  if (type === 'tractor') return 1;
  if (type === 'mining') return shipRoleSupports(ship.role, 'mining') ? 1 : 0;
  if (type === 'salvage') return shipRoleSupports(ship.role, 'salvage') ? 1 : 0;
  return 1;
}

export function validShipSlotChange(
  ship: ShipDefinition,
  type: ShipComponentType,
  index: number,
  componentId: string | null
): boolean {
  const limit = shipComponentSlotLimit(ship, type);
  if (!Number.isInteger(index) || index < 0 || index >= limit) return false;
  if (!componentId) return true;
  const component = getShipComponent(type, componentId);
  const maxTier = shipModuleTierLimit(ship, type);
  if (!component || component.tier > maxTier) return false;
  if (
    type === 'weapon' &&
    (!component.weapon || !fitsWeaponHardpoint(ship, index, component.weapon))
  ) {
    return false;
  }
  return true;
}

export function createShipLoadoutService(): ShipLoadoutService {
  const byShipId = new Map<string, InstalledShipComponents>();

  function get(ship: ShipDefinition): InstalledShipComponents {
    const existing = byShipId.get(ship.id);
    if (existing) return existing;
    const created = cloneInstalled(defaultInstalledShipComponents(ship));
    byShipId.set(ship.id, created);
    return created;
  }

  return {
    get,
    snapshot() {
      return Object.fromEntries(
        [...byShipId].map(([id, installed]) => [id, cloneInstalled(installed)])
      );
    },
    preview(ship) {
      return cloneInstalled(byShipId.get(ship.id) ?? defaultInstalledShipComponents(ship));
    },
    canSetSlot(ship, type, index, componentId) {
      return validShipSlotChange(ship, type, index, componentId);
    },
    setSlot(ship, type, index, componentId) {
      if (!validShipSlotChange(ship, type, index, componentId)) return false;
      const limit = shipComponentSlotLimit(ship, type);
      const current = cloneInstalled(get(ship));
      const slots = [...(current[type] ?? [])];
      while (slots.length < limit) slots.push('');
      slots[index] = componentId ?? '';
      const next: Partial<Record<ShipComponentType, readonly string[]>> = { ...current };
      next[type] = slots.slice(0, limit);
      byShipId.set(ship.id, next);
      return true;
    },
  };
}

/** Stage installed components against the canonical hull and hardpoint rules. */
export function stageCareerShipLoadouts(
  checkpoint: ShipLoadoutSnapshot,
  ownedShipIds: readonly string[],
  resolveShip: (id: string) => ShipDefinition | null
): ShipLoadoutService {
  if (!checkpoint || typeof checkpoint !== 'object' || Array.isArray(checkpoint)) {
    throw new Error('Invalid ship loadout checkpoint');
  }
  const service = createShipLoadoutService();
  const owned = new Set(ownedShipIds);
  for (const [shipId, installed] of Object.entries(checkpoint)) {
    const ship = resolveShip(shipId);
    if (!ship || !owned.has(shipId) || !installed || typeof installed !== 'object') {
      throw new Error('Invalid ship loadout hull');
    }
    for (const [type, ids] of Object.entries(installed)) {
      if (!Object.hasOwn(SHIP_COMPONENT_CATALOG, type) || !Array.isArray(ids)) {
        throw new Error('Invalid component slots');
      }
      for (const [index, id] of ids.entries()) {
        if (
          index >= shipComponentSlotLimit(ship, type as ShipComponentType) &&
          (id === '' || (type === 'hull' && id === 'hull1'))
        )
          continue;
        if (
          typeof id !== 'string' ||
          !service.setSlot(ship, type as ShipComponentType, index, id || null)
        ) {
          throw new Error('Invalid installed ship component');
        }
      }
    }
  }
  return service;
}
