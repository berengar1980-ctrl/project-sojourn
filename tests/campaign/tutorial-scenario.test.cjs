'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { mainScenario, tutorialScenario, scenarioForWorld } = load(
  'src/data/campaigns/campaign-scenarios.ts'
);
const { createControllerEconomy } = load('src/app/game-controller-economy.ts');
const { createNavigationService } = load('src/systems/navigation/navigation-service.ts');
const { isSecurityDrone } = load('src/core/security-drone.ts');
const { fieldOffers } = load('src/systems/operations/field-assignments.ts');
const { expeditionOffer } = load('src/systems/operations/expedition-orders.ts');
const { createCareerSaveStore, CAREER_SAVE_STORAGE_KEY } = load(
  'src/systems/persistence/career-save-store.ts'
);
const { CAREER_SAVE_SECTIONS } = load('src/systems/persistence/career-save-contract.ts');
const { prisonReleaseCampaign } = load('src/data/campaigns/prison-release.ts');
for (const portraitId of [1, 2, 3, 4, 5]) {
  const { dialogue } = prisonReleaseCampaign.present(
    {
      version: 1,
      status: 'active',
      data: { captainName: 'Testkapitän', portraitId, page: 2 },
    },
    'tutorial-prison'
  );
  const playerLines = dialogue.lines.filter((line) => line.speaker === 'Testkapitän');
  assert.equal(
    playerLines.some((line) => line.text === 'Nicht mein einziges Laster.'),
    portraitId === 4
  );
  assert.equal(
    playerLines.some((line) => line.text === 'Ich habe andere Laster.'),
    portraitId !== 4
  );
  assert.equal(
    dialogue.lines.some((line) => line.text.includes('greift zu')),
    portraitId === 4
  );
  assert.equal(
    dialogue.lines.some((line) => line.text.includes('Kopfschütteln abgelehnt')),
    portraitId !== 4
  );
}
const { world, ports } = tutorialScenario;
const locations = new Set(world.locations.map((location) => location.id));
assert.equal(locations.size, 14);
assert.equal(world.locations.filter((location) => location.kind === 'planet').length, 4);
assert.equal(world.locations.filter((location) => location.kind === 'moon').length, 2);
assert.equal(world.locations.filter((location) => location.activities.mine).length, 2);
assert.equal(world.locations.filter((location) => location.activities.salvage).length, 2);
assert(
  world.locations.some((location) => location.stationType === 'prison' && location.activities.dock)
);
assert(world.locations.some((location) => location.stationType === 'wormhole-generator'));
assert.equal(tutorialScenario.packages.length, 1);
assert.equal(mainScenario.startWithCompanion, true);
assert.equal(tutorialScenario.startWithCompanion, undefined);
assert.equal(world.startLocationId, 'tutorial-prison');
assert(mainScenario.packages.length > 0);
assert.equal(scenarioForWorld(world.id), tutorialScenario);
assert.throws(() => scenarioForWorld('nonexistent'));
assert(ports.every((port) => locations.has(port.locationId)));
assert(mainScenario.world.locations.every((location) => !location.id.startsWith('tutorial-')));

