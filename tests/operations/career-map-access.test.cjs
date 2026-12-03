'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { freightOfferVisible, salvageOfferVisible } = loadStandaloneTypeScriptModule(
  root,
  'src/core/career-access.ts'
);

for (const careerLevel of [1, 2, 3]) {
  const access = { shipRole: 'freighter', careerLevel };
  assert.equal(freightOfferVisible(access, false), careerLevel >= 2);
  assert.equal(freightOfferVisible(access, true), careerLevel >= 3);
}
assert.equal(freightOfferVisible({ shipRole: 'mining', careerLevel: 7 }, false), false);

for (const careerLevel of [1, 2, 3, 4]) {
  const access = { shipRole: 'salvage', careerLevel };
  const special = { type: 'special-wreck', playerAccepted: false };
  const distress = { type: 'distress-rescue', playerAccepted: false };
  assert.equal(salvageOfferVisible(access, special), careerLevel >= 2);
  assert.equal(salvageOfferVisible(access, distress), careerLevel >= 4);
  assert.equal(salvageOfferVisible(access, { ...distress, playerAccepted: true }), true);
}
assert.equal(
  salvageOfferVisible(
    { shipRole: 'freighter', careerLevel: 7 },
    {
      type: 'special-wreck',
      playerAccepted: false,
    }
  ),
  false
);
console.log('PASS career access: locked map offers stay hidden; accepted rescue remains visible');
