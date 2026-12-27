'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule: load } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { createCombatant } = load(root, 'src/systems/combat/strategic-combat-geometry.ts');
const { moveCombatant } = load(root, 'src/systems/combat/strategic-combat-movement.ts');
const { SHIP_COMPONENT_CATALOG } = load(root, 'src/data/ships/ship-component-catalog.ts');
const { weaponInArc } = load(root, 'src/systems/combat/combat-weapon-geometry.ts');
const { combatSpacingPreference } = load(root, 'src/systems/combat/combat-spacing-policy.ts');
const { planFlightManeuver } = load(root, 'src/systems/navigation/inertial-maneuver-planner.ts');
const rail = SHIP_COMPONENT_CATALOG.weapon.find((part) => part.id === 'weapon-railgun-1');
function setup(id) {
  return {
    id,
    name: id,
    shipId: 'patrol-60m-variant-01',
    shieldHp: 150,
    hullHp: 250,
    weapons: [rail],
    weaponMounts: [{ slotIndex: 0, x: 20, y: 0, facing: 'forward', arcDegrees: 60 }],
    hitChance: 0.8,
    dodgeChance: 0,
    damageMultiplier: 1,
    cycleTimeMultiplier: 1,
    combatSpeed: 110,
    accelerationMetersPerSecond2: 35,
    turnRateRadiansPerSecond: 0.6,
    aiControlled: true,
  };
}
const arena = {
  width: 4200,
  height: 2600,
  attackerPosition: { x: 1800, y: 1300 },
  defenderPosition: { x: 2150, y: 1300 },
  attackerHeadingRadians: 0,
  defenderHeadingRadians: 0,
  exitPoint: { x: 300, y: 1300 },
  obstacles: [],
};
const own = createCombatant(setup('own'), 'attacker', arena);
const enemy = createCombatant(setup('enemy'), 'defender', arena);
for (const actor of [own, enemy]) {
  actor.velocity = { x: 0, y: 0 };
  actor.cooldowns = [0];
}
own.strategy = {
  kind: 'frontal',
  focus: 'forward',
  desiredRange: 1000,
  score: 1,
  reason: 'spacing',
};
let fireFrames = 0;
for (let frame = 0; frame < 50; frame++) {
  moveCombatant(own, enemy, 'attacker', 0.08, arena, []);
  if (weaponInArc(own, enemy.position, 0, rail.weapon)) fireFrames++;
}
assert(own.position.x < 1750, 'real RCS flight gains separation');
assert(fireFrames >= 25, 'retains a firing window rather than immediately turning stern to target');
assert.equal(own.combatIntent, 'ABSTAND GEWINNEN');
const detachedBefore = JSON.stringify(own);
const preference = combatSpacingPreference({
  ship: own,
  enemy,
  arena,
  desiredRange: 1000,
  kind: 'extend',
  speedFactor: 0.88,
});
const plan = planFlightManeuver({
  ship: own,
  target: { x: 900, y: 1300 },
  performance: {
    combatSpeed: 110,
    accelerationMetersPerSecond2: 35,
    turnRateRadiansPerSecond: 0.6,
  },
  clearance: 35,
  obstacles: [{ id: 'enemy', position: enemy.position, radius: 35, velocity: enemy.velocity }],
  continuousFlight: true,
  speedFactor: 0.88,
  preference,
});
assert(plan.safe, 'tactical commands still use the common swept collision check');
assert.equal(
  JSON.stringify(own),
  detachedBefore,
  'forecast does not mutate actor or weapon clocks'
);
const front = {
  seconds: 0.75,
  position: own.position,
  velocity: own.velocity,
  headingRadians: Math.atan2(enemy.position.y - own.position.y, enemy.position.x - own.position.x),
};
const back = { ...front, headingRadians: front.headingRadians + Math.PI };
assert(
  preference.score([front]) > preference.score([back]),
  'lost firing window reduces maneuver utility'
);
console.log(
  'PASS tactical spacing preserves bow fire and forecasts through the shared navigation planner'
);

