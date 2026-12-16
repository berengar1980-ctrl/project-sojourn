'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

// Exercise real navigation with lightweight DOM nodes and observable lobby instances.
class Element {
  constructor() {
    this.children = [];
    this.attributes = new Map();
    this.listeners = new Map();
    this.classList = { toggle() {} };
  }
  append(...children) {
    this.children.push(...children);
  }
  replaceChildren(...children) {
    this.children = children;
  }
  setAttribute(name, value) {
    this.attributes.set(name, value);
  }
  addEventListener(name, callback) {
    this.listeners.set(name, callback);
  }
  click() {
    assert(!this.hidden);
    this.listeners.get('click')();
  }
  remove() {
    this.removed = true;
  }
}

global.document = { createElement: () => new Element() };
const root = new Element();
const onBack = () => {};
const launch = () => {};
const history = [];
const instances = [];
const activeChanges = [];
function lobby(name) {
  return (...args) => {
    const instance = {
      name,
      args,
      destroy() {
        assert(!this.destroyed);
        this.destroyed = true;
        history.push('destroy:' + name);
      },
    };
    history.push('open:' + name);
    instances.push(instance);
    return instance;
  };
}

const repo = path.resolve(__dirname, '../..');
const { createCombatTestTabs } = loadStandaloneTypeScriptModule(
  repo,
  'src/ui/start/combat-test-tabs.ts',
  {
    'src/ui/start/duel-lobby.ts': { createDuelLobby: lobby('duel') },
    'src/ui/start/fleet-test-lobby.ts': { createFleetTestLobby: lobby('original-fleet') },
    'src/ui/start/fleet-budget-lobby.ts': { createBudgetFleetLobby: lobby('ai') },
  }
);
const navigation = createCombatTestTabs(root, onBack, launch, (active) =>
  activeChanges.push(active)
);
const [shell] = root.children;
const [nav, content] = shell.children;
const [duel, fleet, ai] = nav.children;
assert.deepEqual(
  nav.children.map((tab) => tab.textContent),
  ['1vs1 · PvP', 'FleetCombat · Test', 'Fleet PvP · AI Bridge']
);
const selected = () => nav.children.filter((tab) => tab.attributes.get('aria-current') === 'page');
assert.deepEqual(selected(), [duel]);
assert.deepEqual(history, ['open:duel']);
fleet.click();
assert.deepEqual(selected(), [fleet]);
assert.equal(instances.at(-1).name, 'original-fleet');
assert.equal(instances.at(-1).args[0], content);
assert.equal(instances.at(-1).args[1], onBack);
assert.equal(instances.at(-1).args[3], launch, 'campaign fleet keeps its original launcher');
instances.at(-1).args[2](true);
assert.equal(nav.hidden, true);
instances.at(-1).args[2](false);
assert.equal(nav.hidden, false);
ai.click();
assert.deepEqual(selected(), [ai]);
assert.equal(instances.at(-1).name, 'ai');
assert.equal(instances.at(-1).args.length, 3, 'no nested campaign laboratory');
fleet.click();
assert.deepEqual(selected(), [fleet]);
assert.equal(instances.at(-1).name, 'original-fleet');
duel.click();
assert.deepEqual(selected(), [duel]);
navigation.destroy();
assert.equal(shell.removed, true);
assert(instances.every((instance) => instance.destroyed));
assert.deepEqual(history, [
  'open:duel',
  'destroy:duel',
  'open:original-fleet',
  'destroy:original-fleet',
  'open:ai',
  'destroy:ai',
  'open:original-fleet',
  'destroy:original-fleet',
  'open:duel',
  'destroy:duel',
]);
assert(activeChanges.includes(true) && activeChanges.at(-1) === false);
console.log('PASS original duel and fleet navigation restored; AI mode uses its own third tab');
