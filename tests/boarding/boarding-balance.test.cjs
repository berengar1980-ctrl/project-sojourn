'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { personalRangedProfile, personalMeleeProfile } = load(
  'src/systems/boarding/boarding-personal-profiles.ts'
);
const { createUnit, attackChance, meleeChance, boardingAttackDamage } = load(
  'src/systems/boarding/boarding-tactical-rules.ts'
);
const { resolveBoardingAttack } = load('src/systems/boarding/boarding-attack-resolution.ts');

const attacker = createUnit({
  id: 'crew',
  name: 'Crew',
  team: 'player',
  rangedSkill: 50,
  meleeSkill: 50,
  weapon: personalRangedProfile('off_autopistol'),
  meleeWeapon: personalMeleeProfile('combat_knife'),
});
const target = createUnit({ id: 'target', name: 'Target', team: 'enemy', armor: 1 });
Object.assign(attacker, { q: 0, r: 0 });
const open = { cover: [] };
assert.equal(target.hp, 10);
for (const [range, chance] of [
  [1, 66],
  [2, 59],
  [3, 52],
]) {
  Object.assign(target, { q: range, r: 0 });
  assert.equal(attackChance(open, {}, attacker, target), chance);
}
target.q = 2;
const covered = { cover: [{ q: 2, r: 0, side: 3 }] };
assert.equal(attackChance(covered, {}, attacker, target), 34);
target.holdingCover = true;
assert.equal(attackChance(covered, {}, attacker, target), 19);
attacker.suppressed = true;
assert.equal(attackChance(open, {}, attacker, target), 39);
assert.equal(meleeChance(attacker), 73);
attacker.suppressed = false;
assert.equal(meleeChance(attacker), 83);

assert.equal(boardingAttackDamage(attacker, target, false), 3);
assert.equal(boardingAttackDamage(attacker, target, true), 3);
assert.equal(boardingAttackDamage(attacker, { ...target, armor: 3 }, false), 1);
for (const id of ['autopistol', 'laspistol']) {
  assert.equal(
    boardingAttackDamage({ ...attacker, weapon: personalRangedProfile(id) }, target, false),
    4
  );
}
assert.equal(personalRangedProfile('salvage_off_autopistol_power').damage, 5);

// Four successful default shots defeat a healthy flak-armored crew member.
for (const hp of [7, 4, 1, 0]) {
  attacker.ap = 3;
  attacker.combatUsed = false;
  const { result } = resolveBoardingAttack(attacker, target, 59, false, false, () => 0);
  assert.equal(result.damage, 3);
  assert.equal(result.targetHp, hp);
  assert.equal(result.targetDefeated, hp === 0);
}
console.log('PASS boarding balance: default crew, range, cover, armor and incapacitation');
