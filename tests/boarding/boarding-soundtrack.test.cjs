'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const elements = [];
const listeners = new Map();
global.Audio = class {
  constructor() {
    this.paused = true;
    elements.push(this);
  }
  pause() {
    this.paused = true;
  }
  removeAttribute(name) {
    delete this[name];
  }
};
global.window = {
  addEventListener(name, callback) {
    listeners.set(name, callback);
  },
  removeEventListener(name, callback) {
    assert.equal(listeners.get(name), callback);
    listeners.delete(name);
  },
};
global.fetch = () => Promise.resolve({ ok: false });

const root = path.resolve(__dirname, '../..');
const { createMenuMusic } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/audio/game-audio-service.ts'
);

const menu = createMenuMusic();
menu.setActive(true);
const boarding = createMenuMusic();
menu.setActive(false);
boarding.setActive(true);
assert.equal(elements.length, 1, 'menu and boarding reuse a single audio element');
assert.equal(elements[0].loop, true);
assert.equal(listeners.size, 2);
boarding.destroy();
boarding.destroy();
assert.equal(listeners.size, 2, 'menu lease retains the shared player');
menu.setActive(true);
menu.destroy();
assert.equal(listeners.size, 0, 'last owner releases all audio listeners');
assert.equal(elements[0].paused, true);

const next = createMenuMusic();
assert.equal(elements.length, 2, 'a later independent scene can recreate the player');
next.destroy();
console.log('PASS menu and boarding share one soundtrack and release scene leases');
