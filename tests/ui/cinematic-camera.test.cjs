'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { CombatCamera } = loadStandaloneTypeScriptModule(root, 'src/ui/combat/combat-camera.ts');
const { CinematicDirector } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/combat/cinematic/cinematic-director.ts'
);
const { CinematicEvents, collectShips } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/combat/cinematic/cinematic-events.ts'
);
const camera = new CombatCamera();
camera.restorePose({ zoom: 2, offsetX: 75, offsetY: -30 });
const original = camera.pose();
const director = new CinematicDirector();
const arena = { width: 4200, height: 2600 };
const ship = (id, x, y, hullHp = 100, shieldHp = 100) => ({
  id,
  shipId: id,
  position: { x, y },
  headingRadians: 0,
  hullHp,
  shieldHp,
});
const duel = (a, b, extra = {}) => ({
  attacker: a,
  defender: b,
  arena,
  winner: null,
  projectiles: [],
  beams: [],
  combatLog: [],
  ...extra,
});
const first = duel(ship('a', 1000, 600), ship('b', 1400, 600));
const second = duel(ship('c', 3100, 1900), ship('d', 3500, 1900));
const battles = [first, second];
const frozen = JSON.stringify(battles);
const escaped = new Set();

director.update(camera, battles, escaped, 1600, 900, 0);
assert.deepEqual(camera.pose(), original);
director.start(camera, 0);
for (let frame = 0; frame < 180; frame++)
  director.update(camera, battles, escaped, 1600, 900, frame / 60);
const midpoint = camera.project({ x: 1200, y: 600 }, 1600, 900, arena.width, arena.height);
assert(Math.abs(midpoint.x - 800) < 3);
assert(Math.abs(midpoint.y - 450) < 3);
assert(camera.zoom > 2 && camera.zoom <= 8);
assert.equal(JSON.stringify(battles), frozen);

director.configure({ interval: 3, rotation: false, shipId: 'c' });
for (let frame = 180; frame < 420; frame++)
  director.update(camera, battles, escaped, 1600, 900, frame / 60);
const followed = camera.project(second.attacker.position, 1600, 900, arena.width, arena.height);
assert(Math.abs(followed.x - 800) < 100);
assert(Math.abs(followed.y - 450) < 3);
assert.equal(director.angle, 0);
director.stop(camera);
assert.deepEqual(camera.pose(), original);
assert.equal(director.active, false);

const events = new CinematicEvents();
const observe = (duels) => events.observe(duels, collectShips(duels), escaped);
assert.equal(observe(battles), undefined);
const missile = { kind: 'missile', id: 1, position: { x: 1200, y: 600 } };
const firing = duel(first.attacker, first.defender, { projectiles: [missile] });
assert.equal(observe([firing, second]).kind, 'missile');
assert.equal(observe([firing, second]), undefined);
const log = [{ side: 'attacker', detail: 'MINE_DETONATE ion shield 10' }];
const detonation = duel(first.attacker, first.defender, { combatLog: log });
assert.equal(observe([detonation, second]).kind, 'mine');
assert.equal(observe([detonation, second]), undefined);
const shield = duel(first.attacker, ship('b', 1400, 600, 100, 0), { combatLog: log });
const destroyed = duel(second.attacker, ship('d', 3500, 1900, 0));
assert.equal(observe([shield, destroyed]).kind, 'destruction');
const criticalEvents = new CinematicEvents();
const healthy = duel(first.attacker, { ...first.defender, hullMaxHp: 100 });
criticalEvents.observe([healthy], collectShips([healthy]), escaped);
const critical = duel(first.attacker, { ...healthy.defender, hullHp: 25 });
const criticalEvent = criticalEvents.observe([critical], collectShips([critical]), escaped);
assert.equal(criticalEvent.kind, 'critical');
assert.equal(criticalEvents.observe([critical], collectShips([critical]), escaped), undefined);

