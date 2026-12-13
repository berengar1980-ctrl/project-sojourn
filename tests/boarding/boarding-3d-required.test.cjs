'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const panel = read('src/ui/boarding/boarding-tactical-panel.ts');
const css = read('src/ui/styles.css');
const pkg = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));

assert(!/cellMarkup|gridMarkup|boarding-cell|2D-Ersatzansicht/.test(panel));
assert(!/\.boarding-grid\b|\.boarding-cell\b/.test(css));
assert(panel.includes('3D-ENTERKAMPF NICHT VERFÜGBAR'));
assert(panel.includes('const unavailable = !this.scene || busy'));
assert.equal(pkg.dependencies.three, lock.packages[''].dependencies.three);
assert.equal(pkg.dependencies.three, lock.packages['node_modules/three'].version);
assert(pkg.scripts.predev.includes('ensure-boarding-dependency.cjs'));
assert(pkg.scripts.prestart.includes('ensure-boarding-dependency.cjs'));

console.log('PASS 3D boarding is required and renderer dependency is declared');
