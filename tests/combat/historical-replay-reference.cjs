'use strict';

const assert = require('node:assert/strict');

// Historical exact replay is a separate comparison contract, not a physical
// validity test. Only the temporary architecture-phase CI may report changes.
function compareHistoricalReplay(label, actual, expected) {
  if (actual === expected) return;
  if (process.env.SOJOURN_REPLAY_COMPARISON === 'report') {
    console.warn('HISTORICAL REPLAY DIFF ' + label + ': ' + actual + ' != ' + expected);
    return;
  }
  assert.equal(actual, expected, label);
}

module.exports = { compareHistoricalReplay };
