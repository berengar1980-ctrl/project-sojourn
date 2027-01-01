'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { dialogueBeats } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/map/campaign-dialogue-scene.ts'
);
const { bindBlockingCampaignDialogue } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/map/star-map-campaign-journal.ts'
);

class Element {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.listeners = new Map();
    this.scrollTop = 100;
    this.open = false;
    this.disabled = false;
    this.textContent = '';
  }
  append(...children) {
    this.children.push(...children);
  }
  replaceChildren(...children) {
    this.children = children;
  }
  setAttribute(name, value) {
    this[name] = value;
  }
  addEventListener(name, callback) {
    this.listeners.set(name, callback);
  }
  querySelectorAll(tag) {
    return this.children.flatMap((child) => [
      ...(child.tag === tag ? [child] : []),
      ...child.querySelectorAll(tag),
    ]);
  }
  querySelector(tag) {
    return this.querySelectorAll(tag)[0];
  }
  click() {
    if (!this.disabled) this.listeners.get('click')?.();
  }
  focus(options) {
    assert.equal(options.preventScroll, true);
  }
  showModal() {
    this.open = true;
    this.scrollTop = 500;
  }
  close() {
    this.open = false;
  }
}

const makeDialogue = (id) => ({
  id,
  speaker: '',
  text: '',
  blocking: true,
  lines: [
    { text: 'Die Zelle öffnet sich.' },
    { speaker: 'Voss', portraitAssetUrl: '/crew/prison_voss.webp', text: 'Du bist frei.' },
    { speaker: 'Voss', portraitAssetUrl: '/crew/prison_voss.webp', text: 'Sofort.' },
    { text: 'Krane steht auf.' },
    { speaker: 'Krane', portraitAssetUrl: '/portraits/portrait-1.webp', text: 'Verstanden.' },
    { text: 'Das Schott schließt sich.' },
  ],
  choices: [{ id: 'continue', label: 'An Bord bleiben' }],
});

const beats = dialogueBeats(makeDialogue('one'));
assert.equal(beats.length, 3);
assert.deepEqual(beats[0].narration, ['Die Zelle öffnet sich.']);
assert.deepEqual(beats[0].speech, ['Du bist frei.', 'Sofort.']);
assert.equal(beats[1].speaker, 'Krane');
assert.deepEqual(beats[2].narration, ['Das Schott schließt sich.']);
assert.deepEqual(beats[2].speech, []);
assert.deepEqual(dialogueBeats({ speaker: 'Voss', text: 'Komm.', choices: [] })[0].speech, [
  'Komm.',
]);

global.document = { createElement: (tag) => new Element(tag) };
const host = new Element('root');
const entry = {
  id: 'prison',
  status: 'active',
  title: 'Entlassung',
  chapter: 'Gefängnis',
  dialogue: makeDialogue('one'),
};
const events = [];
const refresh = bindBlockingCampaignDialogue(
  host,
  () => [entry],
  (...args) => events.push(args)
);
refresh();
const dialog = host.querySelector('dialog');
assert(dialog.open);
assert.equal(dialog.scrollTop, 0, 'reset after native autofocus');
assert.equal(dialog.querySelector('img').alt, 'Voss');
const getButton = (label) =>
  dialog.querySelectorAll('button').find((button) => button.textContent === label);
assert(getButton('Zurück').disabled);
assert(!getButton('An Bord bleiben'), 'authored choice is not available before last beat');
getButton('Weiter').click();
refresh(); // Periodic journal update must not reset the reading position.
assert.equal(dialog.querySelector('img').alt, 'Krane');
assert.equal(dialog.scrollTop, 0);
assert.deepEqual(events, []);
getButton('Zurück').click();
assert.equal(dialog.querySelector('img').alt, 'Voss');
getButton('Weiter').click();
getButton('Weiter').click();
assert(!dialog.querySelector('img'), 'narration-only scene has no stale speaker image');
getButton('An Bord bleiben').click();
getButton('An Bord bleiben').click();
assert.deepEqual(
  events,
  [['prison', 'one', 'continue']],
  'submit only the actual authored choice, once'
);
entry.dialogue = makeDialogue('two');
refresh();
assert.equal(dialog.querySelector('img').alt, 'Voss', 'new scene starts at beginning');
entry.status = 'completed';
refresh();
assert(!dialog.open);
delete global.document;
console.log('PASS dialogue presentation: ordered beats, stable progress, back, focus and choice');
