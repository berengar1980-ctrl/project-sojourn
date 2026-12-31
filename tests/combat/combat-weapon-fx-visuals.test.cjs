'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const effects = loadStandaloneTypeScriptModule(root, 'src/ui/combat/combat-weapon-fx-renderer.ts');
const { AUTOCANNON_ROUNDS, AUTOCANNON_ROUND_INTERVAL, RAIL_LANCE_SECONDS } =
  loadStandaloneTypeScriptModule(root, 'src/core/combat-visual-timings.ts');

const start = { x: 30, y: 50 };
const end = { x: 730, y: 50 };
const arc = effects.ionArcVertices(start, end, 7, 3);
assert.equal(arc.length, 15, 'ion bolt consists of fourteen lightning segments');
assert.deepEqual(arc[0], start, 'ion bolt starts at the hardpoint');
assert.deepEqual(arc.at(-1), end, 'ion bolt ends exactly at the impact');
assert.deepEqual(arc, effects.ionArcVertices(start, end, 7, 3), 'fixed seed is deterministic');
assert.notDeepEqual(
  arc,
  effects.ionArcVertices(start, end, 7, 4),
  'ion bolt should flicker between animation frames'
);

for (const age of [0, 0.2, 0.7, 1.2]) {
  for (let index = 1; index <= 32; index += 1) {
    const point = effects.railLanceParticle(start, end, index, age);
    assert(point.x >= start.x && point.x <= end.x, 'micro particle stays along the rail lane');
    assert(Math.abs(point.y - 50) < 3.5, 'micro particle must orbit tightly, not fly away');
  }
}

const volley = [];
const flightSeconds = 0.7;
for (let index = 0; index < AUTOCANNON_ROUNDS; index += 1) {
  const spawn = index * AUTOCANNON_ROUND_INTERVAL + 0.001;
  const positions = effects.autocannonTracers(spawn, flightSeconds);
  assert(
    positions.some((tracer) => tracer.index === index && tracer.progress > 0),
    'every round in the seven-shot burst has its own emission'
  );
  volley.push(index);
}
assert.equal(volley.length, 7, 'autocannon always fires seven *visual* streaks');
assert.equal(effects.autocannonTracers(-0.1, 0.7).length, 0);
assert.equal(effects.autocannonTracers(3, 0.7).length, 0);

function mockContext() {
  const strokes = [];
  const fills = [];
  const paths = [];
  let vertices = [];
  const context = {
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    rect() {},
    clip() {},
    closePath() {},
    beginPath() {
      vertices = [];
    },
    moveTo(x, y) {
      vertices.push({ x, y });
    },
    lineTo(x, y) {
      vertices.push({ x, y });
    },
    ellipse() {},
    createRadialGradient() {
      return { addColorStop() {} };
    },
    fillRect() {
      fills.push({ opacity: this.globalAlpha });
    },
    arc() {},
    stroke() {
      strokes.push({ opacity: this.globalAlpha, width: this.lineWidth });
      paths.push(vertices.slice());
    },
    fill() {
      fills.push({ opacity: this.globalAlpha });
    },
  };
  return { context, strokes, fills, paths };
}

const initial = mockContext();
effects.drawRailgunLance(initial.context, start, end, 0.02);
assert(initial.strokes.length >= 5, 'railgun draws its needle and tapered kinetic wake');
assert(initial.fills.length > 0, 'muzzle impulse is visible');
assert(
  initial.paths.flat().some((p) => p.x === 0),
  'wake starts at the real muzzle'
);
assert(
  initial.paths.flat().every((p) => p.x <= 320),
  'the kinetic head has not reached the target'
);
const stepped = mockContext();
effects.drawRailgunLance(stepped.context, start, end, 0.08);
assert(stepped.strokes.length > 0, 'the wake survives an entire 80 ms combat step');
assert(
  stepped.paths.flat().some((p) => p.x === 700),
  'wake reaches the recorded contact'
);
const late = mockContext();
effects.drawRailgunLance(late.context, start, end, 0.245);
assert.equal(late.strokes.length, 0, 'the finite wake expires, never becoming a permanent beam');
assert.equal(late.fills.length, 0);
const corona = mockContext();
effects.drawIonCannonArc(corona.context, start, end, 0.04, 7);
assert(
  corona.paths.length > 0 && corona.paths.flat().every((p) => p.x > 350 && p.x < 390),
  'Koronafalle is a travelling discharge, not a tether'
);
const expiredCorona = mockContext();
effects.drawIonCannonArc(expiredCorona.context, start, end, 0.08, 7);
assert.equal(expiredCorona.strokes.length, 0, 'only the separate impact remains after contact');
assert.equal(RAIL_LANCE_SECONDS, 1.35);
const flechettes = mockContext();
effects.drawVisionFrontRepeater(flechettes.context, start, end, 0.04);
assert(
  flechettes.strokes.length >= 5 && flechettes.fills.length >= 1,
  'one repeater fire event renders a sharp pulse and muzzle impulse'
);
const shattered = mockContext();
effects.drawVisionRepeaterImpact(shattered.context, end, 0.1, 13, false);
assert(
  shattered.strokes.length >= 2 && shattered.fills.length >= 4,
  'hull strike draws a staggered splitter signature'
);

