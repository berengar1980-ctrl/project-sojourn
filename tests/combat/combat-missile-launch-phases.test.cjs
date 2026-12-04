'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const { missileFlightProfile, missileThrust, missileTravel } = loadStandaloneTypeScriptModule(
  root,
  'src/core/missile-flight-profile.ts'
);
const { projectileLaunchFlight, advanceProjectileDistance } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-projectile-flight.ts'
);
const lab = loadStandaloneTypeScriptModule(root, 'src/ui/combat/combat-weapon-lab03.ts');

function flameVisible(family, age) {
  const colors = [];
  const ctx = {
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    arc() {},
    stroke() {
      colors.push(this.strokeStyle);
    },
    fill() {
      colors.push(this.fillStyle);
    },
  };
  lab.labProjectile(ctx, family, { x: 0, y: 0 }, { x: 1, y: 0 }, 5, 1, age);
  return colors.includes('#fff4d0');
}

for (const family of ['guided_missile', 'he_missile']) {
  const profile = missileFlightProfile(family);
  const launch = projectileLaunchFlight('missile', family, 360, 900);
  const shot = { kind: 'missile', family, ...launch };
  assert.equal(shot.missileAgeSeconds, 0);
  assert(shot.speed < 360);
  assert.equal(missileThrust(family, profile.ignitionSeconds), 0);
  assert(!flameVisible(family, 0.2));
  assert(flameVisible(family, profile.ignitionSeconds + 0.1));
  assert(flameVisible(family, 3));
  assert(Math.abs(advanceProjectileDistance(shot, 0.2) - profile.ejectSpeed * 0.2) < 1e-8);
  const before = shot.missileAgeSeconds;
  const distance = advanceProjectileDistance(shot, 1.8);
  const expected = missileTravel(family, 2, shot.speed) - missileTravel(family, before, shot.speed);
  assert(Math.abs(distance - expected) < 1e-8);
  assert(Math.abs(advanceProjectileDistance(shot, 0.1) - shot.speed * 0.1) < 1e-8);
  assert(missileTravel(family, launch.ttlSeconds, shot.speed) > 900);
}
const heavy = missileFlightProfile('he_missile');
const guided = missileFlightProfile('guided_missile');
assert(heavy.cruiseSpeed < guided.cruiseSpeed);
assert.equal(advanceProjectileDistance({ kind: 'missile', speed: 360 }, 0.2), 72);
assert.deepEqual(projectileLaunchFlight('plasma', 'plasma_battery', 520, 520), {
  speed: 520,
  ttlSeconds: 1.8,
});
console.log('PASS missile ejection, ignition, acceleration, legacy flight and visual sync');
