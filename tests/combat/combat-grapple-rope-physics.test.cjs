'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const tetherGeometry = loadStandaloneTypeScriptModule(root, 'src/core/tether-geometry.ts');
const { fireCombatGrapple, advanceCombatGrapple } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-grapple-service.ts'
);
const { advanceCombatGrappleTether } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-grapple-physics.ts'
);
const { createStrategicCombatService } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-service.ts'
);

const sourcePoint = { x: 300, y: 400 };
const targetPoint = { x: 900, y: 400 };
assert.deepEqual(tetherGeometry.relativeVelocity({ x: 5, y: 8 }, { x: 12, y: 3 }), {
  x: 7,
  y: -5,
});
assert.equal(tetherGeometry.relativeSpeed({ x: 5, y: 8 }, { x: 12, y: 3 }), Math.hypot(7, -5));
assert.deepEqual(tetherGeometry.tetherAxis(sourcePoint, targetPoint), {
  distance: 600,
  normal: { x: 1, y: 0 },
});
assert.equal(
  tetherGeometry.projectTetherRadialVelocity(
    { x: 3, y: 4 },
    tetherGeometry.tetherAxis({ x: 0, y: 0 }, { x: 0, y: 1 })
  ),
  4,
  'grapple and other tether systems share radial velocity projection'
);
const exactTetherDistance = tetherGeometry.tetherAxis(sourcePoint, targetPoint).distance;
const hook = fireCombatGrapple('attacker', sourcePoint, targetPoint, 0, 100, 100, false, () => 0);
assert(hook && hook.success);
assert.equal(
  hook.ropeLength,
  exactTetherDistance,
  'hook flight starts from shared tether distance'
);
const attached = advanceCombatGrapple(hook, sourcePoint, targetPoint, 0.65);
assert(attached.resolved);

const movingTarget = { x: 820, y: 460 };
const attachmentAfterFlight = advanceCombatGrapple(hook, sourcePoint, movingTarget, 0.65);
assert.equal(
  attachmentAfterFlight.ropeLength,
  Math.hypot(movingTarget.x - sourcePoint.x, movingTarget.y - sourcePoint.y),
  'the rope must attach at the current separation after the hook flight'
);

function ship(id, x, tractorRangeMeters = 0) {
  return {
    setup: { tractorRangeMeters },
    id,
    position: { x, y: 400 },
    velocity: { x: 0, y: 0 },
    speed: 0,
    shieldHp: 0,
    hullHp: 100,
    subsystems: { engine: 100, tractor: tractorRangeMeters > 0 ? 100 : 0, maximum: 100 },
  };
}

const attacker = ship('attacker', 300);
const defender = ship('defender', 900);
defender.velocity.y = 34;
const rope = advanceCombatGrappleTether(attached, attacker, defender, 0.08);
assert(rope.ropeLength < attached.ropeLength, 'winch must reel in the rope');
assert(rope.tension > 0, 'a shortening taut rope must exert tension');
assert(
  Math.hypot(
    defender.position.x - attacker.position.x,
    defender.position.y - attacker.position.y
  ) <=
    rope.ropeLength + 1e-8,
  'the taut rope must constrain the ships to the reeled-in length'
);
assert(attacker.velocity.x > 0 && defender.velocity.x < 0, 'both ships must be pulled');
assert.equal(defender.velocity.y, 34, 'the rope must preserve tangential drift');
assert.equal(attacker.velocity.x + defender.velocity.x, 0, 'the tug must conserve pair momentum');
assert(!rope.tractorAssisted);

function simulatedReel(tractorRangeMeters) {
  const a = ship('attacker', 300, tractorRangeMeters);
  const b = ship('defender', 900);
  let line = attached;
  let steps = 0;
  for (; steps < 180; steps += 1) {
    line = advanceCombatGrappleTether(line, a, b, 0.08);
    a.position.x += a.velocity.x * 0.08;
    b.position.x += b.velocity.x * 0.08;
    if (b.position.x - a.position.x <= 140) return { steps, line };
  }
  throw Error('winch failed to couple the ships');
}
const onlyWinch = simulatedReel(0);
const withTractor = simulatedReel(800);
assert(withTractor.steps < onlyWinch.steps, 'tractor must couple sooner than the winch alone');
assert(withTractor.line.tractorAssisted, 'tractor assistance must be reported');
assert(onlyWinch.steps > 5, 'winch should take multiple simulation steps');

const outOfRange = ship('attacker', 300, 400);
const farTarget = ship('defender', 900);
const noAssist = advanceCombatGrappleTether(attached, outOfRange, farTarget, 0.08);
assert(!noAssist.tractorAssisted, 'distant tractor cannot assist the winch');

const disabledTractor = ship('disabled-tractor', 300, 800);
disabledTractor.subsystems.tractor = 0;
const disabledAssist = advanceCombatGrappleTether(
  attached,
  disabledTractor,
  ship('target', 900),
  0.08
);
assert(!disabledAssist.tractorAssisted, 'destroyed tractor can never assist boarding');

const missed = fireCombatGrapple(
  'attacker',
  sourcePoint,
  targetPoint,
  0,
  100,
  100,
  false,
  () => 0.99
);
assert(missed && !missed.success);
const noRope = advanceCombatGrappleTether(missed, outOfRange, farTarget, 0.08);
assert.equal(noRope, missed, 'failed hook must never create a connection');

function setup(id, tractorRangeMeters = 0) {
  return {
    id,
    name: id,
    shipId: 'patrol-60m-variant-01',
    shieldHp: 0,
    hullHp: 100,
    weapons: [],
    hitChance: 0.6,
    dodgeChance: 0,
    damageMultiplier: 1,
    criticalChance: 0,
    cycleTimeMultiplier: 1,
    combatSpeed: 95,
    tractorRangeMeters,
  };
}

const arena = {
  width: 2200,
  height: 1300,
  attackerPosition: { x: 600, y: 650 },
  defenderPosition: { x: 1000, y: 650 },
};
for (const owner of ['attacker', 'defender']) {
  let coupled = false;
  for (let seed = 1; seed <= 20 && !coupled; seed += 1) {
    const combat = createStrategicCombatService(setup('player', 850), setup('npc'), seed, arena);
    if (!combat.fireGrapple(owner)) continue;
    let snap = combat.getSnapshot();
    if (!snap.grapple.success) continue;
    assert.equal(combat.fireGrapple(owner), false);
    let hadMotionWhileAttached = false;
    for (let n = 0; n < 350 && !snap.winner; n += 1) {
      snap = combat.tick(0.08);
      if (snap.grapple?.resolved) {
        const separation = Math.hypot(
          snap.attacker.position.x - snap.defender.position.x,
          snap.attacker.position.y - snap.defender.position.y
        );
        assert(
          separation <= snap.grapple.ropeLength + 0.001,
          'the engaged tether must remain taut under both ship AIs'
        );
        hadMotionWhileAttached ||= snap.attacker.speed > 0 && snap.defender.speed > 0;
      }
    }
    assert(hadMotionWhileAttached, 'both ships should move during the attached phase');
    assert.equal(snap.boardingInitiator, owner, 'either side must be able to board');
    coupled = true;
  }
  assert(coupled, 'a successful grapple should dock for ' + owner);
}

console.log('PASS grapple tension, momentum, winch, tractor assistance and symmetric boarding');
