'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

class Element {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.listeners = new Map();
    this.textContent = '';
    this.className = '';
    this.checked = false;
    this.disabled = false;
    this.dataset = {};
    this.attributes = new Map();
  }
  setAttribute(name, value) {
    this.attributes.set(name, value);
  }
  append(...elements) {
    for (const element of elements) {
      element.parent = this;
      this.children.push(element);
    }
  }
  replaceChildren(...elements) {
    this.children = [];
    this.append(...elements);
  }
  addEventListener(name, callback) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), callback]);
  }
  dispatch(name) {
    for (const callback of this.listeners.get(name) ?? []) callback();
  }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((item) => item !== this);
  }
}
function descendants(node, tag) {
  return [
    ...(node.tagName === tag ? [node] : []),
    ...node.children.flatMap((entry) => descendants(entry, tag)),
  ];
}
const previous = global.document;
global.document = { createElement: (tag) => new Element(tag) };
try {
  const root = path.resolve(__dirname, '../..');
  const load = (p) => loadStandaloneTypeScriptModule(root, p);
  const { createCampaignSelection } = load('src/systems/campaigns/campaign-selection.ts');
  const { createCampaignSelectionMenu } = load('src/ui/start/campaign-selection-menu.ts');
  const { createStartMenu } = load('src/ui/start/start-menu.ts');
  const { campaignMenuPackages, TUTORIAL_SELECTION_ID } = load('src/data/campaigns/manifest.ts');
  const actualSelection = createCampaignSelection(campaignMenuPackages);
  const selections = createCampaignSelection([
    {
      id: 'story_a',
      title: 'Entwicklung A',
      version: 1,
      category: 'development',
      defaultEnabled: false,
    },
    {
      id: 'story_b',
      title: 'Frachtauftrag',
      version: 3,
      category: 'optional',
      description: 'Muster',
    },
    { id: 'core_a', title: 'Core', version: 1, category: 'core' },
  ]);
  const host = new Element('root');
  const actions = [];
  const menu = createStartMenu(host, (action) => actions.push(action));
  const buttons = descendants(host, 'button');
  const byLabel = (label) => buttons.find((button) => button.textContent === label);
  assert.equal(byLabel('Kampagnen').disabled, false, 'campaign manager must be enabled');
  byLabel('Kampagnen').dispatch('click');
  byLabel('Tutorial-Kampagne').dispatch('click');
  assert.deepEqual(actions, ['campaigns', 'tutorial']);
  assert.equal(
    byLabel('Karriere fortsetzen').disabled,
    true,
    'without a valid Career save resume is disabled'
  );
  assert.equal(byLabel('Tutorial fortsetzen').disabled, true, 'tutorial needs its own save');
  menu.destroy();

  const resumed = createStartMenu(host, (action) => actions.push(action), true, false);
  const resumeButton = descendants(host, 'button').find(
    (button) => button.textContent === 'Karriere fortsetzen'
  );
  assert.equal(resumeButton.disabled, false, 'saved Career can be continued');
  assert.equal(
    descendants(host, 'button').find((button) => button.textContent === 'Tutorial fortsetzen')
      .disabled,
    true
  );
  resumeButton.dispatch('click');
  resumed.destroy();

  const tutorialResumed = createStartMenu(host, (action) => actions.push(action), false, true);
  const tutorialButtons = descendants(host, 'button');
  assert.equal(
    tutorialButtons.find((button) => button.textContent === 'Karriere fortsetzen').disabled,
    true
  );
  const tutorialResumeButton = tutorialButtons.find(
    (button) => button.textContent === 'Tutorial fortsetzen'
  );
  assert.equal(
    tutorialResumeButton.disabled,
    false,
    'saved tutorial can be continued independently'
  );
  tutorialResumeButton.dispatch('click');
  assert.deepEqual(actions, ['campaigns', 'tutorial', 'continue', 'tutorial-load']);
  tutorialResumed.destroy();

  let backs = 0;
  let launches = 0;
  const select = createCampaignSelectionMenu(
    host,
    selections,
    () => backs++,
    () => launches++
  );
  const switches = descendants(host, 'input');
  assert.equal(switches.length, 3, 'render all packages from registry');
  assert.equal(switches[0].checked, false);
  assert.equal(switches[1].checked, true);
  assert.equal(switches[2].disabled, true, 'mandatory package cannot be unchecked');
  switches[0].checked = true;
  switches[0].dispatch('change');
  switches[1].checked = false;
  switches[1].dispatch('change');
  assert.deepEqual(selections.snapshot(), { story_a: true, story_b: false, core_a: true });
  const footer = descendants(host, 'button');
  footer[1].dispatch('click');
  footer[0].dispatch('click');
  assert.equal(backs, 1);
  assert.equal(launches, 1);
  select.destroy();
  const reopened = createCampaignSelectionMenu(
    host,
    selections,
    () => {},
    () => {}
  );
  const restored = descendants(host, 'input');
  assert.equal(restored[0].checked, true, 'menu reopening keeps the pending selection');
  assert.equal(restored[1].checked, false);
  reopened.destroy();

  const starts = [];
  const actualMenu = createCampaignSelectionMenu(
    host,
    actualSelection,
    () => {},
    () => starts.push(actualSelection.snapshot())
  );
  const tutorialCheckbox = descendants(host, 'input').find(
    (input) => input.attributes.get('aria-label') === 'Tutorial-Kampagne aktivieren'
  );
  assert(tutorialCheckbox && !tutorialCheckbox.disabled);
  const launch = descendants(host, 'button')[1];
  tutorialCheckbox.checked = true;
  tutorialCheckbox.dispatch('change');
  launch.dispatch('click');
  tutorialCheckbox.checked = false;
  tutorialCheckbox.dispatch('change');
  launch.dispatch('click');
  assert.equal(starts[0][TUTORIAL_SELECTION_ID], true);
  assert.equal(starts[1][TUTORIAL_SELECTION_ID], false);
  actualMenu.destroy();
  console.log('PASS campaign menu: all packages, toggles, core lock and return navigation');
} finally {
  global.document = previous;
}