// The same physical planner can choose a forward passing lane when a
// head-on closing pair has enough time to steer clear.
const crossing = createCombatant(setup('crossing'), 'attacker', arena);
const approaching = createCombatant(setup('approaching'), 'defender', arena);
crossing.velocity = { x: 85, y: 0 };
approaching.velocity = { x: -80, y: 0 };
approaching.headingRadians = Math.PI;
crossing.cooldowns = approaching.cooldowns = [0];
const pass = planFlightManeuver({
  ship: crossing,
  target: { x: 900, y: 1400 },
  performance: {
    combatSpeed: 110,
    accelerationMetersPerSecond2: 35,
    turnRateRadiansPerSecond: 0.6,
  },
  obstacles: [
    { id: 'enemy', position: approaching.position, radius: 30, velocity: approaching.velocity },
  ],
  clearance: 30,
  continuousFlight: true,
  speedFactor: 0.88,
  preference: combatSpacingPreference({
    ship: crossing,
    enemy: approaching,
    arena,
    desiredRange: 1000,
    kind: 'extend',
    speedFactor: 0.88,
  }),
});
assert(pass.safe);
assert.equal(pass.maneuver.kind, 'drive');
assert(Math.cos(pass.maneuver.heading) > 0, 'safe moving frontal pair can choose a forward pass');
assert(
  Math.abs(pass.trajectory.at(-1).y - crossing.position.y) > 60,
  'passing trajectory is lateral to the collision line'
);

// A slow directional ship must recover a broadside that started stern-on,
// not follow an orbit/route indefinitely with every battery pointing away.
const plasma =
  SHIP_COMPONENT_CATALOG.weapon.find((part) => part.id === 'weapon-plasma-1') ??
  SHIP_COMPONENT_CATALOG.weapon.find((part) => part.weapon?.family === 'plasma_battery');
assert(plasma);
const broadsideSetup = {
  ...setup('salvage'),
  combatSpeed: 70,
  accelerationMetersPerSecond2: 22,
  turnRateRadiansPerSecond: 0.45,
  weapons: [plasma],
  weaponMounts: [{ slotIndex: 0, x: 0, y: -20, facing: 'port' }],
};
const broadsideShip = createCombatant(broadsideSetup, 'attacker', arena);
const targetShip = createCombatant(setup('target'), 'defender', arena);
broadsideShip.headingRadians = Math.PI;
broadsideShip.velocity = { x: 45, y: 0 };
targetShip.position.x = broadsideShip.position.x + 260;
targetShip.velocity = { x: -20, y: 10 };
broadsideShip.strategy = {
  kind: 'broadside',
  focus: 'broadside',
  broadsideFacing: 'port',
  desiredRange: 330,
  score: 1,
  reason: 'broadside',
};
broadsideShip.cooldowns = [10]; // align during reload, not only after it becomes ready
let alignedFrames = 0;
for (let frame = 0; frame < 100; frame++) {
  moveCombatant(broadsideShip, targetShip, 'attacker', 0.08, arena, []);
  targetShip.position.x += targetShip.velocity.x * 0.08;
  targetShip.position.y += targetShip.velocity.y * 0.08;
  if (weaponInArc(broadsideShip, targetShip.position, 0, plasma.weapon)) alignedFrames++;
}
console.log(
  'broadside frames',
  alignedFrames,
  broadsideShip.position,
  broadsideShip.headingRadians
);
assert(
  alignedFrames >= 55,
  'broadside steering recovers and maintains its real firing arc while reloading'
);

const mineShip = createCombatant(setup('mine-ship'), 'attacker', arena);
const pursuer = createCombatant(setup('pursuer'), 'defender', arena);
mineShip.tactic = 'minefield';
mineShip.mineStock = [{ id: 'test-mine' }];
mineShip.strategy = {
  kind: 'minefield',
  focus: 'mine',
  desiredRange: 460,
  score: 999,
  reason: 'mine',
};
mineShip.cooldowns = [10];
pursuer.headingRadians = Math.PI;
pursuer.velocity = { x: -35, y: 0 };
let mineFireFrames = 0;
for (let frame = 0; frame < 60; frame++) {
  moveCombatant(mineShip, pursuer, 'attacker', 0.08, arena, []);
  if (weaponInArc(mineShip, pursuer.position, 0, rail.weapon)) mineFireFrames++;
}
console.log('mine firing frames', mineFireFrames, mineShip.position, mineShip.headingRadians);
assert(mineFireFrames >= 45, 'minelayer retains front-gun posture during its tactical movement');
assert(
  mineShip.position.x < 1780,
  'minelayer can separate through RCS without stern-first turning'
);

