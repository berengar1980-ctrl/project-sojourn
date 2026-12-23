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

{
  const load = (name) =>
    loadStandaloneTypeScriptModule(root, 'src/ui/combat/cinematic/cinematic-' + name + '.ts');
  const { ActionTracker, approach } = load('action');
  const { trackedMissile } = load('events');
  const { CinematicReplay } = load('replay');
  const a = { ...first.attacker, velocity: { x: 100, y: 0 } };
  const b = { ...first.defender, position: { x: 1400, y: 690 }, velocity: { x: -100, y: 0 } };
  const pair = duel(a, b);
  assert.deepEqual(approach(a, b), { seconds: 2, distance: 90 });
  assert.equal(approach(a, { ...b, velocity: { x: 120, y: 0 } }), null);
  const choose = (state, tracker = new ActionTracker(), now = 0) =>
    tracker.choose([state], escaped, now, () => 60)?.kind;
  assert.equal(choose(pair), 'pass');
  assert.equal(choose(duel({ ...a, ramPhase: 'impact' }, b)), 'ramRun');
  assert.equal(choose({ ...pair, boardingInitiator: 'attacker' }), 'boarding');
  assert.equal(choose(duel({ ...a, tractorLocked: true }, first.defender)), 'tractor');
  assert.equal(choose(duel({ ...a, tactic: 'flee' }, first.defender)), 'escape');
  assert.equal(
    choose(
      duel(
        { ...a, strategy: { focus: 'broadside' }, weaponTelemetry: [{ cooldownRemaining: 0.2 }] },
        first.defender
      )
    ),
    'broadside'
  );
  assert.equal(
    choose(duel({ ...a, strategy: { phase: 'fire' }, readyWeapons: 2 }, first.defender)),
    'salvo'
  );
  const arrival = new ActionTracker();
  choose(first, arrival);
  assert.equal(choose(duel(first.attacker, second.attacker), arrival, 1), 'arrival');
  assert.equal(
    choose(
      duel(a, first.defender, {
        arena: { ...arena, asteroids: [{ id: 'r', position: { x: 1200, y: 675 }, radius: 25 }] },
      })
    ),
    'rock'
  );
  const follow = new CinematicDirector();
  follow.start(camera, 0);
  follow.update(camera, [pair], escaped, 1600, 900, 0);
  assert.equal(follow.highlight, 0);
  for (let i = 1; i <= 180; i++) {
    const time = i / 60;
    follow.update(
      camera,
      [
        duel(
          { ...a, position: { x: 1000 + 100 * time, y: 600 } },
          { ...b, position: { x: 1400 - 100 * time, y: 690 } }
        ),
      ],
      escaped,
      1600,
      900,
      time
    );
  }
  assert.equal(follow.highlight, 1, 'confirmed near pass produces one highlight');
  assert.equal(follow.replayRate, 0.55);
  follow.stop(camera);
  assert.deepEqual(camera.pose(), original);
  const shot = { ...missile, owner: 'attacker' };
  const observer = new CinematicEvents();
  const launch = duel(a, b, { projectiles: [shot] });
  const launchEvent = observer.observe([launch], collectShips([launch]), escaped);
  const moved = duel(a, second.defender, {
    projectiles: [{ ...shot, sourceShipId: 'a', targetShipId: 'b' }],
  });
  const other = { ...second, projectiles: [shot] };
  assert.equal(trackedMissile(launchEvent, [other, moved]).duel, moved);
  assert.equal(
    observer.observe([moved], collectShips([moved]), escaped),
    undefined,
    'no repeat launch after reassignment'
  );
  const replay = new CinematicReplay();
  const labels = [];
  const ctx = {
    save() {},
    restore() {},
    drawImage() {},
    fillText(label) {
      labels.push(label);
    },
  };
  const canvas = {
    width: 400,
    height: 300,
    ownerDocument: { createElement: () => ({ getContext: () => ctx }) },
  };
  for (let i = 0; i < 50; i++) replay.draw(canvas, ctx, 400, 300, i / 30, i >= 20 ? 1 : 0, 0.35);
  assert(labels.some((label) => label.includes('0.35')));
  replay.reset();
  labels.length = 0;
  replay.draw(canvas, ctx, 400, 300, 3, 0);
  assert.equal(labels.length, 0);
  console.log('PASS predictive tracking, near pass, missile identity and replay speed');
}

{
  const live = new CinematicDirector();
  live.configure({ live: true, rotation: false, shipId: null, interval: 5.5 });
  live.start(camera, 0);
  live.update(camera, battles, escaped, 1600, 900, 0);
  live.update(camera, [destroyed, first], escaped, 1600, 900, 1);
  assert.equal(live.highlight, 0, 'live shots do not cut to action highlights');
  live.stop(camera);
  const cinema = new CinematicDirector();
  cinema.start(camera, 0);
  cinema.update(camera, battles, escaped, 1600, 900, 0);
  cinema.update(camera, [destroyed, first], escaped, 1600, 900, 1);
  assert.equal(cinema.highlight, 1);
  assert.equal(cinema.replayRate, 0.35);
  cinema.stop(camera);
  assert.deepEqual(camera.pose(), original);
}

