'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { narrowsSector } = load('src/data/maps/narrows-sector.ts');
const { createSectorNpcEconomyStates } = load('src/data/economy/sector-npc-economy.ts');
const { createSectorSalvageEventService } = load(
  'src/systems/salvage/sector-salvage-event-service.ts'
);
const { createNpcSalvageEventService } = load('src/systems/npcs/npc-salvage-event-service.ts');
const { resolveNpcPodRecovery } = load('src/app/pod-recovery-lod.ts');
const { npcWorkTractor } = load('src/systems/npcs/npc-local-physical-pose.ts');
const { captureCareerNpcs, stageCareerNpcs } = load(
  'src/systems/persistence/career-npc-checkpoint.ts'
);
const salvager = createSectorNpcEconomyStates().find(
  (npc) => npc.job === 'salvager' && (npcWorkTractor(npc)?.range ?? 0) > 0
);
assert(salvager);
const yard = narrowsSector.locations.find((l) => l.activities.shipyard);
const events = createSectorSalvageEventService(narrowsSector, 591);
events.advanceDay(8, yard.position, false);
events.offerNpcPodSignal(yard.position);
const pod = events.active.find((e) => e.type === 'pod-recovery');
assert(pod);
events.offerNpcPodSignal(yard.position);
assert.equal(events.active.filter((e) => e.type === 'pod-recovery').length, 1);
assert(events.claimForNpc(pod.id, salvager.id));
assert(!events.claimForNpc(pod.id, 'other'));
assert(!events.extractPod(pod.id));
assert(!events.extractPodForNpc(pod.id, 'other'));

let winningSeed;
let failed = false;
for (let seed = 0; seed < 80; seed++) {
  const event = { ...pod, fieldSeed: seed };
  const first = structuredClone(salvager);
  const second = structuredClone(salvager);
  const result = resolveNpcPodRecovery(first, event);
  assert.equal(resolveNpcPodRecovery(second, event), result);
  assert.equal(first.hullHp, second.hullHp);
  assert(first.hullHp >= 0 && first.hullHp <= salvager.hullHp);
  if (result) winningSeed ??= seed;
  else failed = true;
  if (failed && winningSeed !== undefined) break;
}
assert.notEqual(winningSeed, undefined, 'At least some salvage attempts should survive');
const claimed = events.event(pod.id);
claimed.fieldSeed = winningSeed;
salvager.locationId = salvager.salvageEventId = pod.id;
salvager.orbit = { locationId: pod.id, center: pod.position, radius: 0, angleRadians: 0 };
salvager.fuel = salvager.fuelCapacity;
const credits = salvager.credits;
const runs = salvager.successfulRuns;
const runtime = createNpcSalvageEventService({
  world: narrowsSector,
  sector: { npcs: [salvager], livePosition: () => pod.position },
  events,
  research: { variants: () => [], registerComponent: () => true },
  resolvePodRecovery: resolveNpcPodRecovery,
});
runtime.tick();
assert.equal(events.event(pod.id).distressStage, 'towing');
assert(salvager.travel);
const destination = salvager.travel.targetLocationId;
assert.equal(events.finishTowAtLocation(destination), null);
assert.equal(events.finishTowAtLocation(destination, pod.id, 'other'), null);
const restored = stageCareerNpcs(narrowsSector, captureCareerNpcs(narrowsSector, [salvager]));
assert.equal(restored[0].salvageEventId, pod.id);
salvager.locationId = destination;
delete salvager.travel;
delete salvager.orbit;
runtime.tick();
assert.equal(salvager.credits, credits + 4500);
assert.equal(salvager.successfulRuns, runs + 1);
assert.equal(events.event(pod.id), null);
runtime.tick();
assert.equal(salvager.credits, credits + 4500);
console.log('PASS seeded NPC rescue combat and exclusive, exactly-once delivery');
