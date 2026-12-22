'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const { readModuleSource } = require('../module-source.cjs');

const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { createSectorNpcEconomyStates } = load('src/data/economy/sector-npc-economy.ts');
const { createNpcSmugglingService, resolveNpcSmugglingInspection, npcSmugglingScan } = load(
  'src/systems/economy/npc-smuggling-service.ts'
);
const { economyResources } = load('src/data/economy/economy-resources.ts');
const { sectorPorts } = load('src/data/ports/sector-ports.ts');
const { createEconomyMarketService } = load('src/systems/economy/market-service.ts');

const npcs = createSectorNpcEconomyStates();
const smugglers = npcs.filter((x) => x.smuggler);
assert.equal(npcs.length, 33, 'use existing physical NPC fleet');
assert.equal(smugglers.length, 3);
assert(smugglers.every((x) => x.job === 'freighter' && x.smugglingProtectionFaction));
const market = createEconomyMarketService(sectorPorts, economyResources);
assert(market.getEntry('blackjaw-outpost', 'narcotics'));
assert(market.getEntry('crown', 'narcotics'));
assert(market.getEntry('eidolon', 'stolen-data'));
assert(market.getEntry('aurora', 'alien-artifacts'));

const trader = smugglers[0];
const patrol = npcs.find((x) => x.job === 'patrol');
assert(patrol);
trader.cargo.narcotics = 7;
trader.smugglingConcealment = 0;
trader.smugglingSuspicion = 50;
const before = trader.credits;
const scan = npcSmugglingScan(trader, 0.9, () => 0);
assert.equal(scan[0].qty, 7);
const rolls = [0, 0.99];
const seized = resolveNpcSmugglingInspection(trader, patrol, 0.9, () => rolls.shift() ?? 0.99);
assert.equal(seized, 'seized');
assert.equal(trader.cargo.narcotics, undefined);
assert.equal(trader.smugglingConfiscated, 7);
assert(trader.credits < before, 'confiscation charges an actual fine');
assert.equal(trader.smugglingFinesPaid, before - trader.credits);
assert(trader.credits >= 0, 'fine never creates negative cash');

trader.cargo['stolen-data'] = 4;
trader.smugglingConcealment = 0.9;
const clean = resolveNpcSmugglingInspection(trader, null, 0.3, () => 0.99);
assert.equal(clean, 'clear', 'a scan is not an automatic confiscation');
assert.equal(trader.cargo['stolen-data'], 4);

const logs = [];
const service = createNpcSmugglingService(
  npcs,
  {
    livePosition: (npc) => (npc.travel ? { x: 0, y: 0 } : { x: 8000, y: 8000 }),
  },
  (message) => logs.push(message),
  () => 0.99
);
const allied = npcs.filter((x) => x.pirate && x.factionId === trader.smugglingProtectionFaction);
const rival = npcs.filter((x) => x.pirate && x.factionId !== trader.smugglingProtectionFaction);
const alliedBefore = allied.reduce((s, x) => s + x.credits, 0);
const rivalBefore = rival.reduce((s, x) => s + x.credits, 0);
const creditsBefore = trader.credits;
service.recordSale(trader, 'stolen-data', 4, 10000);
assert.equal(service.stats.illegalUnitsSold, 4);
assert.equal(service.stats.protectionFees, 500);
assert.equal(trader.credits, creditsBefore - 500);
assert.equal(
  allied.reduce((s, x) => s + x.credits, 0),
  alliedBefore + 325
);
assert.equal(
  rival.reduce((s, x) => s + x.credits, 0),
  rivalBefore
);
service.recordSale(trader, 'steel', 4, 10000);
assert.equal(service.stats.protectionFees, 500, 'legal sales never pay protection');
trader.smugglingSuspicion = 20;
service.advanceDay(6);
assert.equal(trader.smugglingSuspicion, 17);
service.advanceDay(6);
assert.equal(trader.smugglingSuspicion, 17, 'daily decay must run once');

