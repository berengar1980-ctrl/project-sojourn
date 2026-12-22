'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const grapple = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-grapple-service.ts'
);
assert.equal(grapple.grappleChance(100, 100), 0.3);
assert.equal(grapple.grappleChance(15, 100), 0.6);
assert.equal(grapple.grappleChance(0, 100), 0.6);
assert(grapple.grappleChance(50, 100) > 0.3);
assert(grapple.grappleChance(50, 100) < 0.6);

const origin = { x: 300, y: 400 };
const target = { x: 650, y: 400 };
assert.equal(
  grapple.fireCombatGrapple('attacker', origin, target, 1, 100, 100, false, () => 0),
  null
);
assert.equal(
  grapple.fireCombatGrapple('attacker', origin, target, 0, 100, 100, true, () => 0),
  null
);
const success = grapple.fireCombatGrapple(
  'attacker',
  origin,
  target,
  0,
  100,
  100,
  false,
  () => 0.29
);
assert.equal(success.success, true);
const miss = grapple.fireCombatGrapple('attacker', origin, target, 0, 100, 100, false, () => 0.31);
assert.equal(miss.success, false);
assert(grapple.advanceCombatGrapple(success, origin, target, 0.65).resolved);

const dock = loadStandaloneTypeScriptModule(root, 'src/systems/combat/combat-grapple-physics.ts');
const grappleShip = (x, vx = 0) => ({
  position: { x, y: 0 },
  velocity: { x: vx, y: 0 },
  setup: {
    shieldGeometry: {
      centerOffset: { x: 0, y: 0 },
      radiusX: 45,
      radiusY: 28,
      hull: { centerOffset: { x: 0, y: 0 }, radiusX: 39.6, radiusY: 24.64 },
    },
  },
});
assert(
  !dock.canDockGrappledShips(grappleShip(0), grappleShip(170)),
  'a distant grapple hit must not start a boarding battle'
);
assert(
  !dock.canDockGrappledShips(grappleShip(0, 40), grappleShip(96)),
  'close but rapidly separating hulls must not start boarding'
);
assert(
  !dock.canDockGrappledShips(grappleShip(0, 5), grappleShip(95, 7)),
  'docking cannot couple through the old invisible 95m separation'
);
assert(
  dock.canDockGrappledShips(grappleShip(0, 5), grappleShip(75, 7)),
  'boarding may start at actual hull-contact distance with settled velocity'
);

// A large shield does not permit boarding through the empty space around a smaller hull.
const smallerHull = (x) => {
  const vessel = grappleShip(x);
  vessel.setup.shieldGeometry.hull.radiusX = 25;
  return vessel;
};
assert(!dock.canDockGrappledShips(smallerHull(0), smallerHull(75)));
assert(dock.canDockGrappledShips(smallerHull(0), smallerHull(53)));

const combat = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-service.ts'
);
const ship = (id, aiControlled = false) => ({
  id,
  name: id,
  shipId: 'patrol-60m-variant-01',
  shieldHp: 0,
  hullHp: 100,
  weapons: [],
  hitChance: 0.6,
  dodgeChance: 0.1,
  damageMultiplier: 1,
  criticalChance: 0,
  cycleTimeMultiplier: 1,
  aiControlled,
  combatSpeed: 10,
});
const arena = {
  width: 1200,
  height: 800,
  attackerPosition: { x: 450, y: 400 },
  defenderPosition: { x: 650, y: 400 },
};
let victorious = false;
for (let seed = 1; seed <= 20 && !victorious; seed += 1) {
  const fight = combat.createStrategicCombatService(ship('player'), ship('npc'), seed, arena);
  assert.equal(fight.fireGrapple('attacker'), true);
  assert.equal(fight.fireGrapple('attacker'), false, 'only one shot permitted');
  if (!fight.getSnapshot().grapple.success) continue;
  for (let i = 0; i < 250 && !fight.getSnapshot().winner; i += 1) fight.tick(0.08);
  assert.equal(fight.getSnapshot().boardingInitiator, 'attacker');
  fight.resolveNpcBoarding(true);
  const destroyed = fight.getSnapshot();
  assert.equal(destroyed.winner, 'draw');
  assert.equal(destroyed.attacker.hullHp, 0);
  assert.equal(destroyed.defender.hullHp, 0);
  assert.equal(destroyed.boardingInitiator, null);
  victorious = true;
}
assert(victorious, 'successful grapple must lead to boarding');

