'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { narrowsSector: world } = load('src/data/maps/narrows-sector.ts');
const { createEconomyMarketService } = load('src/systems/economy/market-service.ts');
const { createPlayerTradeService } = load('src/systems/economy/player-trade-service.ts');
const { sectorPorts } = load('src/data/ports/sector-ports.ts');
const { economyResources } = load('src/data/economy/economy-resources.ts');
const { validateFreightReferences } = load('src/systems/operations/freight-contract-checkpoint.ts');
const serviceFile = 'src/systems/operations/freight-contract-service.ts';
const freight = load(serviceFile);
const { FreightContractService } = freight;
const { recoveryCollectors } = loadStandaloneTypeScriptModule(
  root,
  'src/app/game-controller-salvage-recovery.ts',
  { [serviceFile]: freight }
);
const { generateSalvageField } = load('src/systems/salvage/salvage-field-generator.ts');
const { generateMiningSpace } = load('src/systems/local-space/index.ts');
const { supplyDetails } = load('src/ui/operations/supply-details.ts');
const ports = world.locations.filter(
  (l) => l.activities.trade && l.activities.dock && l.stationType !== 'pirate'
);
const civilianPorts = new Set(ports.map((l) => l.id));
function start(role) {
  const markets = createEconomyMarketService(sectorPorts, economyResources);
  const trade = createPlayerTradeService(markets);
  const options = {
    markets,
    trade,
    civilianPorts,
    npcs: [],
    pirateAvailable: () => false,
    notice() {},
  };
  let board = new FreightContractService(options);
  board.refresh(0);
  const expedition = (o) => o.chain || o.trail;
  assert.ok(!board.supplyBoard(role, 6).offers.some(expedition));
  const job = board.supplyBoard(role, 7).offers.find(expedition);
  assert.ok(job, role);
  assert.ok(!board.acceptSupply(role, job.id, job.reward, 6));
  assert.ok(board.acceptSupply(role, job.id, job.reward, 7));
  return {
    job,
    trade,
    get board() {
      return board;
    },
    reload() {
      const saved = JSON.parse(JSON.stringify(board.exportState()));
      validateFreightReferences(saved, markets, new Set(world.locations.map((l) => l.id)));
      board = new FreightContractService(options, saved);
    },
    html() {
      return supplyDetails(
        { supply: board.supplyBoard(role, 7), names: {}, shipRole: role },
        (s) => s,
        (a, b, v) => a + ' ' + v,
        String
      );
    },
  };
}
{
  const c = start('mining'),
    { job } = c;
  for (const site of [job.trail.first, job.trail.second]) {
    assert.ok(c.html().includes('navigate ' + site));
    const loc = world.locations.find((l) => l.id === site);
    const { asteroids } = generateMiningSpace(site, 12, loc.minedResourceIds);
    const ids = new Set();
    for (const rock of asteroids) {
      rock.scanLevel = 'analyzed';
      for (const d of rock.deposits) {
        const e = {
          fieldId: site,
          rock,
          owner: null,
          extraction: { resourceId: d.resourceId, amount: 1 },
        };
        c.board.recordField({ ...e, owner: 'competitor' });
        c.board.recordField(e);
        c.board.recordField(e);
        ids.add(d.resourceId);
      }
    }
    assert.ok(ids.size > 1);
    assert.equal(c.board.exportState().supply.collected, site === job.trail.first ? 2 : 4);
    c.reload();
  }
  assert.ok(c.board.deliverSupply('mining', job.id, job.targetId));
  assert.ok(!c.board.deliverSupply('mining', job.id, job.targetId));
}
for (const modulePath of [true, false]) {
  const c = start('salvage'),
    { job } = c;
  const recover = (id, select) => {
    const field = generateSalvageField(id, 14, 2);
    const collectors = recoveryCollectors(
      {
        ship: { role: 'salvage' },
        player: c.trade.player,
        wreckClaims: { claim: () => null },
        getCurrentDay: () => 0,
        economy: { recover: () => 1 },
      },
      field
    );
    const wreck = select(field.wrecks);
    collectors.collect(
      wreck.resources[0].resourceId,
      1,
      100,
      id,
      JSON.stringify([field.id, wreck.id])
    );
    return wreck;
  };
  const { first, second } = job.trail;
  recover(second, (list) => list.find((w) => w.sectionVariant));
  assert.equal(c.board.exportState().supply.collected, 0);
  recover(first, (list) => list.find((w) => w.containerVariant));
  c.reload();
  assert.ok(c.html().includes('navigate ' + second));
  const section = recover(second, (list) => list.find((w) => w.sectionVariant));
  recover(second, (list) => list.find((w) => w.sectionVariant));
  assert.equal(c.board.exportState().supply.collected, 2);
  if (modulePath) c.board.recordField({ fieldId: second, wreck: section, component: true });
  else recover(second, (list) => list.find((w) => w.sectionVariant && w.id !== section.id));
  c.reload();
  assert.ok(c.board.deliverSupply('salvage', job.id, job.targetId));
}
{
  const c = start('freighter'),
    { job, trade } = c;
  const credits = trade.player.credits;
  const second = job.chain.next;
  assert.ok(!c.board.deliverSupply(job.role, job.id, job.targetId));
  for (const leg of [job, second]) {
    assert.ok(trade.grantCargo(leg.resourceId, leg.tons, 500));
    assert.ok(c.board.deliverSupply(job.role, job.id, leg.targetId));
    assert.ok(!c.board.deliverSupply(job.role, job.id, leg.targetId));
    c.reload();
  }
  assert.equal(trade.player.credits, credits + job.reward + second.reward);
}
{
  const { PatrolCareerService } = load('src/systems/operations/patrol-career-service.ts');
  const npcs = [{ id: 'p', pirate: true, hullHp: 30, locationId: ports[1].id }];
  const player = { credits: 0 };
  let patrol = new PatrolCareerService(world, npcs, player);
  const [home, base] = ports;
  assert.ok(patrol.enlist(home.id));
  assert.ok(patrol.accept('military', base.id, home.id));
  const hold = (n) => {
    for (let i = 0; i < n; i++) patrol.observeArrival(base.id, 0.25);
  };
  patrol.recordVictory('p', false);
  npcs[0].hullHp = 0;
  hold(50);
  assert.equal(patrol.claimReward(home.id), 0);
  patrol.recordVictory('p');
  hold(30);
  npcs[0].hullHp = 100;
  hold(1);
  npcs[0].hullHp = 0;
  patrol = new PatrolCareerService(world, npcs, player, patrol.exportState());
  hold(47);
  assert.equal(patrol.claimReward(home.id), 0);
  hold(1);
  assert.equal(patrol.claimReward(home.id), 6200);
  assert.equal(patrol.claimReward(home.id), 0);
}
console.log('PASS all four rank-seven assignments, field evidence, restart and settlement');
