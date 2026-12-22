'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { drawLocalNpcCombatEffects } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/local-space/local-space-npc-combat-effects.ts'
);
const source = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const calls = [];
const ctx = {
  beginPath: () => calls.push('beginPath'),
  moveTo: () => calls.push('moveTo'),
  lineTo: () => calls.push('lineTo'),
  stroke: () => calls.push('stroke'),
};
const camera = { worldToScreen: (point) => point, scale: (radius) => radius };
const beam = {
  id: 5,
  family: 'pulse_laser',
  ttlSeconds: 0.18,
  maxTtlSeconds: 0.2,
  origin: { x: 10, y: 20 },
  end: { x: 100, y: 200 },
};
const finished = {
  winner: 'attacker',
  attacker: { id: 'pirate' },
  defender: { id: 'security-drone:field' },
  beams: [beam],
  projectiles: [],
  elapsedSeconds: 12,
  recentImpacts: [],
  lastImpact: null,
};
drawLocalNpcCombatEffects(ctx, camera, [finished], 800, 600);
assert.equal(calls.length, 0, 'A finished NPC duel must never display frozen beams');
drawLocalNpcCombatEffects(
  ctx,
  camera,
  [{ ...finished, winner: null, beams: [{ ...beam, ttlSeconds: 0 }] }],
  800,
  600
);
assert.equal(calls.length, 0, 'Expired laser/tractor beams must not display at all');
const { drawVisibleCombatBeams, drawVisibleCombatProjectiles, visibleCombatThrows } =
  loadStandaloneTypeScriptModule(root, 'src/ui/combat/fleet-native-combat-weapon-visibility.ts');
const active = { id: 3, kind: 'missile', sourceShipId: 'pirate', targetShipId: 'original' };
const frozen = { id: 4, kind: 'missile' };
const battle = {
  ...finished,
  projectiles: [active, frozen],
  thrownAsteroids: [{ asteroidId: 'old' }, { asteroidId: 'released', sourceShipId: 'pirate' }],
};
const visible = [];
drawVisibleCombatBeams(battle, false, (item) => visible.push(item));
drawVisibleCombatProjectiles(battle, false, (item) => visible.push(item));
assert.deepEqual(visible, [active], 'Only live fleet flights survive the original duel');
assert.deepEqual(
  visibleCombatThrows(battle).map((rock) => rock.asteroidId),
  ['released']
);
assert.equal(visibleCombatThrows({ ...battle, winner: null }).length, 2);
const grapple = source('src/ui/combat/combat-grapple-renderer.ts');

assert(
  grapple.includes('if (!grapple || model.winner !== null) return;'),
  'Resolved combat may not leave a permanent grapple or tractor tether'
);
console.log('PASS completed combat clears local and native laser/tractor VFX');
