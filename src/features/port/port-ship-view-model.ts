import { shipRoleSupports } from '../../core/ship-types';
import { shipMineSlots, shipModuleTierLimit } from '../../data/ships/ship-upgrade-rules';
import type {
  LooseShipComponent,
  ShipComponentType,
  ShipDefinition,
  ShipWeaponHardpoint,
  ShipWeaponMountKind,
  ShipWeaponFamily,
} from '../../core/ship-types';
import type { ShipComponentDefinition } from '../../data/ships/ship-component-catalog';
import { weaponHardpointDescription } from '../../core/weapon-hardpoint-labels';
import {
  getShipComponent,
  salvagedComponentAppraisal,
  type InstalledShipComponents,
} from '../../systems/ships';

export interface PortShipComponentSlotView {
  readonly key: string;
  readonly type: ShipComponentType;
  readonly typeLabel: string;
  readonly index: number;
  readonly componentId: string | null;
  readonly name: string;
  readonly tier: number | null;
  readonly power: number;
  readonly weaponSlot: boolean;
  readonly mountInfo?: string;
  readonly allowedMounts?: readonly ShipWeaponMountKind[];
  readonly allowedFamilies?: readonly ShipWeaponFamily[];
}

export interface PortShipStateInput {
  readonly installed: InstalledShipComponents;
  readonly weaponSlots: number;
  readonly reactorOutput: number;
  readonly combatPowerUsed: number;
  readonly combatPowerFree: number;
  readonly hullMaxHp: number;
  readonly shieldMaxHp: number;
}

export interface PortShipyardLooseComponentView {
  readonly uid: string;
  readonly name: string;
  readonly type: ShipComponentType;
  readonly tier: number;
  readonly cargoTons: number;
  readonly sellValue: number;
  readonly special: boolean;
  readonly modifierLabel: string | null;
  readonly weaponMount?: ShipWeaponMountKind;
  readonly weaponFamily?: ShipWeaponFamily;
}

export interface PortShipyardVariantView {
  readonly id: string;
  readonly type: ShipComponentType;
  readonly name: string;
  readonly tier: number;
  readonly cost: number;
  readonly modifierLabel: string;
}

interface PortShipUpgradeView {
  readonly stage: number;
  readonly cost: number | null;
  readonly designId: string;
  readonly designs: readonly { id: string; name: string }[];
}

export interface PortShipyardStateInput {
  readonly upgrade?: PortShipUpgradeView | undefined;
  readonly loose: readonly LooseShipComponent[];
  readonly variants: readonly ShipComponentDefinition[];
  readonly catalog?: readonly ShipComponentDefinition[];
  readonly ships?: readonly {
    id: string;
    name: string;
    role: string;
    price: number;
    owned: boolean;
    active: boolean;
    spriteUrl: string;
    lengthMeters: number;
    cargoCapacityTons: number;
    speed: number;
    hullMaxHp: number;
    shieldMaxHp: number;
    weaponSlots: number;
    crewBerths: number;
    maxComponentTier: number;
  }[];
}

export interface PortShipyardView {
  readonly upgrade?: PortShipUpgradeView | undefined;
  readonly loose: readonly PortShipyardLooseComponentView[];
  readonly variants: readonly PortShipyardVariantView[];
  readonly catalog: readonly PortShipyardVariantView[];
  readonly ships: readonly {
    id: string;
    name: string;
    role: string;
    price: number;
    owned: boolean;
    active: boolean;
    spriteUrl: string;
    lengthMeters: number;
    cargoCapacityTons: number;
    speed: number;
    hullMaxHp: number;
    shieldMaxHp: number;
    weaponSlots: number;
    crewBerths: number;
    maxComponentTier: number;
  }[];
}

const COMPONENT_LABELS: Readonly<Record<ShipComponentType, string>> = {
  reactor: 'Reaktor',
  engine: 'Antrieb',
  shield: 'Schildgenerator',
  hull: 'Hüllenstruktur (HP)',
  armor: 'Richtungs-Panzerung',
  sensor: 'Sensoren',
  weapon: 'Waffe',
  mine: 'Minen',
  cargo: 'Frachtmodul',
  mining: 'Mining-System',
  salvage: 'Bergungssystem',
  tractor: 'Traktorstrahl',
};

function componentTypesForShip(ship: ShipDefinition): ShipComponentType[] {
  const types: ShipComponentType[] = [
    'reactor',
    'engine',
    'shield',
    'hull',
    'armor',
    'sensor',
    'cargo',
    'mine',
    'tractor',
  ];
  if (shipRoleSupports(ship.role, 'mining')) types.push('mining');
  if (shipRoleSupports(ship.role, 'salvage')) types.push('salvage');
  return types.filter((type) => shipModuleTierLimit(ship, type) > 0 && type !== 'mine');
}