const fleet = [...battles, duel(ship('e', 900, 2000), ship('f', 3300, 500))];
const fleetDirector = new CinematicDirector();
fleetDirector.start(camera, 0);
for (let frame = 0; frame < 180; frame++)
  fleetDirector.update(camera, fleet, escaped, 1600, 900, frame / 60, () => 400);
for (const combat of fleet) {
  for (const vessel of [combat.attacker, combat.defender]) {
    const point = camera.project(vessel.position, 1600, 900, arena.width, arena.height);
    assert(point.x > 0 && point.x < 1600);
    assert(point.y > 77 && point.y < 823);
  }
}
fleetDirector.stop(camera);
assert.deepEqual(camera.pose(), original);

const modes = ['balanced', 'action', 'documentary', 'epic'];
for (const mode of modes) {
  const shotDirector = new CinematicDirector();
  shotDirector.configure({ interval: 3, rotation: false, shipId: null, mode, shake: false });
  shotDirector.start(camera, 0);
  for (let frame = 0; frame < 2400; frame++) {
    shotDirector.update(camera, fleet, escaped, 1600, 900, frame / 60);
    assert(Number.isFinite(camera.zoom) && camera.zoom >= 0.45 && camera.zoom <= 8);
    assert(Number.isFinite(camera.offsetX) && Number.isFinite(camera.offsetY));
    assert.equal(shotDirector.angle, 0);
  }
  shotDirector.stop(camera);
  assert.deepEqual(camera.pose(), original);
}
console.log('PASS cinematic camera restoration, fleet framing, profiles and weighted events');

{
  const windowEvents = new CinematicEvents();
  const windowLog = Array.from({ length: 80 }, () => ({ side: 'system', detail: 'sample' }));
  const observeWindow = () => {
    const state = { ...first, combatLog: windowLog.slice(-80) };
    return windowEvents.observe([state], collectShips([state]), escaped);
  };
  assert.equal(observeWindow(), undefined);
  for (let count = 0; count < 2; count++) {
    windowLog.push({
      timeSeconds: count + 1,
      side: 'attacker',
      detail: 'MINE_DETONATE ion shield 10',
    });
    assert.equal(observeWindow()?.kind, 'mine');
    assert.equal(observeWindow(), undefined);
  }
}

{
  const { appendCombatImpacts } = loadStandaloneTypeScriptModule(
    root,
    'src/ui/combat/combat-effect-clock.ts'
  );
  const tracker = new CinematicEvents();
  const recentImpacts = Array.from({ length: 64 }, (_, serial) => ({
    serial,
    target: 'defender',
    layer: 'shield',
    position: { x: 1, y: 2 },
  }));
  const state = { ...first, recentImpacts, lastImpact: recentImpacts.at(-1) };
  const live = collectShips([state]);
  const sample = () => tracker.observe([state], live, escaped);
  const effects = [];
  assert.equal(sample(), undefined);
  let scans = 0;
  const iterator = recentImpacts[Symbol.iterator].bind(recentImpacts);
  recentImpacts[Symbol.iterator] = () => {
    scans++;
    return iterator();
  };
  for (let i = 0; i < 120; i++) {
    assert.equal(sample(), undefined);
    assert.equal(appendCombatImpacts(state, effects, 63, i / 60), 63);
  }
  assert.equal(scans, 0, 'unchanged native history is not traversed on live frames');
  const hit = { ...state.lastImpact, serial: 64, mineBlast: {}, targetShipId: 'former-target' };
  recentImpacts.shift();
  recentImpacts.push(hit);
  state.lastImpact = hit;
  assert.equal(sample()?.shipId, 'former-target');
  assert.equal(sample(), undefined);
  assert.equal(appendCombatImpacts(state, effects, 63, 2), 64);
  assert.equal(effects.length, 1);
  recentImpacts.push({ ...hit, serial: 65, mineBlast: undefined });
  assert.equal(
    appendCombatImpacts(state, effects, 64, 3),
    65,
    'contact spark after last weapon impact'
  );
  tracker.reset();
  assert.equal(sample(), undefined);
}
