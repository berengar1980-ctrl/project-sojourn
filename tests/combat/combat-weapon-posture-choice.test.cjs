'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { createCombatant } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-geometry.ts'
);
const { reviewCombatStrategy } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-strategy-planner.ts'
);
const { scoreWeaponPosture } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-weapon-posture-score.ts'
);
const { SHIP_COMPONENT_CATALOG } = loadStandaloneTypeScriptModule(
  root,
  'src/data/ships/ship-component-catalog.ts'
);

const catalog = (id) => {
  const component = SHIP_COMPONENT_CATALOG.weapon.find((entry) => entry.id === id);
  assert(component, 'missing installed weapon ' + id);
  return component;
};
const rail = catalog('weapon-railgun-1');
const side = catalog('weapon-autocannon-1');
const turret = catalog('weapon1');
const enhance = (component, shield, hull) => ({
  ...component,
  weapon: { ...component.weapon, combatShieldDamage: shield, combatHullDamage: hull },
});
const arena = { width: 3600, height: 2400 };

function makeShip(id, weapons, mounts, x = 700) {
  return createCombatant(
    {
      id,
      name: id,
      shipId: 'patrol-60m-variant-01',
      shieldHp: 150,
      hullHp: 220,
      weapons,
      weaponMounts: mounts.map((facing, slotIndex) => ({
        slotIndex,
        x: 0,
        y: 0,
        facing,
      })),
      hitChance: 0.75,
      dodgeChance: 0,
      damageMultiplier: 1,
      criticalChance: 0,
      cycleTimeMultiplier: 1,
      combatSpeed: 120,
      turnRateRadiansPerSecond: 0.9,
      aiControlled: true,
    },
    'attacker',
    { ...arena, attackerPosition: { x, y: 1000 } }
  );
}

function chosen(front, broadside, shield = 100, mount = {}) {
  const first = makeShip('player', [front, broadside], ['forward', 'port']);
  const enemy = makeShip('enemy', [turret], ['forward'], 1650);
  first.setup.weaponMounts[0] = { ...first.setup.weaponMounts[0], ...mount };
  first.headingRadians = 0;
  enemy.shieldHp = shield;
  reviewCombatStrategy(first, enemy, 'attacker', 0);
  return first.strategy;
}

const strongFront = enhance(rail, 45, 100);
const weakSide = enhance(side, 2, 5);
const heavySide = enhance(side, 55, 140);
assert.equal(chosen(strongFront, weakSide).kind, 'frontal', 'strong front is preferred');
assert.equal(chosen(rail, heavySide).kind, 'broadside', 'strong broadside is preferred');
assert.equal(chosen(rail, side, 100).kind, 'broadside', 'shield phase uses real shield damage');
assert.equal(chosen(rail, side, 0).kind, 'frontal', 'hull phase uses real hull damage');

const restricted = chosen(strongFront, weakSide, 0, { allowedMounts: ['broadside'] });
assert.equal(restricted.kind, 'broadside', 'invalid hardpoint mounts never influence the plan');

const starboard = makeShip('starboard', [weakSide, heavySide], ['port', 'starboard']);
const target = makeShip('target', [turret], ['forward'], 1500);
reviewCombatStrategy(starboard, target, 'attacker', 0);
assert.equal(starboard.strategy.kind, 'broadside');
assert.equal(starboard.strategy.broadsideFacing, 'starboard');

const mixed = makeShip('mixed', [strongFront, weakSide, turret], ['forward', 'port', 'forward']);
const opposing = makeShip('opposing', [turret], ['forward'], 1500);
const main = scoreWeaponPosture(mixed, opposing, { focus: 'forward' });
const port = scoreWeaponPosture(mixed, opposing, { focus: 'broadside', facing: 'port' });
assert(main && port && main.firepower > port.firepower, 'turret cannot dictate bow heading');

const dominant = makeShip('dominant', [strongFront, weakSide], ['forward', 'port']);
const unchangedEnemy = makeShip('enemy', [turret], ['forward'], 1500);
reviewCombatStrategy(dominant, unchangedEnemy, 'attacker', 0);
assert.equal(dominant.strategy.kind, 'frontal');
reviewCombatStrategy(dominant, unchangedEnemy, 'attacker', 32);
assert.equal(
  dominant.strategy.kind,
  'frontal',
  'no-hit review must not force a much weaker broadside posture'
);