const burst = mockContext();
effects.drawAutocannonBurst(burst.context, start, end, 0.25, 0.7);
assert(burst.strokes.length >= 4, 'overlapping tracer rounds are actually rendered');
const empty = mockContext();
effects.drawAutocannonBurst(empty.context, start, end, 3, 0.7);
assert.equal(empty.strokes.length, 0, 'completed autocannon bursts leave no ghost tracers');

const gameplay = fs.readFileSync(
  path.join(root, 'src/systems/combat/strategic-combat-weapons.ts'),
  'utf8'
);
const snapshot = fs.readFileSync(
  path.join(root, 'src/systems/combat/strategic-combat-runtime-snapshot.ts'),
  'utf8'
);
const combatService = fs.readFileSync(
  path.join(root, 'src/systems/combat/strategic-combat-service.ts'),
  'utf8'
);
const renderer = fs.readFileSync(
  path.join(root, 'src/ui/combat/fleet-native-combat-renderer.ts'),
  'utf8'
);
const nativeWeaponPainters = fs.readFileSync(
  path.join(root, 'src/ui/combat/combat-native-weapon-painters.ts'),
  'utf8'
);
const fleetRenderer = fs.readFileSync(
  path.join(root, 'src/ui/combat/fleet-native-combat-renderer.ts'),
  'utf8'
);
const nativeBeam = fs.readFileSync(path.join(root, 'src/ui/combat/combat-beam-visual.ts'), 'utf8');
assert(gameplay.includes('origin: { ...muzzle }'), 'projectiles remember actual weapon muzzles');
assert(snapshot.includes('origin: { ...projectile.origin }'), 'origin is detached in snapshots');
assert(
  combatService.includes("from './strategic-combat-runtime-snapshot'"),
  'native combat service uses the shared snapshot projection'
);
assert(
  renderer.includes('drawCombatBeamVisual(') && nativeBeam.includes('drawIonCannonArc('),
  'game renderer dispatches ion cannon lightning'
);
assert(
  renderer.includes('drawCombatBeamVisual(') && nativeBeam.includes('drawRailgunLance('),
  'game renderer dispatches railgun lance'
);
assert(
  fleetRenderer.includes('paintNativeAutocannonBursts(') &&
    nativeWeaponPainters.includes('drawVisionAutocannon('),
  'game renderer dispatches upgraded seven-round autocannon salvo'
);
assert(
  !gameplay.includes('AUTOCANNON_ROUNDS'),
  'seven visual rounds must never multiply physical damage or ammunition usage'
);

console.log('PASS weapon FX flight, particles, fade, seven-shot cadence and renderer integration');

const tractorCalls = [];
const { drawCombatBeamVisual } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/combat/combat-beam-visual.ts',
  {
    'src/ui/combat/combat-tractor-visual.ts': {
      drawCombatTractorLink(...args) {
        tractorCalls.push(args.slice(1));
      },
    },
    'src/ui/combat/combat-weapon-vision-renderer.ts': {
      drawVisionPulseLaser() {
        throw new Error('tractor must not render as a pulse laser');
      },
    },
  }
);
const tractor = {
  id: 1,
  kind: 'tractor',
  family: 'pulse_laser',
  tractorMotion: 'push',
  ttlSeconds: 0.38,
  maxTtlSeconds: 0.38,
};
drawCombatBeamVisual({}, tractor, start, end);
assert.deepEqual(tractorCalls.pop(), [start, end, 0, 'push', 1]);
drawCombatBeamVisual({}, { ...tractor, ttlSeconds: 0 }, start, end);
assert.equal(tractorCalls.length, 0);
