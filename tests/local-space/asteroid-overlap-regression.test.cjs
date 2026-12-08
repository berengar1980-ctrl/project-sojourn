'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { generateMiningSpace } = load('src/systems/local-space/local-space-generator.ts');
const { rockPairBound, rockPairContact } = load('src/core/compound-contact.ts');
const { resolveAsteroidCollisionPass, resolveAsteroidCollisions } = load(
  'src/systems/local-space/local-space-collision.ts'
);
const { advanceFieldBodies } = load('src/systems/local-space/field-body-runtime.ts');

function assertClear(field) {
  const bodies = field.asteroids;
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    const radius = rockPairBound(a);
    assert(a.position.x >= radius && a.position.x <= field.width - radius);
    assert(a.position.y >= radius && a.position.y <= field.height - radius);
    for (let j = 0; j < i; j++) {
      const b = bodies[j];
      const distance = Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);
      const message = 'generated rocks overlap: ' + a.id + '/' + b.id;
      assert(distance >= radius + rockPairBound(b), message);
    }
  }
}

for (const density of ['sparse', 'standard']) {
  for (const seed of [1, 17, 42, 127, 4321, 0xffffffff]) {
    const field = generateMiningSpace('overlap', seed, undefined, density);
    assertClear(field);
    const repeated = generateMiningSpace('overlap', seed, undefined, density);
    assert.deepEqual(field.asteroids, repeated.asteroids, 'placement remains deterministic');
    const resources = field.asteroids.filter((rock) => rock.kind === 'resource');
    assert(resources.length >= (density === 'sparse' ? 15 : 64));
    assert(resources.length <= (density === 'sparse' ? 20 : 80));
  }
}
assert.equal(generateMiningSpace('overlap', 1, undefined, 'empty').asteroids.length, 0);

const sampleField = generateMiningSpace('overlap', 17);
const sample = sampleField.asteroids.find((rock) => rock.kind === 'resource');
assert(sample);
function body(id, x) {
  return {
    ...structuredClone(sample),
    id,
    position: { x, y: 500 },
    rotation: 0,
    radius: 50,
    collisionRadius: 20,
    physics: {
      ...structuredClone(sample.physics),
      velocity: { x: 0, y: 0 },
      angularVelocity: 0,
    },
  };
}

const pair = [body('first', 500), body('second', 540)];
assert(rockPairContact(...pair), 'visible envelopes contact outside the old inner bounds');
resolveAsteroidCollisions(pair);
assert((rockPairContact(...pair)?.depth ?? 0) < 0.01, 'visible overlap is separated');

function overlap(bodies) {
  let total = 0;
  for (let i = 0; i < bodies.length; i++) {
    for (let j = 0; j < i; j++) total += rockPairContact(bodies[j], bodies[i])?.depth ?? 0;
  }
  return total;
}

const chain = [body('one', 500), body('two', 530), body('three', 560)];
const onePass = structuredClone(chain);
resolveAsteroidCollisionPass(onePass);
resolveAsteroidCollisions(chain);
assert(overlap(chain) < overlap(onePass), 'repeated spatial passes reduce chain overlap');
assert(chain.every((rock) => rock.physics.velocity.x === 0 && rock.physics.velocity.y === 0));
const initial = overlap(chain);
for (let tick = 0; tick < 10; tick++) advanceFieldBodies(chain, 0.08, 4200, 2600);
assert(overlap(chain) <= initial + 0.01, 'shared field integrator resolves residual overlap');
console.log('PASS deterministic clear asteroid spawns, outer contours and iterative contacts');