function verifyRoster(npcs) {
  const ordinary = npcs.filter((npc) => !isSecurityDrone(npc.id));
  for (const role of ['freighter', 'miner', 'salvager', 'patrol']) {
    assert.equal(ordinary.filter((npc) => npc.job === role).length, 2);
  }
  assert(ordinary.every((npc) => !npc.pirate && !npc.smuggler));
  for (const npc of npcs) {
    assert(locations.has(npc.locationId), npc.locationId);
    if (npc.homePortId) assert(locations.has(npc.homePortId), npc.homePortId);
    if (npc.workLocationId) assert(locations.has(npc.workLocationId), npc.workLocationId);
    if (npc.travel) assert(locations.has(npc.travel.finalTargetId), npc.travel.finalTargetId);
  }
}
verifyRoster(tutorialScenario.createPopulation());
const nav = createNavigationService(world, world.startLocationId, 100);
const economy = createControllerEconomy(
  nav,
  undefined,
  undefined,
  undefined,
  undefined,
  tutorialScenario
);
verifyRoster(economy.sectorNpcs.npcs);
assert.equal(economy.markets.snapshot().length, ports.length);
assert.equal(economy.markets.getMarket('haven'), null);
const depot = economy.npcs.depotLogistics;
assert(depot, 'single depot must be operational');
assert.equal(depot.player.request('logistics-depot-beta', 0), false);
assert.equal(depot.player.request('logistics-depot-alpha', 0), true);
assert(depot.exportState().leases.every((lease) => lease.depotId === 'logistics-depot-alpha'));
const fields = fieldOffers(0, world.startLocationId, world);
assert(fields.length > 0);
assert(fields.every((offer) => locations.has(offer.work.fieldId)));
const expedition = expeditionOffer('salvage', 7, 0, world.startLocationId, [], world);
assert(
  expedition && locations.has(expedition.trail.first) && locations.has(expedition.trail.second)
);
const initial = economy.trade.player.credits;
const purchase = economy.trade.buy('tutorial-colony', 'grain', 1, 100);
assert(purchase && economy.trade.player.credits < initial);
const second = createControllerEconomy(
  createNavigationService(world, world.startLocationId, 100),
  undefined,
  undefined,
  undefined,
  undefined,
  tutorialScenario
);
assert.equal(
  second.trade.player.credits,
  initial,
  'a new campaign never inherits the prior wallet'
);
assert(!second.trade.player.cargo.grain);
assert.equal(second.npcs.depotLogistics.exportState().playerRequest, undefined);

const data = new Map();
const storage = {
  getItem: (key) => data.get(key) ?? null,
  setItem: (key, value) => data.set(key, value),
};
const mainStore = createCareerSaveStore(storage);
const tutorialStore = createCareerSaveStore(storage, world.id);
function saveFixture(id) {
  return {
    version: 1,
    sections: {
      ...Object.fromEntries(CAREER_SAVE_SECTIONS.map((section) => [section, null])),
      npcs: { worldId: id },
    },
  };
}
mainStore.save(saveFixture(mainScenario.world.id));
const mainBefore = data.get(CAREER_SAVE_STORAGE_KEY);
tutorialStore.save(saveFixture(world.id));
assert.equal(data.get(CAREER_SAVE_STORAGE_KEY), mainBefore);
assert.equal(mainStore.read().snapshot.sections.npcs.worldId, mainScenario.world.id);
assert.equal(tutorialStore.read().snapshot.sections.npcs.worldId, world.id);
assert.throws(() => mainStore.save(saveFixture(world.id)));
console.log(
  'PASS distinct tutorial world, reusable NPC and port systems, single-depot logistics, isolated career slots'
);

// Capture the actual shared controller services and use the normal detached
// stage/restore pipeline, including generated mining and salvage stock.
const { createPlayerProfile } = load('src/core/player-profile.ts');
const { getShipDefinition, DEFAULT_PLAYER_SHIP_ID } = load('src/systems/ships/ship-registry.ts');
const { createInitialControllerState } = load('src/app/game-controller-initial-state.ts');
const { createCrewRosterService } = load('src/systems/crew/crew-roster-service.ts');
const { createShipLoadoutService } = load('src/systems/ships/ship-loadout-service.ts');
const { createShipOperatingService } = load('src/systems/ships/ship-operating-costs.ts');
const { createControllerCampaignServicesWithActions } = load(
  'src/app/game-controller-campaign-setup.ts'
);
const { captureControllerCareer } = load('src/app/game-controller-career-capture.ts');
const { prepareControllerCareer } = load('src/app/game-controller-career-resume.ts');
const { registerSectorShips } = load('src/app/game-controller-law-enforcement.ts');