function installedComponentId(
  state: PortShipStateInput,
  type: ShipComponentType,
  index: number
): string | null {
  const ids = state.installed[type];
  if (!ids) return null;
  return ids[index] || null;
}

function componentSlotView(
  type: ShipComponentType,
  index: number,
  componentId: string | null,
  typeLabel: string,
  weaponSlot: boolean,
  mount?: ShipWeaponHardpoint
): PortShipComponentSlotView {
  const definition = componentId ? getShipComponent(type, componentId) : null;
  return {
    key: type + '-' + index,
    type,
    typeLabel,
    index,
    componentId,
    name: definition?.name ?? 'LEER',
    tier: definition?.tier ?? null,
    power: definition?.power ?? 0,
    weaponSlot,
    ...(mount
      ? {
          mountInfo: weaponHardpointDescription(mount).toUpperCase(),
          allowedMounts: mount.allowedMounts,
          allowedFamilies: mount.allowedFamilies,
        }
      : {}),
  };
}

export function componentSlots(
  ship: ShipDefinition,
  state: PortShipStateInput
): PortShipComponentSlotView[] {
  const slots = componentTypesForShip(ship).map((type) =>
    componentSlotView(type, 0, installedComponentId(state, type, 0), COMPONENT_LABELS[type], false)
  );
  for (let index = 0; index < shipMineSlots(ship); index++)
    slots.push(
      componentSlotView(
        'mine',
        index,
        installedComponentId(state, 'mine', index),
        'Minenplatz ' + (index + 1),
        false
      )
    );
  for (let index = 0; index < state.weaponSlots; index += 1) {
    slots.push(
      componentSlotView(
        'weapon',
        index,
        installedComponentId(state, 'weapon', index),
        `Waffenhalterung ${index + 1}`,
        true,
        ship.sprite.hardpoints.weaponMounts?.find((mount) => mount.slotIndex === index)
      )
    );
  }
  return slots;
}

function directionalArmorLabel(component: ShipComponentDefinition): string | null {
  if (!component.armor) return null;
  return Object.entries(component.armor)
    .filter(([, value]) => value > 0)
    .map(([side, value]) => `${side}: −${(value * 100).toLocaleString('de-DE')} %`)
    .join(', ');
}

export function shipyardView(state: PortShipyardStateInput): PortShipyardView {
  return {
    loose: state.loose.map((item) => {
      const definition = getShipComponent(item.type, item.componentId);
      const appraisal = salvagedComponentAppraisal(item.type, item.componentId);
      const modifierLabel =
        definition?.salvageModifier === 'efficiency'
          ? `−${definition.salvageModifierPct ?? 0} % Energie`
          : definition?.salvageModifier === 'damage'
            ? `+${definition.salvageModifierPct ?? 0} % Schaden`
            : definition?.salvageModifier === 'performance'
              ? `+${definition.salvageModifierPct ?? 0} % Leistung`
              : null;
      return {
        uid: item.uid,
        name: definition?.name ?? item.name,
        type: item.type,
        tier: item.tier,
        cargoTons: item.cargoTons,
        sellValue: appraisal.sell,
        special: Boolean(definition?.specialSalvage),
        modifierLabel,
        ...(definition?.weapon
          ? {
              weaponMount: definition.weapon.mount,
              weaponFamily: definition.weapon.family,
            }
          : {}),
      };
    }),
    ships: state.ships ?? [],
    ...(state.upgrade && { upgrade: state.upgrade }),
    catalog: (state.catalog ?? []).map((component) => ({
      id: component.id,
      type: component.type,
      name: component.name,
      tier: component.tier,
      cost: component.cost,
      modifierLabel:
        directionalArmorLabel(component) ??
        (component.salvageModifier === 'efficiency'
          ? `−${component.salvageModifierPct ?? 0} % Energie`
          : component.salvageModifier === 'performance'
            ? `+${component.salvageModifierPct ?? 0} % Leistung`
            : 'Ohne Bonus'),
    })),
    variants: state.variants.map((component) => ({
      id: component.id,
      type: component.type,
      name: component.name,
      tier: component.tier,
      cost: component.cost,
      modifierLabel:
        directionalArmorLabel(component) ??
        (component.salvageModifier === 'efficiency'
          ? `−${component.salvageModifierPct ?? 0} % Energie`
          : `+${component.salvageModifierPct ?? 0} % Schaden`),
    })),
  };
}