const switching = makeShip('switching', [rail, side], ['forward', 'port']);
const switchingTarget = makeShip('target', [turret], ['forward'], 1500);
reviewCombatStrategy(switching, switchingTarget, 'attacker', 0);
assert.equal(switching.strategy.kind, 'broadside');
switching.asteroidRoute = [{ x: 900, y: 1200 }];
switching.asteroidRouteGoal = { x: 900, y: 1200 };
switching.asteroidRouteOrigin = { ...switching.position };
switchingTarget.shieldHp = 0;
reviewCombatStrategy(switching, switchingTarget, 'attacker', 8);
assert.equal(switching.strategy.kind, 'frontal', 'shield loss changes effective gun priority');
assert.deepEqual(switching.asteroidRoute, [], 'new weapon posture drops obsolete route');
assert.equal(switching.asteroidRouteGoal, undefined);
assert.equal(switching.asteroidRouteOrigin, undefined);

const twinRails = makeShip('twin-rail', [rail, rail, turret], ['forward', 'forward', 'forward']);
const twinTarget = makeShip('twin-target', [turret], ['forward'], 1500);
reviewCombatStrategy(twinRails, twinTarget, 'attacker', 0);
assert.equal(twinRails.strategy.kind, 'skirmish', 'shields favour the effective turret');
twinTarget.shieldHp = 0;
twinRails.cooldowns[0] = 6;
twinRails.cooldowns[1] = 6;
reviewCombatStrategy(twinRails, twinTarget, 'attacker', 8);
assert.equal(
  twinRails.strategy.kind,
  'frontal',
  'twin railguns pre-align for the loaded hull-destruction salvo after shield loss'
);

const narrow = {
  ...strongFront,
  weapon: { ...strongFront.weapon, arcDegrees: 10 },
};
const wide = {
  ...strongFront,
  weapon: { ...strongFront.weapon, arcDegrees: 120 },
};
const narrowShip = makeShip('narrow', [narrow], ['forward']);
const wideShip = makeShip('wide', [wide], ['forward']);
const narrowScore = scoreWeaponPosture(narrowShip, opposing, { focus: 'forward' });
const wideScore = scoreWeaponPosture(wideShip, opposing, { focus: 'forward' });
assert(narrowScore && wideScore && wideScore.firepower > narrowScore.firepower);

const shortHeavy = {
  ...heavySide,
  weapon: { ...heavySide.weapon, rangeMeters: 300 },
};
const longWeak = {
  ...weakSide,
  weapon: { ...weakSide.weapon, rangeMeters: 1800 },
};
const rangedShip = makeShip('ranged', [shortHeavy, longWeak], ['port', 'port']);
const rangeScore = scoreWeaponPosture(rangedShip, opposing, {
  focus: 'broadside',
  facing: 'port',
});
assert(rangeScore && rangeScore.effectiveRange < 600, 'dominant short gun sets useful range');

// Real duel loadout: both universal turrets can still fire while the two
// side batteries point in opposite directions. Credit that combined salvo.
const ion = catalog('weapon-ion-cannon-1');
const gun = catalog('weapon-autocannon-1');
const portShield = makeShip(
  'port-shield',
  [ion, gun, turret, turret],
  ['port', 'starboard', 'forward', 'forward']
);
const starboardShield = makeShip(
  'starboard-shield',
  [ion, gun, turret, turret],
  ['starboard', 'port', 'forward', 'forward'],
  1650
);
starboardShield.headingRadians = Math.PI;
reviewCombatStrategy(portShield, starboardShield, 'attacker', 0);
reviewCombatStrategy(starboardShield, portShield, 'defender', 0);
assert.equal(
  portShield.strategy.focus,
  'broadside',
  'port shields plus live turrets beat turret-only'
);
assert.equal(portShield.strategy.broadsideFacing, 'port');
assert.equal(
  starboardShield.strategy.focus,
  'broadside',
  'starboard shields plus turrets are viable'
);
assert.equal(starboardShield.strategy.broadsideFacing, 'starboard');

console.log('PASS mounted arcs, phase damage, usable range and strong-weapon tactical priority');