// The reported failure also occurs when the minelayer is ALREADY stern-first.
// It must turn back while translating, instead of keeping that heading forever.
const recoveringMiner = createCombatant(
  {
    ...setup('recovering-minelayer'),
    combatSpeed: 70,
    accelerationMetersPerSecond2: 22,
    turnRateRadiansPerSecond: 0.45,
  },
  'attacker',
  arena
);
const closingEnemy = createCombatant(setup('closing'), 'defender', arena);
recoveringMiner.headingRadians = Math.PI;
recoveringMiner.tactic = 'minefield';
recoveringMiner.strategy = { ...mineShip.strategy };
recoveringMiner.mineStock = [{ id: 'test-mine' }];
recoveringMiner.cooldowns = [10];
closingEnemy.position.x = recoveringMiner.position.x + 460;
closingEnemy.velocity = { x: -20, y: 10 };
let recoveredFrames = 0;
for (let frame = 0; frame < 100; frame++) {
  moveCombatant(recoveringMiner, closingEnemy, 'attacker', 0.08, arena, []);
  closingEnemy.position.x += closingEnemy.velocity.x * 0.08;
  closingEnemy.position.y += closingEnemy.velocity.y * 0.08;
  if (weaponInArc(recoveringMiner, closingEnemy.position, 0, rail.weapon)) recoveredFrames++;
}
console.log('stern-first mine recovery frames', recoveredFrames);
assert(
  recoveredFrames >= 24,
  'stern-first minelayer recovers the front arc at its physical turning rate'
);

// Full native duel: an evasive opponent denied the mine corridor. The
// minelayer must still use its gun rather than indefinitely show its stern.
const { createStrategicCombatService } = load(
  root,
  'src/systems/combat/strategic-combat-service.ts'
);
const { getShipMine } = load(root, 'src/data/combat/ship-mines.ts');
const ion = getShipMine('mine-ion-1');
const turret = SHIP_COMPONENT_CATALOG.weapon.find((part) => part.id === 'weapon1');
const duel = createStrategicCombatService(
  {
    ...setup('mine-duel'),
    combatSpeed: 70,
    accelerationMetersPerSecond2: 22,
    turnRateRadiansPerSecond: 0.45,
    mines: [ion, ion, ion],
    hullHp: 1000,
    shieldHp: 500,
  },
  {
    ...setup('mine-dodger'),
    weapons: [turret],
    weaponMounts: [{ slotIndex: 0, x: 0, y: 0, facing: 'forward' }],
    hullHp: 1000,
    shieldHp: 500,
  },
  1001,
  {
    ...arena,
    attackerHeadingRadians: Math.PI,
    defenderHeadingRadians: Math.PI,
    defenderPosition: { x: 2260, y: 1300 },
  }
);
duel.setTactic('attacker', 'minefield');
let duelState = duel.getSnapshot();
for (let frame = 0; frame < 200; frame++) duelState = duel.tick(0.08);
assert(
  duelState.attacker.weaponTelemetry[0].shotsFired > 0,
  'a minelayer with only a fixed forward gun fires during a real evasive duel'
);

// The attacker switches from ordinary motion to a charge while the existing
// spacing command is still active. The response must invalidate that command,
// not wait for its normal replan interval or require a particular ship class.
const { performCombatThrust } = load(root, 'src/systems/combat/strategic-combat-movement.ts');
const { advanceFlightManeuver } = load(root, 'src/systems/navigation/inertial-maneuver-planner.ts');
const { shipContact } = load(root, 'src/systems/combat/combat-ship-contact-geometry.ts');
const { ramExposure, ramKineticDamage } = load(root, 'src/systems/combat/combat-ram-risk.ts');

