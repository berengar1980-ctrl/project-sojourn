import type { BoardingMeleeProfile, BoardingWeaponProfile } from '../../core/boarding-types';
import { retiredPersonalRangedIds } from '../../data/boarding/personal-weapon-visuals.js';
export { retiredPersonalRangedIds } from '../../data/boarding/personal-weapon-visuals.js';

/** Voidbound's explicit tactical profiles (including special salvage variants). */
const allPersonalRangedProfiles: Readonly<Record<string, BoardingWeaponProfile>> = {
  laspistol: {
    id: 'laspistol',
    name: 'Laserpistole',
    range: 3,
    hitBonus: 3,
    damage: 3,
    armorPenetration: 0,
    spread: 4,
    canSuppress: false,
    meleeBonus: 5,
  },
  lasgun: {
    id: 'lasgun',
    name: 'Lasergewehr',
    range: 6,
    hitBonus: 6,
    damage: 4,
    armorPenetration: 0,
    spread: 3,
    canSuppress: true,
    meleeBonus: 0,
  },
  hotshot_laspistol: {
    id: 'hotshot_laspistol',
    name: 'Hot-shot Laspistol',
    range: 3,
    hitBonus: 8,
    damage: 4,
    armorPenetration: 1,
    spread: 2,
    canSuppress: false,
    meleeBonus: 5,
    piercing: { maxArmor: 1, bonusDamage: 1 },
  },
  hotshot_lasgun: {
    id: 'hotshot_lasgun',
    name: 'Hot-shot Lasgun',
    range: 6,
    hitBonus: 10,
    damage: 5,
    armorPenetration: 2,
    spread: 2,
    canSuppress: true,
    meleeBonus: 0,
    piercing: { maxArmor: 1, bonusDamage: 1 },
  },
  autopistol: {
    id: 'autopistol',
    name: 'Autopistole',
    range: 3,
    hitBonus: 0,
    damage: 3,
    armorPenetration: 0,
    spread: 7,
    canSuppress: false,
    meleeBonus: 6,
  },
  autogun: {
    id: 'autogun',
    name: 'Autogewehr',
    range: 5,
    hitBonus: 0,
    damage: 4,
    armorPenetration: 0,
    spread: 5,
    canSuppress: true,
    meleeBonus: 0,
  },
  stub_revolver: {
    id: 'stub_revolver',
    name: 'Stub-Revolver',
    range: 3,
    hitBonus: 2,
    damage: 3,
    armorPenetration: 0,
    spread: 5,
    canSuppress: false,
    meleeBonus: 5,
  },
  naval_pistol: {
    id: 'naval_pistol',
    name: 'Naval-Pistole',
    range: 3,
    hitBonus: 3,
    damage: 4,
    armorPenetration: 0,
    spread: 5,
    canSuppress: false,
    meleeBonus: 5,
  },
  shotgun: {
    id: 'shotgun',
    name: 'Combat Shotgun',
    range: 3,
    hitBonus: 12,
    damage: 5,
    armorPenetration: 0,
    spread: 6,
    canSuppress: false,
    meleeBonus: 0,
  },
  bolt_pistol: {
    id: 'bolt_pistol',
    name: 'Boltpistole',
    range: 3,
    hitBonus: 2,
    damage: 5,
    armorPenetration: 1,
    spread: 5,
    canSuppress: false,
    meleeBonus: 5,
  },
  boltgun: {
    id: 'boltgun',
    name: 'Schweres Maschinengewehr',
    range: 5,
    hitBonus: 4,
    damage: 6,
    armorPenetration: 1,
    spread: 4,
    canSuppress: true,
    meleeBonus: 0,
  },
  plasma_pistol: {
    id: 'plasma_pistol',
    name: 'Schwere Energiepistole',
    range: 3,
    hitBonus: 0,
    damage: 7,
    armorPenetration: 2,
    spread: 5,
    canSuppress: false,
    meleeBonus: 4,
  },
  plasma_gun: {
    id: 'plasma_gun',
    name: 'Impulsgewehr',
    range: 4,
    hitBonus: 2,
    damage: 8,
    armorPenetration: 2,
    spread: 4,
    canSuppress: false,
    meleeBonus: 0,
  },
  melta_pistol: {
    id: 'melta_pistol',
    name: 'Melterpistole',
    range: 2,
    hitBonus: 6,
    damage: 8,
    armorPenetration: 3,
    spread: 3,
    canSuppress: false,
    meleeBonus: 5,
  },
  melta_gun: {
    id: 'melta_gun',
    name: 'Schwere Energiekanone',
    range: 2,
    hitBonus: 6,
    damage: 9,
    armorPenetration: 3,
    spread: 3,
    canSuppress: false,
    meleeBonus: 0,
  },
  hand_flamer: {
    id: 'hand_flamer',
    name: 'Handflamer',
    range: 2,
    hitBonus: 12,
    damage: 4,
    armorPenetration: 0,
    spread: 0,
    canSuppress: true,
    meleeBonus: 0,
    spreadMode: 'cone',
  },
  flamer: {
    id: 'flamer',
    name: 'Flammenwerfer',
    range: 3,
    hitBonus: 12,
    damage: 6,
    armorPenetration: 0,
    spread: 0,
    canSuppress: true,
    meleeBonus: 0,
    spreadMode: 'cone',
  },
  needle_pistol: {
    id: 'needle_pistol',
    name: 'Nadelpistole',
    range: 3,
    hitBonus: 10,
    damage: 4,
    armorPenetration: 2,
    spread: 1,
    canSuppress: false,
    meleeBonus: 5,
  },
  needle_rifle: {
    id: 'needle_rifle',
    name: 'Präzisionsgewehr',
    range: 6,
    hitBonus: 12,
    damage: 5,
    armorPenetration: 2,
    spread: 1,
    canSuppress: false,
    meleeBonus: 0,
  },
  laslock: {
    id: 'laslock',
    name: 'Laslock',
    range: 6,
    hitBonus: 2,
    damage: 3,
    armorPenetration: 0,
    spread: 4,
    canSuppress: false,
    meleeBonus: 0,
  },
  off_laspistol: {
    id: 'off_laspistol',
    name: 'Kompakte Laserpistole',
    range: 3,
    hitBonus: 4,
    damage: 3,
    armorPenetration: 0,
    spread: 4,
    canSuppress: false,
    meleeBonus: 6,
  },
  off_autopistol: {
    id: 'off_autopistol',
    name: 'Kompakte Autopistole',
    range: 3,
    hitBonus: 1,
    damage: 2,
    armorPenetration: 0,
    spread: 7,
    canSuppress: false,
    meleeBonus: 6,
  },
};

