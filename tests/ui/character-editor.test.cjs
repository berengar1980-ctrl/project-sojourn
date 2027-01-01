'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

const {
  createPlayerProfile,
  snapshotPlayerProfile,
  withPlayerShipName,
  playerPortraitUrl,
  PORTRAIT_IDS,
  PORTRAIT_DEFAULTS,
} = loadStandaloneTypeScriptModule(root, 'src/core/player-profile.ts');

const profile = createPlayerProfile({
  portraitId: 4,
  captainName: '  Mara Voss  ',
  shipName: '  Die Wanderin  ',
});
assert.equal(profile.portraitId, 4);
assert.equal(profile.captainName, 'Mara Voss');
assert.equal(profile.shipName, 'Die Wanderin');
assert.deepEqual(Object.keys(profile).sort(), [
  'captainName',
  'combatSkills',
  'insignia',
  'portraitId',
  'shipName',
  'stationId',
  'stationSkills',
]);
assert.equal(profile.combatSkills.ranged + profile.combatSkills.melee, 130);
assert.equal(
  Object.values(profile.stationSkills).reduce((sum, val) => sum + val, 0),
  245
);
assert(Object.isFrozen(profile), 'profile is owned by immutable controller state');
const detached = snapshotPlayerProfile(profile);
assert.notStrictEqual(detached, profile, 'snapshot must be detached');
assert.notStrictEqual(detached.combatSkills, profile.combatSkills);
assert.notStrictEqual(detached.stationSkills, profile.stationSkills);
detached.stationSkills.piloting = 11;
assert.equal(profile.stationSkills.piloting, 35);
assert.deepEqual(PORTRAIT_IDS, [1, 2, 3, 4, 5]);
assert.deepEqual(
  PORTRAIT_IDS.map((id) => PORTRAIT_DEFAULTS[id].captainName),
  ['Tiber Krane', 'Expharius', 'Mara Veyne', 'Karg Flint', 'Berengar']
);
assert.deepEqual(
  PORTRAIT_IDS.map((id) => PORTRAIT_DEFAULTS[id].shipName),
  ['Iron Oath', 'Exsequor', 'Iron Meridian', 'Orebreaker', 'Schinder']
);
assert.equal(new Set(Object.values(PORTRAIT_DEFAULTS).map((entry) => entry.shipName)).size, 5);
for (const portraitId of PORTRAIT_IDS) {
  const suggested = createPlayerProfile({ portraitId, ...PORTRAIT_DEFAULTS[portraitId] });
  assert.equal(suggested.captainName, PORTRAIT_DEFAULTS[portraitId].captainName);
  assert.equal(
    createPlayerProfile({ ...suggested, captainName: 'Custom', shipName: 'Custom ship' }).shipName,
    'Custom ship'
  );
}
for (const id of PORTRAIT_IDS) {
  const url = '/portraits/portrait-' + id + '.webp';
  assert.equal(playerPortraitUrl(id), url);
  const image = fs.readFileSync(path.join(root, 'public', url.slice(1)));
  assert.equal(image.toString('ascii', 0, 4), 'RIFF');
  assert.equal(image.toString('ascii', 8, 12), 'WEBP');
  assert.equal(image.readUInt32LE(4) + 8, image.length);
}
for (const invalid of [
  { ...profile, captainName: ' ' },
  { ...profile, shipName: '\n' },
  { ...profile, shipName: 'x'.repeat(33) },
  { ...profile, portraitId: 9 },
  { ...profile, combatSkills: { ranged: 100, melee: 100 } },
  { ...profile, combatSkills: { ranged: 25, melee: 105 } },
  { ...profile, stationSkills: { ...profile.stationSkills, piloting: 76 } },
  { ...profile, stationSkills: { ...profile.stationSkills, sensors: 34 } },
  { ...profile, stationId: '../not-a-station' },
]) {
  assert.throws(() => createPlayerProfile(invalid));
}
const ship = { id: 'salvage-v1', name: 'Default Ship', role: 'salvage' };
const renamed = withPlayerShipName(ship, profile);
assert.equal(renamed.name, 'Die Wanderin');
assert.equal(ship.name, 'Default Ship', 'original definition is never mutated');
const unchanged = withPlayerShipName(ship, profile, 'other-ship');
assert.equal(unchanged.name, ship.name, 'other hulls retain their name');
assert.deepEqual(unchanged.insignia, profile.insignia, 'player banner follows every hull');

const bootstrap = read('src/app/bootstrap.ts');
const controller = read('src/app/game-controller.ts');
const editor = read('src/ui/start/character-editor.ts');
const portraitSource = read('src/ui/start/character-editor-portraits.ts');
assert(
  portraitSource.includes('image.addEventListener(') &&
    portraitSource.includes("'error'") &&
    portraitSource.includes('image.replaceWith(placeholder)'),
  'unavailable portrait assets must render placeholders instead of broken images'
);
const { createPortraitPicker } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/start/character-editor-portraits.ts'
);
function mockElement() {
  return {
    children: [],
    callbacks: {},
    classList: { toggle() {} },
    setAttribute() {},
    addEventListener(name, callback) {
      this.callbacks[name] = callback;
    },
    append(node) {
      this.children.push(node);
    },
    replaceChildren(node) {
      this.children = [node];
    },
  };
}
global.document = { createElement: mockElement };
const gallery = mockElement();
const preview = mockElement();
const choices = [];
const picker = createPortraitPicker(gallery, preview, (id) => choices.push(id));
assert.equal(picker.selectedPortrait(), 1);
assert.equal(gallery.children.length, 5);
assert(
  gallery.children.every((button) => button.children.length === 1),
  'no caption beneath portraits'
);
gallery.children[2].callbacks.click();
assert.equal(picker.selectedPortrait(), 3);
gallery.children[2].callbacks.click();
assert.deepEqual(choices, [3], 'click on selected portrait does not reset manually edited names');
delete global.document;
const editorStyles = read('src/ui/start/character-editor.css');
const allocator = read('src/ui/start/character-editor-skills.ts');
const bar = read('src/ui/settings/settings-menu.ts');
assert(bootstrap.includes('createCharacterEditor('), 'campaign enters character editor');
assert(
  bootstrap.includes('launchCampaign(root, profile, selection, music, undefined, scenario)'),
  'campaign launch'
);
assert(bootstrap.includes('withPlayerShipName(ship, profile)'), 'starter gets chosen name');
assert(controller.includes('snapshotPlayerProfile(state.playerProfile)'), 'profile snapshot');
const renameOnSwitch = 'withPlayerShipName(nextShip, state.playerProfile, state.starterShipId)';
assert(controller.includes(renameOnSwitch), 'starting hull keeps its selected name');
assert(editor.includes('form.reportValidity()'), 'editor prevents incomplete submission');
assert(
  /\.character-editor__shade\s*\{[^}]*position:\s*fixed\s*;/s.test(editorStyles),
  'dark overlay must remain viewport-fixed while the character form scrolls'
);
assert(
  /\.character-editor\s*\{[^}]*height:\s*100dvh\s*;[^}]*overflow-y:\s*auto\s*;/s.test(editorStyles),
  'the character creator retains its own scrollable full-screen viewport'
);
assert(editor.includes('onBack'), 'editor supports cancel / back');
assert(editor.includes('allocator.valid()'), 'skill allocations must be valid');
assert(allocator.includes('station.id'), 'station selection uses canonical station IDs');
assert(bar.includes('settings-menu__identity'), 'captain and ship identity is displayed in play');
console.log('PASS character creation profile, ship naming and campaign entry');