function chargeTrial(gap, turnRate, warn) {
  const defender = createCombatant(
    {
      ...setup('spacing-defender'),
      weapons: [plasma],
      weaponMounts: [{ slotIndex: 0, x: 0, y: 0, facing: 'port' }],
      shieldHp: 70,
      hullHp: 120,
      combatSpeed: 90,
      accelerationMetersPerSecond2: 35,
      turnRateRadiansPerSecond: turnRate,
    },
    'attacker',
    arena
  );
  const rammer = createCombatant(
    {
      ...setup('rammer'),
      combatSpeed: 180,
      accelerationMetersPerSecond2: 55,
      turnRateRadiansPerSecond: 0.7,
    },
    'defender',
    arena
  );
  defender.headingRadians = Math.PI / 2;
  defender.velocity = { x: -25, y: 0 };
  rammer.position = { x: defender.position.x + gap, y: defender.position.y };
  rammer.headingRadians = Math.PI;
  rammer.velocity = { x: -95, y: 0 };
  defender.strategy = { ...broadsideShip.strategy, desiredRange: 450 };
  let initialCommand,
    reaction,
    damage = 0,
    exposure = 0;
  let mainDrive = false;
  for (let frame = 0; frame < 80; frame++) {
    if (frame === 1 && warn) rammer.ramApproach = { phase: 'impact', side: 1 };
    const before = JSON.stringify(rammer);
    performCombatThrust(
      defender,
      rammer,
      0.08,
      arena,
      { x: 0, y: 1 },
      0.88,
      { x: -1, y: 0 },
      undefined,
      undefined,
      false,
      undefined,
      'extend'
    );
    assert.equal(JSON.stringify(rammer), before, 'opponent prediction is detached');
    const command = defender.navigationCheckpoint.plan.maneuver;
    if (frame === 0) initialCommand = command.kind;
    if (frame === 1) reaction = command.kind;
    mainDrive ||= defender.longitudinalThrust > 0.5;
    advanceFlightManeuver(
      rammer,
      {
        kind: 'drive',
        heading: Math.atan2(
          defender.position.y - rammer.position.y,
          defender.position.x - rammer.position.x
        ),
        speed: 180,
      },
      {
        combatSpeed: 180,
        accelerationMetersPerSecond2: 55,
        turnRateRadiansPerSecond: 0.7,
      },
      0.08
    );
    const contact = shipContact(defender, rammer);
    if (contact.distance <= contact.required) {
      exposure = ramExposure(defender, contact.normal.x, contact.normal.y);
      const closing =
        (defender.velocity.x - rammer.velocity.x) * contact.normal.x +
        (defender.velocity.y - rammer.velocity.y) * contact.normal.y;
      damage = ramKineticDamage(closing) * exposure;
      break;
    }
  }
  return { initialCommand, reaction, mainDrive, damage, exposure };
}

const blindClose = chargeTrial(230, 0.75, false);
const warnedClose = chargeTrial(230, 0.75, true);
assert.equal(blindClose.initialCommand, 'translate');
assert.equal(warnedClose.initialCommand, 'translate', 'normal spacing still uses RCS');
assert.notEqual(
  warnedClose.reaction,
  'translate',
  'ram phase immediately invalidates lateral drift'
);
assert(
  warnedClose.exposure < 1.3 && blindClose.exposure > 1.8,
  'close charge turns a broadside hit into a protected contact'
);
assert(warnedClose.damage < blindClose.damage * 0.7, 'close charge reduces impact damage');
const blindFar = chargeTrial(380, 0.75, false);
const warnedFar = chargeTrial(380, 0.75, true);
assert(warnedFar.mainDrive, 'a distant charging opponent prompts powered evasion');
assert(warnedFar.damage < blindFar.damage * 0.7, 'powered evasion reduces closing impact damage');
console.log('ram defense', { blindClose, warnedClose, blindFar, warnedFar });