// Keep unsupported historical profiles readable for saves, but exclude them from
// the current equipment catalog. Existing IDs and numeric profiles are not migrated.
const retiredRanged = new Set<string>(retiredPersonalRangedIds);
export const personalRangedProfiles: Readonly<Record<string, BoardingWeaponProfile>> =
  Object.fromEntries(
    Object.entries(allPersonalRangedProfiles).filter(([id]) => !retiredRanged.has(id))
  );

export function knownPersonalRangedId(id: string): boolean {
  return Object.hasOwn(allPersonalRangedProfiles, id);
}

export const personalMeleeProfiles: Readonly<Record<string, BoardingMeleeProfile>> = {
  combat_knife: {
    id: 'combat_knife',
    name: 'Kompakte Kampfsäge',
    hitBonus: 12,
    damage: 3,
    armorPenetration: 0,
  },
  mono_knife: {
    id: 'mono_knife',
    name: 'Monomesser',
    hitBonus: 10,
    damage: 4,
    armorPenetration: 1,
  },
  chainsword_short: {
    id: 'chainsword_short',
    name: 'Motorisierte Kampfsäge',
    hitBonus: 2,
    damage: 6,
    armorPenetration: 1,
  },
  power_axe: {
    id: 'power_axe',
    name: 'Energieaxt',
    hitBonus: 0,
    damage: 8,
    armorPenetration: 3,
  },
  power_sword: {
    id: 'power_sword',
    name: 'Energieschwert',
    hitBonus: 4,
    damage: 9,
    armorPenetration: 3,
  },
  shock_maul: {
    id: 'shock_maul',
    name: 'Schockstab',
    hitBonus: 7,
    damage: 4,
    armorPenetration: 0,
  },
  shock_baton: {
    id: 'shock_baton',
    name: 'Schlagstock mit Schockfeld',
    hitBonus: 8,
    damage: 3,
    armorPenetration: 0,
  },
  void_hatchet: {
    id: 'void_hatchet',
    name: 'Void-Beil',
    hitBonus: 3,
    damage: 4,
    armorPenetration: 0,
  },
  dueling_blade: {
    id: 'dueling_blade',
    name: 'Duellklinge',
    hitBonus: 10,
    damage: 4,
    armorPenetration: 0,
  },
};

export function personalRangedProfile(itemId: string | null): BoardingWeaponProfile {
  const id = itemId ?? 'off_autopistol';
  const baseId = id.startsWith('salvage_')
    ? Object.keys(allPersonalRangedProfiles)
        .sort((first, second) => second.length - first.length)
        .find((key) => id.startsWith('salvage_' + key + '_'))
    : id;
  const base = allPersonalRangedProfiles[baseId ?? ''] ?? allPersonalRangedProfiles.off_autopistol!;
  if (!baseId || !id.startsWith('salvage_')) return base;
  if (!id.endsWith('_power')) return { ...base, id, name: base.name + ' – Kalibriert' };
  return {
    ...base,
    id,
    name: base.name + ' – Überarbeitet',
    damage: Math.min(10, base.damage + 1),
    hitBonus: base.hitBonus + 1,
  };
}

export function personalMeleeProfile(itemId: string | null): BoardingMeleeProfile {
  return personalMeleeProfiles[itemId ?? ''] ?? personalMeleeProfiles.combat_knife!;
}
