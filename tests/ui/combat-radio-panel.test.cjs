'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule: load } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { createCombatRadioPanel } = load(root, 'src/ui/combat/combat-radio-panel.ts');

function element() {
  const elements = new Map();
  return {
    children: [],
    attributes: new Map(),
    events: new Map(),
    dataset: {},
    style: { setProperty() {} },
    hidden: false,
    append(...nodes) {
      this.children.push(...nodes);
    },
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, element());
      return elements.get(selector);
    },
    setAttribute(key, value) {
      this.attributes.set(key, value);
    },
    removeAttribute(key) {
      this.attributes.delete(key);
      delete this[key];
    },
    addEventListener(key, callback) {
      this.events.set(key, callback);
    },
    fire(key) {
      this.events.get(key)?.();
    },
    remove() {
      this.removed = true;
    },
  };
}

const parent = element();
const doc = { createElement: element, head: element() };
const canvas = { parentElement: parent, ownerDocument: doc, isConnected: true };
const controller = createCombatRadioPanel(canvas);
const panel = parent.children[0];
assert.equal(panel.hidden, true);
assert.equal(panel.querySelector('.sojourn-radio-wave').children.length, 38);
const message = {
  channel: 'BORD',
  side: 'player',
  ship: 'Testschiff',
  speaker: 'Maevis Holt',
  position: 'Maschinenraum',
  portrait: '/crew/maevis_holt.webp',
  line: 'Schilde ausgefallen!',
  priority: 8,
  at: 1,
};
controller.update(message, true);
assert.equal(panel.hidden, false);
assert.equal(panel.dataset.urgent, 'true');
assert.equal(panel.dataset.side, 'player');
assert.equal(panel.querySelector('.sojourn-radio-name').textContent, 'Maevis Holt');
assert.equal(panel.querySelector('.sojourn-radio-line').textContent, message.line);
const image = panel.querySelector('img');
assert.equal(image.src, message.portrait);
image.fire('load');
assert.equal(image.hidden, false);
image.fire('error');
assert.equal(image.hidden, true);
assert.equal(panel.querySelector('.sojourn-radio-portrait span').textContent, 'MH');
const button = panel.querySelector('button');
button.fire('click');
assert.equal(panel.querySelector('.sojourn-radio-body').hidden, true);
assert.equal(button.attributes.get('aria-expanded'), 'false');
controller.update({ ...message, side: 'opponent', speaker: 'Harlan Voss', portrait: null }, true);
assert.equal(panel.dataset.side, 'opponent');
assert.equal(panel.querySelector('.sojourn-radio-body').hidden, true);
assert.equal(image.src, undefined);
assert.equal(panel.querySelector('.sojourn-radio-portrait span').textContent, 'HV');
button.fire('click');
assert.equal(panel.querySelector('.sojourn-radio-body').hidden, false);
controller.update(message, false);
assert.equal(panel.hidden, true);
controller.update(message, true);
assert.equal(panel.hidden, false);
controller.update(null, true);
assert.equal(panel.hidden, true);
controller.dispose();
assert.equal(panel.removed, true);
console.log(
  'PASS radio panel portrait loading/fallback, channel, waveform, minimize, hide and cleanup'
);
