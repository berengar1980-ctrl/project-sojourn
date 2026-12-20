// Model families are independent of stable gameplay IDs, including old campaign saves.
// A null model is deliberate: do not substitute a different weapon type silently.
export const unvanquishedWeapons = {
  blaster: { size: 0.16, rotation: [0, -90, 0] },
  rifle: { size: 0.43, rotation: [0, -90, 0] },
  shotgun: { size: 0.48, rotation: [0, -90, 0] },
  lgun: { size: 0.45, rotation: [0, -90, 0] },
  mdriver: { size: 0.52, rotation: [0, -90, 0] },
  chaingun: { size: 0.48, rotation: [0, -90, 0] },
  prifle: { size: 0.43, rotation: [0, -90, 0] },
  flamer: { size: 0.48, rotation: [0, 90, 180] },
  lcannon: { size: 0.55, rotation: [0, -90, 0] },
  psaw: { size: 0.42, rotation: [0, -90, 0] },
};

export const weaponModels = {
  ...unvanquishedWeapons,
  revolver: {
    size: 0.16,
    rotation: [0, 90, 0],
    path: 'boarding/gun-revolver.glb',
    pose: 'blaster',
    muzzleEnd: 'min',
  },
  machete: {
    size: 0.32,
    rotation: [0, -90, 0],
    path: 'boarding/boarding-machete.glb',
    pose: 'psaw',
  },
};

// These are actual Sojourn profile IDs; variants share geometry, not combat statistics.
export const rangedWeaponModels = {
  sidearm: 'blaster',
  rifle: 'rifle',
  shotgun: 'shotgun',
  breacher: 'rifle',
  laspistol: 'blaster',
  lasgun: 'lgun',
  hotshot_laspistol: 'blaster',
  hotshot_lasgun: 'lgun',
  autopistol: 'blaster',
  autogun: 'rifle',
  stub_revolver: 'revolver',
  naval_pistol: 'blaster',
  bolt_pistol: null,
  boltgun: 'chaingun',
  plasma_pistol: 'blaster',
  plasma_gun: 'prifle',
  melta_pistol: null,
  melta_gun: 'lcannon',
  hand_flamer: null,
  flamer: 'flamer',
  needle_pistol: null,
  needle_rifle: 'mdriver',
  laslock: 'lgun',
  off_laspistol: 'blaster',
  off_autopistol: 'blaster',
};

export const retiredPersonalRangedIds = Object.keys(rangedWeaponModels).filter(
  (id) => rangedWeaponModels[id] === null
);

export const meleeWeaponModels = {
  knife: 'machete',
  baton: null,
  'breaching-tool': 'psaw',
  combat_knife: 'machete',
  mono_knife: 'machete',
  chainsword_short: 'psaw',
  power_axe: null,
  power_sword: 'machete',
  shock_maul: null,
  shock_baton: null,
  void_hatchet: null,
  dueling_blade: 'machete',
};

function resolveModel(id, catalog) {
  if (typeof id !== 'string') return null;
  const base = id.startsWith('salvage_')
    ? Object.keys(catalog)
        .sort((a, b) => b.length - a.length)
        .find((key) => id.startsWith('salvage_' + key + '_'))
    : id;
  return Object.hasOwn(catalog, base) ? catalog[base] : null;
}

export const rangedVisual = (id) => resolveModel(id, rangedWeaponModels);
export const meleeVisual = (id) => resolveModel(id, meleeWeaponModels);

export function weaponAnimationProfile(id, mode) {
  const pose = weaponModels[id]?.pose ?? id ?? (mode === 'melee' ? 'psaw' : 'rifle');
  const attack =
    mode === 'melee' ? 'psaw_attack' : pose === 'blaster' ? 'blaster_attack' : 'attack';
  return { pose: pose + '_delta', attack };
}
