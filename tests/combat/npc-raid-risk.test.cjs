'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { combatProfileThreat, raidCombatStrength, raidOpportunity } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/npcs/npc-raid-risk.ts'
);
const { createConflictManager } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/fleet-conflict-manager.ts'
);
const pirate = {
  id: 'pirate',
  pirate: true,
  factionId: 'pirates',
  job: 'pirate',
  aggression: 75,
  hullHp: 200,
  locationId: 'field',
  cargo: {},
};
const miner = {
  id: 'miner',
  job: 'miner',
  hullHp: 60,
  locationId: 'field',
  cargo: { ferrite: 100 },
};
const drone = {
  id: 'security-drone:field',
  job: 'patrol',
  hullHp: 300,
  locationId: 'field',
  cargo: {},
};
assert(raidOpportunity(pirate, miner, []) > 0);
assert.equal(raidOpportunity(pirate, miner, [drone]), 0);
assert(raidOpportunity(pirate, miner, [{ ...drone, combatMovement: { mode: 'engaged' } }]) > 0);
assert(raidOpportunity(pirate, miner, [{ ...drone, locationId: 'other' }]) > 0);
assert.equal(raidOpportunity({ ...pirate, hullHp: 5 }, miner, []), 0);
assert(raidOpportunity(pirate, miner, []) > raidOpportunity(pirate, { ...miner, cargo: {} }, []));
const conflict = createConflictManager([
  { id: 'pirate', role: 'pirate', pirateGroup: 'pirates' },
  { id: 'miner', role: 'npc', civilianRole: 'miner' },
  { id: 'drone', role: 'drone' },
]);
assert.equal(conflict.isHostile('drone', 'pirate'), false);
assert.equal(conflict.isHostile('pirate', 'drone'), false);
conflict.recordAttack({ attackerId: 'pirate', victimId: 'miner', witnessedBy: [] });
assert.equal(conflict.isHostile('drone', 'pirate'), false);
conflict.recordAttack({ attackerId: 'pirate', victimId: 'miner', witnessedBy: ['drone'] });
assert.equal(conflict.isHostile('drone', 'pirate'), true);
assert.equal(conflict.isHostile('pirate', 'drone'), true);

const profile = {
  hullHp: 100,
  shieldHp: 50,
  hitChance: 0.7,
  dodgeChance: 0.1,
  damageMultiplier: 1,
  cycleTimeMultiplier: 1,
  combatSpeed: 100,
  turnRateRadiansPerSecond: 1,
  weapons: [],
};
const base = combatProfileThreat(profile);
assert(combatProfileThreat({ ...profile, shieldHp: 100 }) > base);
assert(combatProfileThreat({ ...profile, hullHp: 20 }) < base);
assert(combatProfileThreat({ ...profile, combatSpeed: 200 }) > base);
const weapon = (damage, cooldownSeconds) => ({
  weapon: { shieldDamage: damage, hullDamage: damage, cooldownSeconds },
});
const armed = { ...profile, weapons: [weapon(20, 2)] };
assert(combatProfileThreat(armed) > base);
assert(combatProfileThreat({ ...armed, weapons: [weapon(40, 2)] }) > combatProfileThreat(armed));
assert(combatProfileThreat({ ...armed, weapons: [weapon(20, 1)] }) > combatProfileThreat(armed));
assert(combatProfileThreat({ ...armed, hitChance: 0.9 }) > combatProfileThreat(armed));
assert(
  combatProfileThreat({
    ...profile,
    armor: { front: 0.2, rear: 0.2, port: 0.2, starboard: 0.2 },
  }) > base
);
const real = { ...pirate, shipId: 'pirate-raider-60m' };
const before = JSON.stringify(real);
const strength = raidCombatStrength(real);
assert(Number.isFinite(strength) && strength > 0);
assert.equal(JSON.stringify(real), before, 'Threat estimation must not initialize loadouts');
real.hullHp = 10;
assert(raidCombatStrength(real) < strength, 'Damage invalidates the cached estimate');

const { remainingTradeRouteDistance } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/npcs/npc-sector-routing.ts'
);
const route = {
  routePoints: [
    { x: 0, y: 0 },
    { x: 1000, y: 0 },
    { x: 1000, y: 1000 },
  ],
  distanceTravelled: 500,
};
assert.equal(remainingTradeRouteDistance({ x: 750, y: 0 }, route), 0);
assert.equal(remainingTradeRouteDistance({ x: 100, y: 0 }, route), 400);
assert.equal(remainingTradeRouteDistance({ x: 1000, y: 800 }, route), 0);
assert.equal(remainingTradeRouteDistance({ x: 500, y: 100 }, route), 100);
