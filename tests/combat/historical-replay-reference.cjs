'use strict';

const assert = require('node:assert/strict');

// Exact replay comparisons remain mandatory in every execution environment.
function compareHistoricalReplay(label, actual, expected) {
  assert.equal(actual, expected, label);
}

module.exports = { compareHistoricalReplay };
