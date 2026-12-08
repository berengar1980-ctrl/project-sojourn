'use strict';

const assert = require('node:assert/strict');

// Exact replay comparisons remain mandatory in every execution environment.
function compareHistoricalReplay(label, actual, expected) {
  assert.equal(actual, expected, label);
}

// Presentation-only metadata is not part of the historical physics contract.
// All existing gameplay fields and the original impact stream remain hashed.
function historicalCombatSnapshotReplacer(key, value) {
  if (
    key === 'targetLocal' ||
    key === 'hullScars' ||
    key === 'recentWeaponLaunches' ||
    key === 'recentMineImpacts'
  ) {
    return undefined;
  }
  if (key === 'shieldImpacts') return value.filter((impact) => impact.source !== 'ship');
  return value;
}

module.exports = { compareHistoricalReplay, historicalCombatSnapshotReplacer };