const tradeSource = readModuleSource(root, 'src/systems/economy/npc-trade-actions.ts');
const runtime = readModuleSource(root, 'src/app/game-controller.ts');
const economy = readModuleSource(root, 'src/app/game-controller-economy.ts');
const events = readModuleSource(root, 'src/app/game-controller-events.ts');
const engagement = readModuleSource(root, 'src/systems/combat/star-map-engagement-service.ts');
const notice = readModuleSource(root, 'src/ui/customs/underworld-contact-notice.ts');
assert(tradeSource.includes('npc.smuggler'), 'non-smugglers must not buy contraband');
assert(runtime.includes('tickControllerNpcOperations(economy, deltaSeconds)'));
assert(
  readModuleSource(root, 'src/app/game-controller-npc-tick.ts').includes(
    'economy.npcSmuggling.tick(deltaSeconds)'
  )
);
assert(economy.includes('npcSmuggling.recordSale('));
const interceptionPolicy = readModuleSource(
  root,
  'src/systems/combat/pirate-interception-policy.ts'
);
assert(
  engagement.includes('canRaidCivilianCargo('),
  'combat must use the shared pirate interception policy'
);
assert(
  interceptionPolicy.includes('protectedFromPirate(pirate, civilian)'),
  'interception must delegate to the shared protection policy'
);
const { canRaidCivilianCargo } = load('src/systems/combat/pirate-interception-policy.ts');
const protectedFreighter = {
  ...trader,
  cargo: { 'stolen-data': 4 },
  autonomy: { phase: 'working' },
};
const position = { x: 0, y: 0 };
assert(allied.length > 0 && rival.length > 0);
for (const pirate of allied) {
  assert.equal(
    canRaidCivilianCargo(undefined, pirate, protectedFreighter, position),
    false,
    'pirates must honor existing smuggler protection agreements'
  );
  const { factionId, ...markedPirate } = pirate;
  markedPirate.pirateMark = factionId === 'pirates2' ? 'black-tide' : 'broken-spear';
  assert.equal(
    canRaidCivilianCargo(undefined, markedPirate, protectedFreighter, position),
    false,
    'legacy pirate marks must honor the same agreement'
  );
}
for (const pirate of rival) {
  assert.equal(
    canRaidCivilianCargo(undefined, pirate, protectedFreighter, position),
    true,
    'protection must not extend to rival pirate factions'
  );
}
assert.equal(
  canRaidCivilianCargo(
    undefined,
    allied[0],
    { ...protectedFreighter, smugglingProtectionFaction: undefined },
    position
  ),
  true,
  'unprotected loaded workers remain valid raid targets'
);
assert(events.includes('showUnderworldContactNotice(context.root)'));
assert(events.includes('hiddenHoldIntelContacted = true'));
assert(notice.includes('NACHRICHT SPEICHERN'));
console.log(
  'PASS actual NPC contraband sales, inspections, cargo seizure and underworld notice wiring'
);

const losses = [];
const inspectedNpc = createSectorNpcEconomyStates().find((item) => item.smuggler);
assert(inspectedNpc);
inspectedNpc.locationId = 'haven';
delete inspectedNpc.travel;
delete inspectedNpc.combatMovement;
delete inspectedNpc.smugglingLastArrivalId;
inspectedNpc.smugglingInspectionCooldownSeconds = 0;
inspectedNpc.cargo.narcotics = 9;
inspectedNpc.smugglingConcealment = 0;
const customs = createNpcSmugglingService(
  [inspectedNpc],
  { livePosition: () => ({ x: 0, y: 0 }) },
  () => {},
  () => 0,
  0,
  (id, amount) => losses.push([id, amount])
);
customs.tick(0.25);
assert.equal(inspectedNpc.cargo.narcotics, undefined);
assert.deepEqual(losses, [['narcotics', 9]]);
customs.tick(0.25);
assert.deepEqual(losses, [['narcotics', 9]], 'confiscation must be booked once');

const fleeing = createSectorNpcEconomyStates().find((item) => item.smuggler);
fleeing.cargo.narcotics = 9;
fleeing.smugglingConcealment = 0;
const hullBefore = fleeing.hullHp;
let finishPursuit;
let settled;
const fleeingRolls = [0, 0.1];
assert.equal(
  resolveNpcSmugglingInspection(
    fleeing,
    patrol,
    0.9,
    () => fleeingRolls.shift() ?? 0.99,
    (_patrol, target, _resist, finish) => {
      assert.equal(target, fleeing);
      finishPursuit = finish;
      return true;
    },
    (outcome) => {
      settled = outcome;
    }
  ),
  'pending'
);
assert.equal(fleeing.cargo.narcotics, 9);
assert.equal(fleeing.hullHp, hullBefore);
assert.equal(fleeing.smugglingPursuit.phase, 'pursuit');
fleeing.cargo.narcotics = 4;
finishPursuit('caught');
assert.equal(fleeing.smugglingPursuit, undefined);
const balanceAfterCatch = fleeing.credits;
finishPursuit('caught');
assert.equal(fleeing.credits, balanceAfterCatch);
assert.equal(settled, 'seized');
assert.equal(fleeing.cargo.narcotics, undefined);
assert.equal(fleeing.hullHp, hullBefore);

