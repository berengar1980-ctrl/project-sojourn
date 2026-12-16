'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const catalog = loadStandaloneTypeScriptModule(root, 'src/data/ships/ship-component-catalog.ts');
const weaponCombat = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/ship-weapon-service.ts'
);
const mineCatalog = loadStandaloneTypeScriptModule(root, 'src/data/combat/ship-mines.ts');
const mineDetection = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/mine-detection-service.ts'
);
const mineDamage = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/mine-damage-service.ts'
);

const weapons = catalog.SHIP_COMPONENT_CATALOG.weapon ?? [];
const expectedFamilies = [
  'pulse_laser',
  'front_repeater',
  'flux_projector',
  'plasma_battery',
  'guided_missile',
  'ion_laser',
  'ion_cannon',
  'autocannon',
  'railgun',
  'he_missile',
];

assert.equal(weapons.length, expectedFamilies.length * 9, 'every weapon family needs Mk I-IX');

for (const family of expectedFamilies) {
  const variants = weapons
    .filter((component) => component.weapon?.family === family)
    .sort((left, right) => left.tier - right.tier);

  assert.deepEqual(
    variants.map((component) => component.tier),
    [1, 2, 3, 4, 5, 6, 7, 8, 9],
    family + ' must contain Mk I through Mk IX'
  );

  for (let index = 1; index < variants.length; index += 1) {
    const previous = variants[index - 1].weapon;
    const current = variants[index].weapon;
    assert(
      current.shieldDamage + current.hullDamage > previous.shieldDamage + previous.hullDamage,
      family + ' must gain raw damage every Mk'
    );
    assert(current.rangeMeters > previous.rangeMeters, family + ' must gain range every Mk');
    assert(
      current.cooldownSeconds <= previous.cooldownSeconds,
      family + ' must not fire slower at higher Mk'
    );
  }

  const profile = variants[0].weapon;
  if (profile.role === 'balanced') {
    const ratio =
      Math.min(profile.shieldDamage, profile.hullDamage) /
      Math.max(profile.shieldDamage, profile.hullDamage);
    assert(ratio >= 0.7, family + ' must remain a real all-round weapon');
  } else if (profile.role === 'shield') {
    assert(
      profile.shieldDamage >= profile.hullDamage * 4,
      family + ' must be strongly specialized against shields'
    );
  } else {
    assert(
      profile.hullDamage >= profile.shieldDamage * 4,
      family + ' must be strongly specialized against hull'
    );
  }
}

// Heavy omnidirectional support shots, fast fixed batteries; actual combat values.
const mk1Balance = {
  pulse_laser: [3, 15, 15],
  front_repeater: [0.2, 1.75, 1.75],
  flux_projector: [1, 15, 1],
  plasma_battery: [1.2, 12, 12],
  guided_missile: [5, 15, 24],
  ion_laser: [5, 30, 1],
  ion_cannon: [1.5, 16, 1],
  autocannon: [0.8, 2, 8],
  railgun: [7.2, 0.9, 54],
  he_missile: [6, 2, 35],
};
for (const [family, expected] of Object.entries(mk1Balance)) {
  const profile = weapons.find(
    (entry) => entry.tier === 1 && entry.weapon.family === family
  ).weapon;
  assert.deepEqual(
    [profile.cooldownSeconds, profile.combatShieldDamage, profile.combatHullDamage],
    expected,
    family + ' uses the agreed combat balance'
  );
}

{
  const mk1 = weapons.find((component) => component.id === 'weapon1');
  const mk6 = weapons.find((component) => component.id === 'weapon6');
  assert(mk1?.weapon && mk6?.weapon, 'legacy weapon1-weapon6 ids must remain valid');
  assert.equal(mk1.weapon.family, 'pulse_laser');
  assert.equal(mk6.weapon.family, 'pulse_laser');
  assert(mk6.weapon.shieldDamage > mk1.weapon.shieldDamage);
  assert(mk6.weapon.hullDamage > mk1.weapon.hullDamage);
}

{
  const ion = weapons.find((component) => component.id === 'weapon-ion-cannon-1');
  const railgun = weapons.find((component) => component.id === 'weapon-railgun-1');
  assert(ion?.weapon && railgun?.weapon);

  const eliteProfile = weaponCombat.crewAdjustedShipWeaponProfile(ion, 100, 100);
  assert.equal(eliteProfile.shieldDamage, Math.round(50 * 1.2));
  assert.equal(eliteProfile.hullDamage, Math.round(3 * 1.2));
  assert.equal(eliteProfile.cooldownSeconds, ion.weapon.cooldownSeconds * 0.88);
  assert.equal(eliteProfile.criticalChance, 0.1);
  assert.equal(eliteProfile.hitChanceBonus, 0.15);

  const ionHit = weaponCombat.resolveShipWeaponHit(ion, { shieldHp: 100, hullHp: 100 });
  assert.equal(ionHit.shieldDamage, 50);
  assert.equal(ionHit.hullDamage, 0);
  assert.equal(ionHit.hullRemaining, 100);

  const blockedRailgun = weaponCombat.resolveShipWeaponHit(railgun, {
    shieldHp: 100,
    hullHp: 100,
  });
  assert.equal(blockedRailgun.shieldDamage, 5);
  assert.equal(blockedRailgun.hullDamage, 0);

  const exposedRailgun = weaponCombat.resolveShipWeaponHit(railgun, {
    shieldHp: 0,
    hullHp: 100,
  });
  assert.equal(exposedRailgun.shieldDamage, 0);
  assert.equal(exposedRailgun.hullDamage, 100);
}

