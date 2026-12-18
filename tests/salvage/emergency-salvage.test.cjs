'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { narrowsSector } = load('src/data/maps/narrows-sector.ts');
const { createSectorSalvageEventService } = load(
  'src/systems/salvage/sector-salvage-event-service.ts'
);
const { salvageOfferVisible } = load('src/core/career-access.ts');
const { emergencySalvagePlan } = load('src/systems/salvage/emergency-salvage.ts');
const { createBoardingTacticalService } = load('src/systems/boarding/boarding-tactical-service.ts');
const { boardingInExtractionZone } = load('src/systems/boarding/boarding-geometry.ts');
const service = createSectorSalvageEventService(narrowsSector, 31);
const origin = narrowsSector.locations[0].position;
service.advanceDay(1, origin, true);
service.offerCareerSignal(origin, 'emergency-salvage');
service.offerCareerSignal(origin, 'emergency-salvage');
service.offerCareerSignal(origin, 'relics');
const signals = service.playerVisible.filter((e) => e.type === 'emergency-salvage');
assert.equal(signals.length, 1);
const [signal] = signals;
assert.equal(salvageOfferVisible({ shipRole: 'salvage', careerLevel: 5 }, signal), false);
assert.equal(salvageOfferVisible({ shipRole: 'salvage', careerLevel: 6 }, signal), true);
assert.equal(service.claimForNpc(signal.id, 'outsider'), false);
assert.ok(service.acceptForPlayer(signal.id));
const restored = createSectorSalvageEventService(
  narrowsSector,
  31,
  JSON.parse(JSON.stringify(service.exportState()))
);
assert.deepEqual(
  emergencySalvagePlan(restored.event(signal.id), 150),
  emergencySalvagePlan(signal, 150)
);
const samples = Array.from({ length: 60 }, (_, fieldSeed) =>
  emergencySalvagePlan({ ...signal, fieldSeed }, 150)
);
assert.ok(samples.some((plan) => plan.enemyUnits.length === 0));
assert.ok(samples.some((plan) => plan.enemyUnits.length > 0));
assert.ok(samples.some((plan) => plan.mission.loot.some((item) => item.holderId)));
for (const plan of samples) {
  assert.ok(plan.mission.roundLimit >= 15 && plan.mission.roundLimit <= 25);
  assert.equal(plan.mission.loot.length, 5);
}
const plan = samples[0];
const playerUnits = [
  { id: 'one', name: 'One', team: 'player' },
  { id: 'two', name: 'Two', team: 'player' },
];
const base = { seed: 1, mapId: plan.mapId, playerUnits, enemyUnits: [] };
const prototype = createBoardingTacticalService({
  ...base,
  emergency: { roundLimit: 2, cargoFree: 20, loot: [] },
});
const initial = prototype.getSnapshot();
const one = initial.units.find((unit) => unit.id === 'one');
assert.ok(boardingInExtractionZone(initial.map, one));
const item = { ...plan.mission.loot[0], q: one.q, r: one.r, cargoTons: 10, holderId: undefined };
const loot = [
  { ...item, id: 'a' },
  { ...item, id: 'b' },
  { ...item, id: 'c' },
];
const encounter = createBoardingTacticalService({
  ...base,
  emergency: { roundLimit: 2, cargoFree: 20, loot },
});
assert.equal(encounter.getSnapshot().outcome, 'active');
assert.ok(encounter.recoverLoot('one', 'a'));
assert.equal(encounter.getSnapshot().units.find((unit) => unit.id === 'one').ap, one.ap - 1);
assert.equal(encounter.recoverLoot('one', 'b'), false);
assert.ok(encounter.unloadLoot('one'));
assert.ok(encounter.recoverLoot('one', 'b'));
assert.equal(
  encounter.getSnapshot().emergency.loot.find((entry) => entry.id === 'a').secured,
  true
);
encounter.endTurn();
encounter.endTurn();
assert.ok(encounter.unloadLoot('one'));
assert.equal(encounter.recoverLoot('one', 'c'), false);
encounter.retreat('one');
assert.equal(encounter.getSnapshot().outcome, 'active');
encounter.endTurn();
const final = encounter.endTurn();
assert.equal(final.outcome, 'retreat');
assert.ok(final.units.find((unit) => unit.id === 'one').withdrawn);
assert.ok(final.units.find((unit) => unit.id === 'one').hp > 0);
assert.equal(final.units.find((unit) => unit.id === 'two').hp, 0);
assert.deepEqual(final.emergency.collapseVictims, ['two']);
console.log('PASS emergency salvage, rank, determinism, tactical cargo and collapse');

const { createCrewRosterService } = load('src/systems/crew/crew-roster-service.ts');
const { getShipsByRole } = load('src/systems/ships/ship-registry.ts');
const { createCrewBoardingEncounter } = load('src/systems/boarding/crew-boarding-adapter.ts');
const roster = createCrewRosterService();
const salvageShip = getShipsByRole('salvage')[0];
const crewIds = ['tiber_krane', 'dagan_rhel', 'torven_kray', 'alrik_vane'];
for (const id of crewIds) assert.ok(roster.hire(id, salvageShip));
const boarding = createCrewBoardingEncounter({
  roster,
  seed: 1,
  mapId: plan.mapId,
  enemyUnits: [],
  selectedCrewIds: crewIds,
  emergency: { roundLimit: 1, cargoFree: 0, loot: [] },
});
const crew = boarding.tactical.getSnapshot().units;
assert.equal(crew.length, 3);
assert.equal(boarding.tactical.restoreCheckpoint(boarding.tactical.getSnapshot()), false);
boarding.tactical.endTurn();
boarding.tactical.endTurn();
boarding.settle();
for (const unit of crew) assert.equal(roster.member(unit.id).injuryState, 'dead');
const stayed = crewIds.find((id) => !crew.some((unit) => unit.id === id));
assert.equal(roster.member(stayed).injuryState, 'healthy');
