'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const { chooseCombatFlightIntent } = loadStandaloneTypeScriptModule(
  path.resolve(__dirname, '../..'),
  'src/systems/combat/combat-flight-intent.ts'
);
const arena = { width: 4200, height: 2600, exitPoint: { x: 50, y: 1300 } };
const ship = (x, vx = 0) => ({
  position: { x, y: 1000 },
  velocity: { x: vx, y: 0 },
  speed: Math.abs(vx),
  headingRadians: 0,
  tactic: 'fight',
  mineStock: [],
  setup: { combatSpeed: 120, aiControlled: true, weapons: [] },
  subsystems: { engine: 100, tractor: 0 },
  strategy: { kind: 'frontal', focus: 'forward', desiredRange: 1000 },
});
function order(a, b, desired = 1000) {
  return chooseCombatFlightIntent(a, b, desired, arena, 0.08, false);
}

const close = ship(1000);
const neighbor = ship(1086);
const separation = order(close, neighbor);
assert.equal(separation.kind, 'extend');
assert(separation.direction.x < 0, 'close frontal ship must steer away from hull contact');
assert(separation.speedFactor > 0.7);

const attacker = ship(1000, 100);
const defender = ship(2000, -100);
attacker.headingRadians = Math.PI / 2;
assert.notEqual(order(attacker, defender).kind, 'pass', 'unaligned bow cannot start a flyby');
attacker.headingRadians = 0;
const pass = order(attacker, defender);
assert.equal(pass.kind, 'pass');
assert(pass.direction.y > 0, 'flyby uses a nonzero crossing lane');
assert(attacker.flightPass, 'flyby commits a ship-local travel direction');
defender.position.y = 1200;
assert.deepEqual(order(attacker, defender).direction, pass.direction);
assert.equal(order(attacker, defender).kind, 'pass', 'moving target does not cancel commitment');

const runner = ship(1000);
runner.tactic = 'flee';
runner.flightPass = {
  direction: { x: 1, y: 0 },
  startRange: 300,
  closestRange: 300,
  ageSeconds: 0,
};
const retreat = order(runner, defender);
assert.equal(retreat.kind, 'escape');
assert(retreat.direction.x < 0);
assert.equal(runner.flightPass, undefined, 'flee cancels attack commitment');

const atGate = ship(50);
atGate.position.y = 1300;
atGate.tactic = 'flee';
const outbound = order(atGate, defender);
assert.equal(outbound.kind, 'escape');
assert(outbound.direction.x < 0, 'escape gate keeps an outward heading at zero distance');

const rammer = ship(1000);
assert.equal(
  chooseCombatFlightIntent(rammer, defender, 1000, arena, 0.08, true).kind,
  'ram',
  'only the canonical ram decision may override a regular pass'
);
console.log('PASS independent flight intent, flyby commitment and explicit escape priority');

const { steerCombatRoute } = loadStandaloneTypeScriptModule(
  path.resolve(__dirname, '../..'),
  'src/systems/combat/combat-route-steering.ts',
  {
    'src/systems/combat/combat-asteroid-cover.ts': {
      asteroidCoverHeading: () => null,
    },
  }
);
function routeOrder(pilot, enemy, intent) {
  const steering = steerCombatRoute(
    pilot,
    enemy,
    'attacker',
    0.08,
    arena,
    [],
    { x: 1, y: 0 },
    false,
    {
      direction: intent.direction,
      targetSpeedFactor: intent.speedFactor,
      intentKind: intent.kind,
      destination: intent.destination,
    }
  );
  return (
    steering.destination ?? {
      x: pilot.position.x + steering.direction.x * 700,
      y: pilot.position.y + steering.direction.y * 700,
    }
  );
}
const pursuer = ship(1000);
const evader = ship(2000);
evader.tactic = 'flee';
evader.velocity.y = 80;
const pursuit = order(pursuer, evader);
assert.equal(pursuit.kind, 'pursuit');
assert.deepEqual(pursuit.destination, { x: 2000, y: 1240 });
assert.deepEqual(routeOrder(pursuer, evader, pursuit), pursuit.destination);
const orbit = ship(1000);
orbit.strategy = { kind: 'skirmish', focus: 'turret', desiredRange: 1000 };
const orbitTarget = ship(2000);
const lateral = order(orbit, orbitTarget);
assert.equal(lateral.kind, 'intercept');
assert(lateral.direction.y > 0);
assert.deepEqual(routeOrder(orbit, orbitTarget, lateral), { x: 1000, y: 1700 });
const approaching = ship(1000);
const movingTarget = ship(3000);
movingTarget.velocity.y = 50;
const intercept = order(approaching, movingTarget);
assert.deepEqual(intercept.destination, { x: 3000, y: 1030 });
assert.deepEqual(routeOrder(approaching, movingTarget, intercept), intercept.destination);

