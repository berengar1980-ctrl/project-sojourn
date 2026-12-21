'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const lobby = fs.readFileSync(path.join(root, 'src/ui/start/duel-lobby-shell.ts'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/ui/start/start-menu.css'), 'utf8');
assert(
  /space\.append\(mapLabel,\s*actions,\s*cards\s*\)/.test(lobby) &&
    /boardingPane\.append\([\s\S]*?boardingActions,\s*boardingCards\s*\)/.test(lobby),
  'combat controls appear before growing loadout cards'
);
assert(css.includes('height: 100vh;'), 'duel lobby has a definite scrollable height');
assert(css.includes('overflow-y: auto;'), 'equipment can be scrolled');
assert(css.includes('.harrow-duel__actions {'), 'combat controls have a dedicated layout');
assert(css.includes('position: sticky;'), 'combat start controls remain visible');
console.log('PASS accessible combat start controls with tall PvP loadouts');

// Exercise the extracted shell, including actual tab transitions and control identity.
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
class Element {
  constructor() {
    this.children = [];
    this.attributes = new Map();
    this.listeners = new Map();
  }
  append(...children) {
    this.children.push(...children);
  }
  setAttribute(name, value) {
    this.attributes.set(name, value);
  }
  addEventListener(name, listener) {
    this.listeners.set(name, listener);
  }
  click() {
    this.listeners.get('click')();
  }
}
global.document = { createElement: () => new Element() };
global.Option = class {
  constructor(text, value) {
    this.textContent = text;
    this.value = value;
  }
};
const { createDuelLobbyShell } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/start/duel-lobby-shell.ts'
);
let backCount = 0;
const config = createDuelLobbyShell(() => backCount++);
const [, back, tabs, space, boarding] = config.shell.children;
const [spaceTab, boardingTab] = tabs.children;
assert.equal(space.hidden, false);
assert.equal(boarding.hidden, true);
assert.equal(spaceTab.attributes.get('aria-current'), 'page');
assert.equal(space.children[1].children[0], config.fight);
assert.equal(space.children[2], config.cards);
assert.equal(boarding.children[3].children[0], config.boarding);
assert.equal(boarding.children[4], config.boardingCards);
assert.equal(config.mapSelect.children.length, 5);
assert.equal(config.boardingMapSelect.children.length, 14);
assert.equal(config.boardingRoleSelect.children.length, 2);
config.mapSelect.value = 'custom-space';
config.boardingMapSelect.value = 'custom-boarding';
boardingTab.click();
assert.equal(space.hidden, true);
assert.equal(boarding.hidden, false);
assert.equal(boardingTab.attributes.get('aria-current'), 'page');
spaceTab.click();
assert.equal(space.hidden, false);
assert.equal(boarding.hidden, true);
assert.equal(config.mapSelect.value, 'custom-space');
assert.equal(config.boardingMapSelect.value, 'custom-boarding');
back.click();
assert.equal(backCount, 1);
console.log('PASS isolated duel mode navigation and independent controls');