// Screenshot loadout: two shield-specialist bow guns, one hull gun on each
// flank and two universal anti-hull launchers. Turrets must not mask a switch.
const flux = catalog('weapon-flux-projector-1');
const he = catalog('weapon-he-missile-1');
const mixedPatrol = makeShip(
  'mixed-patrol',
  [flux, side, side, he, he, flux],
  ['forward', 'port', 'starboard', 'forward', 'forward', 'forward']
);
const railPatrol = makeShip(
  'rail-patrol',
  [rail, ion, ion, turret, turret, rail],
  ['forward', 'port', 'starboard', 'forward', 'forward', 'forward'],
  1400
);
reviewCombatStrategy(mixedPatrol, railPatrol, 'attacker', 0);
assert.equal(mixedPatrol.strategy.focus, 'forward');
railPatrol.shieldHp = 0;
reviewCombatStrategy(mixedPatrol, railPatrol, 'attacker', 1);
assert.equal(mixedPatrol.strategy.focus, 'broadside', 'shield break immediately selects hull guns');
assert.equal(mixedPatrol.strategy.targetShielded, false);
assert.equal(mixedPatrol.strategy.postureSince, 1);

const { createStrategicCombatService } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-service.ts'
);
const battleService = createStrategicCombatService(
  { ...mixedPatrol.setup, shieldHp: 0, hullHp: 1600, tractorRangeMeters: 400, aiAggression: 90 },
  { ...railPatrol.setup, shieldHp: 0, hullHp: 1600, tractorRangeMeters: 400, aiAggression: 90 },
  31,
  {
    width: 4200,
    height: 2600,
    attackerPosition: { x: 1500, y: 1300 },
    defenderPosition: { x: 2000, y: 1300 },
  }
);
let battleSnapshot;
for (let tick = 0; tick < 500; tick += 1) battleSnapshot = battleService.tick(0.08);
assert(
  battleSnapshot.attacker.weaponTelemetry[1].shotsFired +
    battleSnapshot.attacker.weaponTelemetry[2].shotsFired >
    0,
  'mixed patrol actually fires its selected hull-side battery'
);
assert(
  battleSnapshot.defender.weaponTelemetry[0].shotsFired +
    battleSnapshot.defender.weaponTelemetry[5].shotsFired >
    0,
  'opposite weapon configuration actually fires its bow hull battery'
);

const { projectedPostureDamage } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-weapon-posture-score.ts'
);
const { usefulRamAttempt } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-ram-opportunity.ts'
);
const readyFront = {
  ...strongFront,
  weapon: { ...strongFront.weapon, rangeMeters: 1000, cooldownSeconds: 10 },
};
const readySide = {
  ...heavySide,
  weapon: { ...heavySide.weapon, rangeMeters: 1000, cooldownSeconds: 2 },
};
const battery = makeShip('battery', [readyFront, readySide], ['forward', 'port']);
const batteryTarget = makeShip('battery-target', [turret], ['forward'], 1100);
batteryTarget.shieldHp = 0;
battery.cooldowns[0] = 9;
battery.cooldowns[1] = 0;
assert.equal(
  projectedPostureDamage(battery, batteryTarget, { focus: 'forward' }, 4),
  0,
  'cooling bow cannot contribute within the tactical horizon'
);
assert(
  projectedPostureDamage(battery, batteryTarget, { focus: 'broadside', facing: 'port' }, 4) > 0,
  'loaded broadside has time to turn and fire'
);
battery.strategy = {
  kind: 'frontal',
  focus: 'forward',
  desiredRange: 800,
  score: 100,
  targetShielded: false,
  postureSince: 0,
  reason: 'test',
};
battery.nextStrategyReviewAt = 8;
reviewCombatStrategy(battery, batteryTarget, 'attacker', 2);
assert.equal(
  battery.strategy.kind,
  'broadside',
  'loaded alternate battery wins the tactical review'
);
assert.equal(battery.nextStrategyReviewAt, 8, 'strategic review clock is unchanged');
battery.setup.armor = { front: 0.15 };
battery.hullHp = battery.hullMaxHp;
batteryTarget.hullHp = 120;
assert.equal(usefulRamAttempt(battery, batteryTarget), false, 'useful guns beat a risky ram');
battery.ramCooldownSeconds = 20;
assert.equal(usefulRamAttempt(battery, batteryTarget), false, 'ram cooldown blocks re-entry');
console.log('PASS projected battery readiness and tactical ram suppression');