const { collisionThreat } = loadStandaloneTypeScriptModule(
  path.resolve(__dirname, '../..'),
  'src/systems/combat/combat-contact-review.ts'
);
const { shipContact } = loadStandaloneTypeScriptModule(
  path.resolve(__dirname, '../..'),
  'src/systems/combat/combat-ship-contact-geometry.ts'
);
const crossing = ship(1000, 100);
const crossingEnemy = ship(1400, -100);
crossingEnemy.position.y += 90;
for (const pilot of [crossing, crossingEnemy]) {
  pilot.shieldHp = 100;
  pilot.setup.nominalLengthMeters = 60;
  pilot.setup.shieldGeometry = { centerOffset: { x: 0, y: 0 }, radiusX: 35, radiusY: 35 };
}
assert(
  shipContact(crossing, crossingEnemy).required >
    shipContact(crossing, crossingEnemy, true).required
);
// 100 m is inside the shield-based warning but outside the hull-based warning.
crossingEnemy.position.y = 1100;
assert.equal(collisionThreat(crossing, crossingEnemy), false);
crossingEnemy.position.y = 1080;
assert.equal(collisionThreat(crossing, crossingEnemy), true);
const { evaluateSteeringSafety } = loadStandaloneTypeScriptModule(
  path.resolve(__dirname, '../..'),
  'src/systems/combat/combat-steering-safety.ts'
);
const hazards = {
  mines: false,
  obstacle: true,
  boundary: false,
  waypoint: true,
  cover: false,
  collision: false,
  detour: false,
};
const broadsidePilot = ship(1000);
broadsidePilot.strategy.focus = 'broadside';
assert.equal(evaluateSteeringSafety(broadsidePilot, hazards).canAim, true);
assert.equal(evaluateSteeringSafety(broadsidePilot, { ...hazards, waypoint: false }).canAim, false);
assert.equal(evaluateSteeringSafety(broadsidePilot, { ...hazards, collision: true }).canAim, false);

const stuck = ship(1000, 3);
const stuckEnemy = ship(1080, 3);
stuck.flightPass = {
  direction: { x: 1, y: 0 },
  focus: 'forward',
  startRange: 800,
  closestRange: 80,
  ageSeconds: 2,
};
assert.equal(order(stuck, stuckEnemy).kind, 'extend', 'close stalled flyby yields to separation');
assert.equal(stuck.flightPass, undefined);

// A loaded enemy should not be given a fresh close pass while all own guns cool.
const cooling = ship(1000);
const armedTarget = ship(1800);
const gun = {
  weapon: {
    mount: 'forward',
    rangeMeters: 1200,
    arcDegrees: 120,
    cooldownSeconds: 8,
    shieldDamage: 50,
    hullDamage: 50,
  },
};
for (const pilot of [cooling, armedTarget]) {
  pilot.setup.weapons = [gun];
  pilot.hullHp = 100;
  pilot.shieldHp = 100;
  pilot.cooldowns = [0];
  pilot.setup.cycleTimeMultiplier = 1;
}
cooling.cooldowns[0] = 6;
armedTarget.headingRadians = Math.PI;
assert.equal(
  order(cooling, armedTarget).kind,
  'extend',
  'cooling ship avoids a loaded hostile gun'
);
console.log('PASS tactical utility and cooldown-based spacing');

const { hostileArcDamage, maneuverUtility } = loadStandaloneTypeScriptModule(
  path.resolve(__dirname, '../..'),
  'src/systems/combat/combat-maneuver-utility.ts'
);
const exposed = ship(1200);
exposed.hullHp = 100;
exposed.shieldHp = 0;
const frontGun = ship(1000);
frontGun.setup.weapons = [gun];
frontGun.cooldowns = [0];
frontGun.setup.cycleTimeMultiplier = 1;
assert(hostileArcDamage(frontGun, exposed, arena, 2) > 0);
frontGun.headingRadians = Math.PI;
assert.equal(hostileArcDamage(frontGun, exposed, arena, 2), 0, 'rear blind spot has no bow fire');
frontGun.headingRadians = 0;
exposed.setup.armor = { front: 0, rear: 0.6, port: 0, starboard: 0 };
const armoredThreat = hostileArcDamage(frontGun, exposed, arena, 2);
exposed.setup.armor.rear = 0;
assert(hostileArcDamage(frontGun, exposed, arena, 2) > armoredThreat);
assert.equal(
  hostileArcDamage(
    frontGun,
    exposed,
    {
      ...arena,
      obstacles: [{ id: 'cover', position: { x: 1100, y: 1000 }, radius: 40 }],
    },
    2
  ),
  0,
  'asteroid cover blocks forecast incoming fire'
);
const before = structuredClone(exposed);
const candidate = {
  label: 'extend',
  baseline: 1,
  intent: { kind: 'extend', direction: { x: 1, y: 0 }, speedFactor: 0.85 },
};
assert(Number.isFinite(maneuverUtility(exposed, frontGun, candidate, [candidate], 600, arena)));
assert.deepEqual(exposed, before, 'tactical forecast cannot mutate a live flight actor');
console.log('PASS actual hostile arcs, armor facing, cover and detached maneuver forecast');