assert.equal(mineCatalog.SHIP_MINE_CATALOG.length, 27, 'three mine kinds need Mk I-IX');

const { nativeMineDamage } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-native-damage.ts'
);
const expectedMineDamage = {
  ion: [
    [11.7, 0.9],
    [15.3, 1.26],
    [19.26, 1.44],
    [23.94, 1.8],
    [29.34, 2.34],
    [35.1, 2.7],
  ],
  shaped_charge: [
    [1.8, 13.5],
    [2.34, 17.64],
    [3.06, 22.32],
    [3.78, 27.72],
    [4.5, 33.84],
    [5.4, 40.5],
  ],
  hunter: [
    [7.2, 7.2],
    [9.36, 9.36],
    [11.88, 11.88],
    [14.76, 14.76],
    [18, 18],
    [21.6, 21.6],
  ],
};
for (const [kind, base] of Object.entries({
  ion: [65, 5],
  shaped_charge: [10, 75],
  hunter: [40, 40],
})) {
  expectedMineDamage[kind].push(
    ...[3.6, 4.3, 5.1].map((scale) =>
      base.map((value) => Number((Math.round(value * scale) * 0.18).toFixed(2)))
    )
  );
}
for (const mine of mineCatalog.SHIP_MINE_CATALOG) {
  const [shieldDamage, hullDamage] = expectedMineDamage[mine.kind][mine.tier - 1];
  assert.deepEqual(nativeMineDamage(mine), { shieldDamage, hullDamage });
  assert.equal(mine.shieldDamage, shieldDamage);
  assert.equal(mine.hullDamage, hullDamage);
  assert.equal(mine.combatShieldDamage, undefined);
  assert.equal(mine.combatHullDamage, undefined);
}
assert.deepEqual(
  nativeMineDamage({
    shieldDamage: 65,
    hullDamage: 5,
    combatShieldDamage: 11.7,
    combatHullDamage: 0.9,
  }),
  { shieldDamage: 11.7, hullDamage: 0.9 },
  'legacy saved mines retain the existing combat balance'
);

for (const kind of ['ion', 'shaped_charge', 'hunter']) {
  const mines = mineCatalog
    .getShipMinesByKind(kind)
    .slice()
    .sort((left, right) => left.tier - right.tier);

  assert.deepEqual(
    mines.map((mine) => mine.tier),
    [1, 2, 3, 4, 5, 6, 7, 8, 9],
    kind + ' mines must contain Mk I through Mk IX'
  );

  for (let index = 1; index < mines.length; index += 1) {
    const previous = mines[index - 1];
    const current = mines[index];
    assert(
      current.shieldDamage + current.hullDamage > previous.shieldDamage + previous.hullDamage,
      kind + ' mines must gain raw damage every Mk'
    );
    assert(current.stealth >= previous.stealth, kind + ' mines must not become easier to detect');
  }
}

{
  const ionMine = mineCatalog.getShipMine('mine-ion-1');
  const shapedMine = mineCatalog.getShipMine('mine-shaped-charge-1');
  const hunterMk6 = mineCatalog.getShipMine('mine-hunter-6');
  assert(ionMine && shapedMine && hunterMk6);

  assert(ionMine.shieldDamage >= ionMine.hullDamage * 4);
  assert(shapedMine.hullDamage >= shapedMine.shieldDamage * 4);

  const lowSkill = mineDetection.detectShipMine(ionMine, {
    crewSkill: 20,
    sensorTier: 1,
    sensorRangeMeters: 1000,
    sensorRangeMultiplier: 1,
    distanceMeters: 10,
  });
  assert.equal(lowSkill.level, 'hidden', 'weak sensor crews must completely miss mines');

  const trainedCrew = mineDetection.detectShipMine(ionMine, {
    crewSkill: 64,
    sensorTier: 1,
    sensorRangeMeters: 1000,
    sensorRangeMultiplier: 1,
    distanceMeters: 300,
  });
  assert.equal(trainedCrew.level, 'mine', 'trained crew should detect but not fully identify it');

  const eliteCrew = mineDetection.detectShipMine(hunterMk6, {
    crewSkill: 92,
    sensorTier: 3,
    sensorRangeMeters: 1000,
    sensorRangeMultiplier: 1.3,
    distanceMeters: 400,
  });
  assert.equal(
    eliteCrew.level,
    'identified',
    'elite sensor crews with upgraded arrays should identify hunter mines'
  );

  const ionHit = mineDamage.resolveShipMineHit(ionMine, { shieldHp: 100, hullHp: 100 });
  assert.equal(ionHit.shieldDamage, 11.7);
  assert.equal(ionHit.hullDamage, 0);

  const shapedHit = mineDamage.resolveShipMineHit(shapedMine, { shieldHp: 0, hullHp: 100 });
  assert.equal(shapedHit.shieldDamage, 0);
  assert.equal(shapedHit.hullDamage, 13.5);
}

console.log('PASS Mk I-IX ship weapons, layered damage, mines and crew sensor detection');