const { createNpcSectorService } = load('src/systems/npcs/npc-sector-service.ts');
const { createStarMapEngagementService } = load(
  'src/systems/combat/star-map-engagement-service.ts'
);
const { narrowsSector } = load('src/data/maps/narrows-sector.ts');
const actualFleet = createSectorNpcEconomyStates();
const actualPatrol = actualFleet.find((item) => item.job === 'patrol');
const actualSmuggler = actualFleet.find((item) => item.smuggler);
const sector = createNpcSectorService(narrowsSector, actualFleet, { markets: market });
const engagements = createStarMapEngagementService({
  sectorNpcs: sector,
  isPlayerInCampaignSystem: () => true,
  log: () => {},
});
let physicalOutcome;
const npcProgress = { initialDistance: 0 };
assert.equal(
  engagements.pursueCustomsNpc(
    actualPatrol,
    actualSmuggler,
    false,
    (outcome) => {
      physicalOutcome = outcome;
    },
    npcProgress
  ),
  true
);
assert.equal(actualPatrol.combatMovement.mode, 'pursue');
assert.equal(actualSmuggler.combatMovement.mode, 'flee');
assert.equal(physicalOutcome, undefined);
actualSmuggler.smugglingPursuit = {
  patrolId: actualPatrol.id,
  resist: false,
  phase: 'pursuit',
  progress: npcProgress,
  evidence: [{ id: 'narcotics', qty: 2 }],
};
const { captureCareerNpcs, stageCareerNpcs } = load(
  'src/systems/persistence/career-npc-checkpoint.ts'
);
const checkpoint = captureCareerNpcs(narrowsSector, actualFleet);
const restoredFleet = stageCareerNpcs(narrowsSector, checkpoint);
const restoredPatrol = restoredFleet.find((npc) => npc.id === actualPatrol.id);
const restoredSmuggler = restoredFleet.find((npc) => npc.id === actualSmuggler.id);
const restoredSector = createNpcSectorService(narrowsSector, restoredFleet, { markets: market });
const restoredEngagements = createStarMapEngagementService({
  sectorNpcs: restoredSector,
  isPlayerInCampaignSystem: () => true,
  log: () => {},
});
const originalPose = JSON.parse(JSON.stringify(restoredPatrol.combatMovement));
assert.equal(
  restoredEngagements.pursueCustomsNpc(
    restoredPatrol,
    restoredSmuggler,
    false,
    (outcome) => {
      physicalOutcome = outcome;
    },
    restoredSmuggler.smugglingPursuit.progress,
    true
  ),
  true
);
assert.deepEqual(JSON.parse(JSON.stringify(restoredPatrol.combatMovement)), originalPose);
restoredSmuggler.combatMovement.position = { ...restoredPatrol.combatMovement.position };
restoredEngagements.tick(0.25);
assert.equal(physicalOutcome, 'caught');
assert.equal(restoredSmuggler.combatMovement, undefined);

const playerPatrol = createSectorNpcEconomyStates().find((item) => item.job === 'patrol');
const playerSector = createNpcSectorService(narrowsSector, [playerPatrol], { markets: market });
const { getShipDefinition } = load('src/systems/ships/ship-registry.ts');
let playerPosition = { x: 0, y: 0 };
const playerOptions = {
  sectorNpcs: playerSector,
  navigation: { getSnapshot: () => ({ currentPosition: playerPosition }) },
  getPlayerShip: () => getShipDefinition(actualSmuggler.shipId),
  log: () => {},
};
const playerEngagements = createStarMapEngagementService(playerOptions);
const progress = { initialDistance: 0 };
let playerOutcome;
assert.equal(
  playerEngagements.pursueCustomsPlayer(
    playerPatrol.id,
    (outcome) => {
      playerOutcome = outcome;
    },
    progress
  ),
  true
);
assert.equal(playerEngagements.customsPlayerPursuitActive(), true);
const savedMovement = JSON.parse(JSON.stringify(playerPatrol.combatMovement));
const resumed = createStarMapEngagementService(playerOptions);
assert.equal(
  resumed.pursueCustomsPlayer(
    playerPatrol.id,
    (outcome) => {
      playerOutcome = outcome;
    },
    { ...progress, elapsedSeconds: 10 },
    true
  ),
  true
);
assert.deepEqual(
  JSON.parse(JSON.stringify(playerPatrol.combatMovement)),
  savedMovement,
  'resume must not reset patrol pose'
);
playerPosition = { ...playerPatrol.combatMovement.position };
resumed.tick(0.25);
assert.equal(playerOutcome, 'caught');
assert.equal(resumed.customsPlayerPursuitActive(), false);
assert.equal(playerEngagements.activePlayerCombat(), null);
