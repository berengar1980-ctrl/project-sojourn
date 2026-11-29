'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const { evaluateTetherConstraint } = loadStandaloneTypeScriptModule(
  root,
  'src/core/tether-constraint.ts'
);

const distress = { stiffness: 3.4, damping: 1.6, maximumForce: 620, velocityPolicy: 'signed' };
const combat = {
  stiffness: 0.9,
  damping: 1.3,
  maximumForce: 130,
  velocityPolicy: 'separation-only',
};

assert.deepEqual(evaluateTetherConstraint(250, 200, 4, distress), {
  extension: 50,
  force: 50 * 3.4 - 4 * 1.6,
});
assert.deepEqual(evaluateTetherConstraint(250, 200, -4, distress), {
  extension: 50,
  force: 50 * 3.4 + 4 * 1.6,
});
assert.deepEqual(evaluateTetherConstraint(250, 200, -4, combat), {
  extension: 50,
  force: 50 * 0.9,
});
assert.deepEqual(evaluateTetherConstraint(250, 200, 4, combat), {
  extension: 50,
  force: 50 * 0.9 + 4 * 1.3,
});
assert.deepEqual(evaluateTetherConstraint(190, 200, 20, distress), { extension: 0, force: 0 });
assert.equal(evaluateTetherConstraint(1000, 200, -10, distress).force, 620);
assert.equal(evaluateTetherConstraint(1000, 200, 100, combat).force, 130);

console.log('PASS shared pull-only cable constraint with mode-specific velocity response');