{
  const load = (file) => loadStandaloneTypeScriptModule(root, 'src/ui/combat/' + file + '.ts');
  const { CombatPresentation, listenerPosition } = load('combat-presentation');
  const calls = [];
  const audio = { play: (...args) => calls.push(args) };
  const effects = new CombatPresentation(audio);
  const view = new CombatCamera();
  const a = {
    ...ship('alpha', 600, 1300),
    hullMaxHp: 100,
    subsystems: { maximum: 50, engine: 50, tractor: 50 },
  };
  const b = { ...ship('beta', 2100, 1300), hullMaxHp: 100 };
  const hidden = new Set();
  const update = (time, replay = false, angle = 0) =>
    effects.update(
      [duel(a, b), duel(a, b)],
      hidden,
      view,
      1200,
      800,
      angle,
      time,
      replay,
      () => ({})
    );
  update(0);
  assert.equal(audio.drive.state.id, 'beta');
  assert.equal(calls.length, 0);
  assert(listenerPosition(100, 400, 1200, 800, 0).gain < 1);
  assert(listenerPosition(100, 400, 1200, 800, Math.PI).pan > 0);
  a.shieldHp = 70;
  update(0.1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'shield');
  assert(calls[0][2] < 0);
  update(0.3);
  assert.equal(calls.length, 1);
  a.subsystems = { ...a.subsystems, engine: 25 };
  update(1.3);
  assert.equal(calls[1][0], 'hull');
  const lines = [];
  const ctx = {
    save() {},
    restore() {},
    measureText: () => ({ width: 200 }),
    fillRect() {},
    fillText: (line) => lines.push(line),
  };
  effects.draw(ctx, 1200, 800, 1.4);
  assert.match(lines[0], /Antrieb/);
  assert.match(lines[0], /^BORD/);
  view.follow(a.position, 1200, 800, 3000, 2600);
  assert.deepEqual(view.project(a.position, 1200, 800, 3000, 2600), { x: 600, y: 400 });
  view.offsetX = 0;
  view.offsetY = 0;
  a.hullHp = 20;
  update(1.6, true);
  assert.equal(calls.length, 2);
  assert(audio.silenceDrive);
  update(1.9, false, null);
  assert.equal(audio.drive, null);
  assert(!audio.silenceDrive);
  assert.equal(calls.length, 2);
  hidden.add('beta');
  b.hullHp = 0;
  update(2.4);
  assert.equal(calls.length, 2);
  a.hullHp = 0;
  update(2.6);
  assert.equal(calls[2][0], 'destruction');
  effects.reset();
  update(3);
  assert.equal(calls.length, 3);
  effects.draw(ctx, 1200, 800, 3);
  assert.equal(lines.length, 1);
  const radio = new CombatPresentation();
  const receive = (t, resolved) =>
    radio.update(
      [
        duel(
          { ...a, hullHp: 100 },
          { ...b, hullHp: 100 },
          { grapple: { owner: 'defender', success: true, resolved } }
        ),
      ],
      new Set(),
      view,
      1200,
      800,
      0,
      t,
      false,
      () => ({})
    );
  receive(0, false);
  receive(1, false);
  radio.draw(ctx, 1200, 800, 1);
  assert.equal(lines.length, 1);
  receive(2, true);
  radio.draw(ctx, 1200, 800, 2);
  assert.match(lines[1], /^OFFENER KANAL/);
  receive(9, false);
  receive(10, true);
  radio.draw(ctx, 1200, 800, 10);
  assert.equal(lines.length, 2);

  const { drawSubsystemLeaks } = load('combat-damage-visual');
  const { drawContactFlash } = load('combat-impact-visual-batch');
  const { drawShipDestruction } = load('ship-destruction-visual');
  const origins = [],
    arcs = [],
    rays = [];
  const paint = {
    save() {},
    restore() {},
    translate: (...args) => origins.push(args),
    rotate() {},
    beginPath() {},
    fill() {},
    stroke() {},
    moveTo() {},
    lineTo: (...args) => rays.push(args),
    arc: (...args) => arcs.push(args),
    fillRect() {},
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  const geometry = { center: { x: 50, y: 25 }, width: 100, height: 50, angle: 0 };
  const mounts = {
    pivot: geometry.center,
    sourceWidth: 100,
    sourceHeight: 50,
    engines: [{ x: 5, y: 25 }],
    tractorBeams: [{ x: 86, y: 20 }],
  };
  drawSubsystemLeaks(paint, geometry, mounts, a.subsystems, 1);
  assert.deepEqual(origins, [[5, 25]]);
  drawSubsystemLeaks(paint, geometry, mounts, { engine: 50, tractor: 0, maximum: 50 }, 2);
  assert.deepEqual(origins[1], [86, 20]);
  arcs.length = 0;
  drawContactFlash(paint, geometry.center, 'shield', 0.4, 50, 1);
  assert.equal(arcs.length, 1);
  drawContactFlash(paint, geometry.center, 'hull', 0.4, 50, 1);
  assert.equal(rays.length, 5);
  arcs.length = 0;
  drawShipDestruction(paint, 0, 0, 100, 1.5);
  assert.equal(arcs.length, 1, 'secondary flare on departing debris');
  assert(Math.hypot(arcs[0][0], arcs[0][1]) > 100);
  drawShipDestruction(paint, 0, 0, 100, 3);
  assert.equal(arcs.length, 1);
  console.log('PASS camera listener, radio, subsystem vents, hit layers and secondary breakup');
}