const ship = getShipDefinition(DEFAULT_PLAYER_SHIP_ID);
const profile = createPlayerProfile({
  portraitId: 3,
  captainName: 'Testpilot',
  shipName: 'Tutorialtest',
  stationSkills: {
    piloting: 30,
    sensors: 30,
    weapons: 65,
    engineering: 30,
    salvage: 30,
    mining: 30,
    logistics: 30,
  },
});
const state = createInitialControllerState(
  { ship, playerProfile: profile, navigation: nav },
  economy
);
const crew = createCrewRosterService(profile);
const loadouts = createShipLoadoutService();
const engagements = { activePlayerCombat: () => null };
const campaignServices = createControllerCampaignServicesWithActions(
  state,
  economy,
  crew,
  loadouts,
  engagements,
  { navigation: nav }
);
const context = {
  state,
  crew,
  loadouts,
  economy,
  engagements,
  navigation: nav,
  ...campaignServices,
  shipOperations: createShipOperatingService(economy.trade),
};
registerSectorShips(context);
// The first snapshot normally follows field construction at controller launch.
captureControllerCareer(context);
const realSnapshot = captureControllerCareer(context);
assert.deepEqual(Object.keys(realSnapshot.sections.fields.fields).sort(), [
  'tutorial-belt-1',
  'tutorial-belt-2',
]);
assert.equal(realSnapshot.sections.npcs.worldId, world.id);
tutorialStore.save(realSnapshot);
const resumed = prepareControllerCareer(tutorialStore.read().snapshot);
assert.equal(resumed.scenario.world.id, world.id);
verifyRoster(resumed.session.operations.sector.npcs);
assert.equal(resumed.session.commerce.commerce.trade.player.credits, economy.trade.player.credits);
assert.deepEqual(resumed.session.commerce.commerce.trade.player.cargo, economy.trade.player.cargo);
assert.equal(resumed.session.navigationWorld.world.world().id, world.id);
assert.equal(data.get(CAREER_SAVE_STORAGE_KEY), mainBefore);
const { controllerEconomyFromCareer } = load('src/app/game-controller-career-economy.ts');
const restoredEconomy = controllerEconomyFromCareer(resumed.session, () => {});
assert.equal(restoredEconomy.scenario.world.id, world.id);
verifyRoster(restoredEconomy.sectorNpcs.npcs);
const intro = campaignServices.campaigns;
const prison = world.startLocationId;
assert.equal(prison, 'tutorial-prison');
assert.equal(crew.member('kessler'), null);
for (let index = 0; index < 7; index++) {
  const view = intro.journal(prison)[0].dialogue;
  assert.equal(view.id, 'release-' + index);
  assert(view.blocking);
  assert(view.lines.length > 0);
  assert(
    view.lines.some(
      (line) =>
        line.speaker === profile.captainName &&
        line.portraitAssetUrl === '/portraits/portrait-3.webp'
    )
  );
  if (index === 2) assert(view.lines.some((line) => line.text === 'Flotte. Waffensysteme.'));
  if (index === 6) {
    assert(view.lines.some((line) => line.speaker === 'Kessler' && line.text.includes('MULE-30')));
    assert(
      view.lines.some(
        (line) =>
          line.speaker === profile.captainName &&
          line.text.includes('Abbaulaser') &&
          line.text.includes('Bergungsgerät')
      )
    );
  }
  campaignServices.campaignEvents.emit({
    type: 'dialogue.choice',
    campaignId: 'prison-release',
    dialogueId: view.id,
    choiceId: 'continue',
    locationId: prison,
  });
}
assert.equal(intro.snapshot().campaigns['prison-release'].outcome, 'aboard-message-pending');
assert.equal(crew.member('kessler').share, 0);
assert.equal(crew.member('kessler').portraitAssetUrl, '/crew/kessler.webp');
assert.equal(crew.dismiss('kessler'), null);
assert.equal(crew.shareRate(), 0);
assert(!crew.availableDefinitions().some((definition) => definition.id === 'kessler'));
assert.equal(crew.hire('kessler', ship), null);
const initialRoster = createCrewRosterService(profile);
assert(initialRoster.hire('kessler', ship));
assert.equal(initialRoster.list()[1].id, 'kessler');
assert.equal(initialRoster.shareRate(), 0);
const restoredCrew = createCrewRosterService(profile, crew.exportState());
assert.deepEqual(restoredCrew.member('kessler'), crew.member('kessler'));
assert.equal(restoredCrew.list()[1].id, 'kessler');
assert.equal(restoredCrew.dismiss('kessler'), null);
assert.equal(resumed.session.campaigns.campaigns.journal(prison)[0].dialogue.id, 'release-0');
resumed.session.campaigns.campaigns.destroy();
campaignServices.campaigns.destroy();
console.log(
  'PASS production tutorial controller state captured and restored through the existing career contract'
);
