'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (module) => loadStandaloneTypeScriptModule(root, module);
const { applyCombatRamImpact } = load('src/systems/combat/combat-ram-impact.ts');
const { ShieldImpactRenderer, shieldFlashProfile } = load('src/ui/ships/shield-impact-renderer.ts');
const { advanceShieldImpacts } = load('src/systems/shields/shield-service.ts');

const weak = shieldFlashProfile({ source: 'laser', strength: 0.1 });
const strong = shieldFlashProfile({ source: 'laser', strength: 0.9 });
const ram = shieldFlashProfile({ source: 'ship', strength: 1 });
assert(strong.radius > weak.radius * 3);
assert(strong.branches > weak.branches);
assert(strong.arc > weak.arc);
assert(ram.radius > 2 && ram.arc > Math.PI * 0.9);
assert(ram.flash > 0.9);

function vessel(x, headingRadians, velocity, shieldHp = 100) {
  return {
    setup: {
      shipId: 'patrol-60m-player-01',
      shieldGeometry: { centerOffset: { x: 0, y: 0 }, radiusX: 30, radiusY: 20, modifier: 1 },
    },
    position: { x, y: 0 },
    velocity: { x: velocity, y: 0 },
    headingRadians,
    shieldHp,
    shieldMaxHp: 100,
    shieldImpacts: [],
    hullHp: 200,
    subsystems: { engine: 200 },
  };
}

const first = vessel(0, 0, 85);
const second = vessel(40, Math.PI, -85);
const runtime = {
  attacker: first,
  defender: second,
  elapsedSeconds: 2,
  combatLog: [],
  impactSerial: 0,
  recentImpacts: [],
};
assert(applyCombatRamImpact(runtime) > 0);
for (const ship of [first, second]) {
  assert.equal(ship.ramShieldImpacts.length, 1);
  const hit = ship.ramShieldImpacts[0];
  assert.equal(hit.source, 'ship');
  assert(hit.strength > 0.95);
  assert(hit.surfaceAnchor.x > 0.99);
  assert.equal(ship.shieldImpacts.length, 0, 'weapon impact identities remain untouched');
  assert.equal(advanceShieldImpacts(ship.ramShieldImpacts, 2).length, 0);
}
assert.equal(runtime.recentImpacts.length, 1, 'no additional damage event');
assert.equal(applyCombatRamImpact(runtime), 0);
assert.equal(first.ramShieldImpacts.length, 1);

const unshielded = vessel(40, Math.PI, -85, 0);
const protectedShip = vessel(0, 0, 85);
assert(
  applyCombatRamImpact({
    attacker: protectedShip,
    defender: unshielded,
    elapsedSeconds: 2,
    combatLog: [],
  }) > 0
);
assert.equal(unshielded.ramShieldImpacts, undefined);
assert.equal(protectedShip.ramShieldImpacts.length, 1);
console.log('PASS shield strength scaling, bilateral collision flashes, expiry and shield gating');

// Exercise the actual canvas projection instead of matching the old pixel formula.
function renderHit(center, angle, ageSeconds) {
  const transforms = [];
  const gradients = [];
  let clips = 0;
  let closed = 0;
  const context = {
    save() {},
    restore() {},
    translate(x, y) {
      transforms.push(['translate', x, y]);
    },
    rotate(value) {
      transforms.push(['rotate', value]);
    },
    scale(x, y) {
      transforms.push(['scale', x, y]);
    },
    beginPath() {},
    arc() {},
    ellipse() {},
    moveTo() {},
    lineTo() {},
    closePath() {
      closed += 1;
    },
    clip() {
      clips += 1;
    },
    fillRect() {},
    fill() {},
    stroke() {},
    createRadialGradient(x, y, _r0, _x1, _y1, radius) {
      const stops = [];
      gradients.push({ x, y, radius, stops });
      return {
        addColorStop(offset, color) {
          stops.push([offset, color]);
        },
      };
    },
  };
  new ShieldImpactRenderer().draw(
    context,
    [
      {
        ...first.ramShieldImpacts[0],
        surfaceAnchor: { x: 0.6, y: 0.8 },
        ageSeconds,
        lifetimeSeconds: 1,
      },
    ],
    {
      pivot: { x: 100, y: 50 },
      sourceWidth: 200,
      sourceHeight: 100,
      shield: { centerX: 100, centerY: 50, radiusX: 100, radiusY: 50 },
    },
    { center, angle, width: 200, height: 100 }
  );
  return { transforms, gradients, clips, closed };
}
const initial = renderHit({ x: 200, y: 300 }, 0, 0.1);
const moved = renderHit({ x: 450, y: 120 }, Math.PI / 2, 0.7);
assert.deepEqual(initial.transforms.slice(0, 3), [
  ['translate', 200, 300],
  ['rotate', 0],
  ['scale', 100, 50],
]);
assert.deepEqual(moved.transforms.slice(0, 3), [
  ['translate', 450, 120],
  ['rotate', Math.PI / 2],
  ['scale', 100, 50],
]);
for (const frame of [initial, moved]) {
  assert.equal(frame.gradients[0].x, 0.6);
  assert.equal(frame.gradients[0].y, 0.8);
  assert.equal(frame.clips, 2, 'surface and irregular patch are clipped');
  assert.equal(frame.closed, 1, 'irregular patch is a closed surface');
}
assert(initial.gradients[0].stops[0][1].includes('225, 251, 255'));
assert.equal(moved.gradients[0].stops[0][1], 'rgba(225, 251, 255, 0)');
assert(moved.gradients[0].stops[1][0] > 0, 'clear center expands outward during decay');
console.log('PASS actual ship-local shield projection, irregular surface and outward fade');
