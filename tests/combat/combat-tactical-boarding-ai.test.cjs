'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { npcShipCrew, boardingCrewUnits, boardingVictoryChance } = load(
  'src/systems/combat/combat-boarding-crew.ts'
);
const { getShipDefinition } = load('src/systems/ships/ship-registry.ts');
const { crewCapacity } = load('src/systems/crew/crew-performance.ts');
const { createCombatant } = load('src/systems/combat/strategic-combat-geometry.ts');
const { evaluateBoardingOpportunity } = load('src/systems/combat/combat-boarding-ai.ts');

const ship = getShipDefinition('patrol-60m-variant-01');
const crew = npcShipCrew(ship, 'captain', 'Captain', 80);
assert.equal(crew.length, crewCapacity(ship));
assert.equal(new Set(crew.map((member) => member.id)).size, crew.length);
assert.deepEqual(crew, npcShipCrew(ship, 'captain', 'Captain', 80));
for (const member of crew) {
  assert.deepEqual(member.skills, crew[0].skills);
  assert.deepEqual(member.combatSkills, crew[0].combatSkills);
  assert.deepEqual(member.personalEquipment, crew[0].personalEquipment);
}
const arena = {
  width: 1400,
  height: 900,
  attackerPosition: { x: 500, y: 450 },
  defenderPosition: { x: 750, y: 450 },
  obstacles: [],
  asteroids: [],
};
function setup(id, skill, hull) {
  return {
    id,
    name: id,
    shipId: ship.id,
    shieldHp: 0,
    hullHp: hull,
    hullMaxHp: 100,
    weapons: [],
    hitChance: 0.6,
    dodgeChance: 0.1,
    damageMultiplier: 1,
    criticalChance: 0,
    cycleTimeMultiplier: 1,
    aiControlled: true,
    boardingCrew: boardingCrewUnits(npcShipCrew(ship, id, id, skill)),
  };
}
const ours = createCombatant(setup('ours', 90, 40), 'attacker', arena);
const enemy = createCombatant(setup('enemy', 25, 30), 'defender', arena);
assert(boardingVictoryChance(ours.setup, enemy.setup) > 0.6);
assert(evaluateBoardingOpportunity(ours, enemy, arena), 'strong crew and damaged target');
assert.equal(evaluateBoardingOpportunity(enemy, ours, arena), null, 'weak crew');
assert.equal(evaluateBoardingOpportunity(ours, enemy, arena, 1), null, 'additional hostile');
ours.tactic = 'flee';
assert.equal(evaluateBoardingOpportunity(ours, enemy, arena), null, 'no boarding during escape');
ours.tactic = 'fight';
enemy.shieldHp = 1;
assert.equal(evaluateBoardingOpportunity(ours, enemy, arena), null, 'shield prevents hook');

const healthyTarget = createCombatant(setup('healthy', 25, 90), 'defender', arena);
const wealthy = createCombatant(
  { ...setup('wealthy', 90, 60), boardingRepairBudget: 100000 },
  'attacker',
  arena
);
const poor = createCombatant(
  { ...setup('poor', 90, 60), boardingRepairBudget: 0 },
  'attacker',
  arena
);
assert.equal(evaluateBoardingOpportunity(wealthy, healthyTarget, arena), null);
assert(evaluateBoardingOpportunity(poor, healthyTarget, arena), 'repair pressure can advance timing');
console.log('PASS cloned NPC crew and tactical boarding opportunity gates');