{
  const resumed = combat.createStrategicCombatService(ship('player'), ship('npc'), 2, arena);
  if (resumed.fireGrapple('attacker') && resumed.getSnapshot().grapple.success) {
    for (let i = 0; i < 250 && !resumed.getSnapshot().winner; i += 1) resumed.tick(0.08);
    if (resumed.getSnapshot().boardingInitiator === 'attacker') {
      const elapsed = resumed.getSnapshot().elapsedSeconds;
      assert.equal(resumed.resumeAfterBoarding(), true, 'retreat must resume linked space combat');
      assert.equal(resumed.getSnapshot().winner, null);
      assert.equal(resumed.getSnapshot().boardingInitiator, null);
      assert.equal(resumed.getSnapshot().grapple, null);
      assert.equal(resumed.fireGrapple('attacker'), false, 'one grapple per fight');
      assert.equal(resumed.resumeAfterBoarding(), false, 'resuming twice must be impossible');
      resumed.tick(0.08);
      assert(resumed.getSnapshot().elapsedSeconds > elapsed, 'the fight must advance');
    }
  }
}

const npcFight = combat.createStrategicCombatService(ship('player'), ship('npc', true), 5, arena);
npcFight.tick(0.08);
assert.equal(
  npcFight.getSnapshot().grappleUsed.defender,
  false,
  'NPC must not launch without a crew advantage'
);

const roster = loadStandaloneTypeScriptModule(
  root,
  'src/systems/crew/crew-roster-service.ts'
).createCrewRosterService();
assert.deepEqual(roster.boardingEquipment(), []);
roster.grantBoardingEquipment('off_autopistol');
assert.deepEqual(roster.boardingEquipment(), ['off_autopistol']);

const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
assert(
  read('src/ui/combat/fleet-native-combat-panel.ts').includes("combat.fireGrapple('attacker')")
);
assert(read('src/ui/combat/combat-grapple-renderer.ts').includes('bounce'));
assert(read('src/app/game-controller.ts').includes('resolveControllerCombat(context,'));
assert(read('src/app/game-controller-combat-resolution.ts').includes('startCombatBoarding('));
assert(read('src/app/game-controller-combat-boarding.ts').includes('grantBoardingEquipment('));
assert(
  read('src/app/game-controller-combat-boarding.ts').includes(
    'combatBoardingCrew(snapshot.defender)'
  )
);
assert(
  !read('src/systems/combat/star-map-engagement-service.ts').includes('grantBoardingEquipment(')
);
console.log(
  'PASS once-only combat hooks, 30–60% chance, NPC attack, boarding and gear-only-on-boarding'
);

// The uncrewed hull is ineligible as both source and target, even with no shield.
for (const droneFirst of [true, false]) {
  const drone = { ...ship('gc87', true), shipId: '24m-security-drone' };
  const manned = ship('manned', true);
  const pair = droneFirst ? [drone, manned] : [manned, drone];
  const fight = combat.createStrategicCombatService(pair[0], pair[1], 29, arena);
  assert.equal(fight.fireGrapple('attacker'), false);
  assert.equal(fight.fireGrapple('defender'), false);
  for (let frame = 0; frame < 5; frame++) fight.tick(0.08);
  const state = fight.getSnapshot();
  assert.equal(state.grapple, null);
  assert.equal(state.grappleUsed.attacker, false);
  assert.equal(state.grappleUsed.defender, false);
  assert.equal(state.boardingInitiator, null);
}

{
  const { SHIP_COMPONENT_CATALOG } = loadStandaloneTypeScriptModule(
    root,
    'src/data/ships/ship-component-catalog.ts'
  );
  const rail = SHIP_COMPONENT_CATALOG.weapon.find((item) => item.id === 'weapon-railgun-1');
  const armed = (id) => ({
    ...ship(id, true),
    hullHp: 1,
    hitChance: 1,
    dodgeChance: 0,
    combatSpeed: 120,
    aiAggression: 90,
    accelerationMetersPerSecond2: 35,
    turnRateRadiansPerSecond: 0.8,
    weapons: [rail],
    weaponMounts: [{ slotIndex: 0, x: 0, y: 0, facing: 'forward' }],
  });
  const double = combat.createStrategicCombatService(armed('A'), armed('B'), 1, {
    width: 2400,
    height: 1600,
    attackerPosition: { x: 1000, y: 800 },
    defenderPosition: { x: 1200, y: 800 },
    attackerHeadingRadians: 0,
    defenderHeadingRadians: Math.PI,
    obstacles: [],
    asteroids: [],
  });
  for (let i = 0; i < 100 && !double.getStatus().winner; i++) double.advance(0.08);
  const final = double.getSnapshot();
  assert.equal(final.winner, 'draw');
  assert.equal(final.attacker.hullHp, 0);
  assert.equal(final.defender.hullHp, 0);
  assert.equal(final.outcomeReason, 'destruction');
  assert.equal(double.tick(0.08).elapsedSeconds, final.elapsedSeconds);
  assert.match(double.getCombatLog().at(-1).detail, /UNENTSCHIEDEN/);
  const restored = combat.createStrategicCombatService(
    armed('A'),
    armed('B'),
    1,
    {},
    JSON.parse(JSON.stringify(double.exportCareerState()))
  );
  assert.equal(restored.getStatus().winner, 'draw');
  assert.equal(restored.getSnapshot().elapsedSeconds, final.elapsedSeconds);
}
