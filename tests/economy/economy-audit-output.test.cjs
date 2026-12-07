'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const source = fs.readFileSync(path.join(__dirname, 'npc-economy-longrun.test.cjs'), 'utf8');
assert.doesNotMatch(source, /process\.exit\s*\(\s*0\s*\)\s*;/);
assert.match(source, /else \{\s*verifyPirateLootResale\(\);\s*\}/);

// Reproduce the report size that exceeded the stdout pipe capacity in the 90-day audit.
const payload = 'x'.repeat(512 * 1024);
const script = "console.log(JSON.stringify({ days: 90, detail: 'x'.repeat(512 * 1024) }));";
const run = spawnSync(process.execPath, ['-e', script], {
  encoding: 'utf8',
  maxBuffer: 8 * 1024 * 1024,
});
assert.equal(run.status, 0, run.stderr);
assert.deepEqual(JSON.parse(run.stdout), { days: 90, detail: payload });
console.log('PASS large economy JSON reports drain before process termination');
