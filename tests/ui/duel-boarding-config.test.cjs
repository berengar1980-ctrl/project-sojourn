'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
class Element {
  constructor() {
    this.children = [];
    this.listeners = {};
    this.value = '';
  }
  append(...children) {
    this.children.push(...children);
  }
  get options() {
    return this.children;
  }
  addEventListener(event, listener) {
    this.listeners[event] = listener;
  }
  change(event, value) {
    this.value = value;
    this.listeners[event]();
  }
}
global.document = { createElement: () => new Element() };
global.Option = class {
  constructor(text, value) {
    this.textContent = text;
    this.value = value;
  }
};
const root = path.resolve(__dirname, '../..');
const { boardingSoldierCards } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/start/duel-boarding-config.ts'
);
const { personalRangedProfile, personalMeleeProfile } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/boarding/boarding-personal-profiles.ts'
);
const unit = (id) => ({
  id,
  name: id,
  team: 'player',
  weapon: personalRangedProfile('off_autopistol'),
  meleeWeapon: personalMeleeProfile('combat_knife'),
});
const units = [unit('a'), unit('b')];
const drafts = {};
const enemyDrafts = {};
const [first, second] = boardingSoldierCards(units, drafts, 0);
const inputs = (card) => card.children.slice(2).map((label) => label.children[0]);
const [color, ranged, melee] = inputs(first);
assert.equal(ranged.value, 'off_autopistol');
assert(!ranged.options.some((option) => option.value === 'bolt_pistol'));
assert(
  melee.options.some(
    (option) => option.value === 'power_axe' && option.textContent.includes('ohne 3D-Modell')
  )
);
color.change('input', '#123456');
ranged.change('change', 'shotgun');
melee.change('change', 'chainsword_short');
assert.deepEqual(drafts.a, {
  armorColor: '#123456',
  rangedId: 'shotgun',
  meleeId: 'chainsword_short',
});
assert.equal(inputs(second)[1].value, 'off_autopistol');
const [recreated] = boardingSoldierCards(units, drafts, 0);
assert.deepEqual(
  inputs(recreated).map((input) => input.value),
  ['#123456', 'shotgun', 'chainsword_short']
);
const [enemy] = boardingSoldierCards(units, enemyDrafts, 1);
assert.deepEqual(
  inputs(enemy).map((input) => input.value),
  ['#527b94', 'off_autopistol', 'combat_knife']
);
console.log('PASS individual soldier controls, catalog filtering and draft isolation');
