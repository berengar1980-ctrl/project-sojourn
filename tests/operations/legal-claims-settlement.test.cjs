'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { SectorLegalRegistry } = load('src/systems/operations/sector-legal-registry.ts');
const { settleLegalDebt } = load('src/app/game-controller-legal-ledger.ts');
const { AsteroidClaimRegistry } = load('src/systems/operations/asteroid-claim-registry.ts');

function paymentFixture() {
  const legal = new SectorLegalRegistry();
  legal.registerShip('player-hull', 'player');
  legal.registerShip('miner-hull:miner', 'miner');
  const player = { credits: 1000 };
  const miner = { id: 'miner', credits: 800 };
  const logs = [];
  return {
    legal,
    player,
    miner,
    logs,
    context: {
      economy: {
        legal,
        trade: { player },
        sectorNpcs: { npcs: [miner] },
      },
      systemLog: { write: (message) => logs.push(message) },
    },
  };
}

function sameLedgerForPlayerAndNpc() {
  const f = paymentFixture();
  f.legal.reportOffense('player-hull', 'miner', 'Raubbau', 450, 2, 'claim:player:1');
  f.legal.reportOffense('miner-hull:miner', 'player', 'Raubbau', 350, 2, 'claim:miner:1');
  assert.equal(f.legal.status('player-hull'), 'demand');
  assert.equal(f.legal.status('miner-hull:miner'), 'demand');
  assert.deepEqual(settleLegalDebt(f.context, 'player-hull', f.player), {
    paid: 450,
    remainingDebt: 0,
  });
  assert.equal(f.player.credits, 550);
  assert.equal(f.miner.credits, 1250, 'Player payments reach the rightful NPC creditor');
  assert.deepEqual(settleLegalDebt(f.context, 'miner-hull:miner', f.miner), {
    paid: 350,
    remainingDebt: 0,
  });
  assert.equal(f.miner.credits, 900);
  assert.equal(f.player.credits, 900, 'NPC payments reach the player creditor');
  assert.equal(settleLegalDebt(f.context, 'miner-hull:miner', f.miner).paid, 0);
  assert.equal(f.player.credits, 900, 'Repeated settlement cannot transfer twice');
}

function recordedOreAndIdempotentBilling() {
  const claims = new AsteroidClaimRegistry();
  const rock = {
    id: 'rock-1',
    kind: 'resource',
    scanLevel: 'analyzed',
    deposits: [{ resourceId: 'ferrite', oreRemaining: 100 }],
  };
  assert(claims.register('field', rock, 'player', 1, 3000).ok);
  claims.recordUnauthorizedExtraction('field', rock.id, 'miner', 4, 80);
  const one = claims.unbilledExtraction('field', rock.id, 'miner');
  assert.equal(one.value, 320);
  assert.equal(one.tons, 4);
  const f = paymentFixture();
  assert(
    f.legal.reportOffense(
      'miner-hull:miner',
      'player',
      'Raubbau',
      Math.ceil(one.value * 1.5),
      2,
      one.incidentId
    )
  );
  assert.equal(
    f.legal.reportOffense('miner-hull:miner', 'player', 'Raubbau', 480, 2, one.incidentId),
    null,
    'Incident ID blocks duplicate charge'
  );
  claims.markExtractionBilled('field', rock.id, 'miner');
  assert.equal(claims.unbilledExtraction('field', rock.id, 'miner'), null);
  claims.recordUnauthorizedExtraction('field', rock.id, 'miner', 2, 80);
  const two = claims.unbilledExtraction('field', rock.id, 'miner');
  assert.equal(two.value, 160);
  assert.notEqual(two.incidentId, one.incidentId);
  assert.equal(f.legal.debt('miner-hull:miner'), 480);
  f.legal.reportOffense(
    'miner-hull:miner',
    'player',
    'Raubbau',
    Math.ceil(two.value * 1.5),
    2,
    two.incidentId
  );
  assert.equal(f.legal.debt('miner-hull:miner'), 720);
  const snapshot = JSON.parse(JSON.stringify(claims.exportState()));
  const restored = new AsteroidClaimRegistry();
  assert(restored.restoreState(snapshot));
  assert.equal(restored.unbilledExtraction('field', rock.id, 'miner').value, 160);
}

sameLedgerForPlayerAndNpc();
recordedOreAndIdempotentBilling();
console.log(
  'PASS legal claims: player and NPC accounting, proportional theft, repeat-safe evidence'
);

// Both professions use the same proportional charge and creditor ledger.
{
  const f = paymentFixture();
  assert.equal(f.legal.reportClaimTheft('player-hull', 'player', 'Bergung', 100, 2), null);
  assert.equal(f.legal.reportClaimTheft('player-hull', 'miner', 'Bergung', 0, 2), null);
  assert.equal(f.legal.reportClaimTheft('player-hull', 'miner', 'Bergung', 100, 2).amount, 150);
  assert.equal(
    f.legal.reportClaimTheft('miner-hull:miner', 'player', 'Mining', 100, 2).amount,
    150
  );
}

// A partially settled salvage charge must retain its creditor and unpaid amount.
{
  const f = paymentFixture();
  assert(f.legal.reportClaimTheft('player-hull', 'miner', 'Bergung', 100, 2, 'wreck:1'));
  assert.equal(f.legal.settle('player-hull', 50).paid, 50);
  assert(f.legal.declareWanted('player-hull'));
  const restored = new SectorLegalRegistry();
  assert(restored.restoreState(JSON.parse(JSON.stringify(f.legal.exportState()))));
  assert.equal(restored.debt('player-hull'), 100);
  assert.equal(restored.status('player-hull'), 'wanted');
  assert.equal(
    restored.reportClaimTheft('player-hull', 'miner', 'Bergung', 100, 2, 'wreck:1'),
    null
  );
  assert.deepEqual(restored.settle('player-hull', 1000), {
    paid: 100,
    transfers: [{ creditorId: 'miner', amount: 100 }],
  });
  assert.equal(restored.status('player-hull'), 'clear');
  assert.equal(restored.settle('player-hull', 1000).paid, 0);
}

// Unwitnessed property loss survives reload without becoming a payable debt.
{
  const f = paymentFixture();
  const fieldKey = 'salvage-field';
  f.legal.recordClaimTheftEvidence(fieldKey, 'wreck-1', 'player-hull', 'miner', 100);
  f.legal.recordClaimTheftEvidence(fieldKey, 'wreck-1', 'player-hull', 'miner', 40);
  f.legal.recordClaimTheftEvidence(fieldKey, 'wreck-1', 'player-hull', 'player', 90);
  assert.equal(f.legal.debt('player-hull'), 0);
  assert.equal(f.legal.pendingClaimThefts('other-field').length, 0);
  const { stageCareerLegalAndClaims } = load(
    'src/systems/persistence/career-operational-registries.ts'
  );
  const checkpoint = {
    claims: new AsteroidClaimRegistry().exportState(),
    legal: f.legal.exportState(),
  };
  const restored = stageCareerLegalAndClaims(JSON.parse(JSON.stringify(checkpoint))).legal;
  const [evidence] = restored.pendingClaimThefts(fieldKey);
  const duplicate = structuredClone(checkpoint);
  duplicate.legal.claimTheftEvidence.push({ ...evidence });
  assert.throws(() => stageCareerLegalAndClaims(duplicate), /Diebstahlsvorfall/);
  assert.equal(evidence.value, 140);
  assert.equal(evidence.creditorId, 'miner');
  assert.equal(restored.confirmClaimTheftEvidence(evidence.incidentId, 'Bergung', 3).amount, 210);
  assert.equal(restored.confirmClaimTheftEvidence(evidence.incidentId, 'Bergung', 3), null);
  assert.equal(restored.pendingClaimThefts(fieldKey).length, 0);
  restored.recordClaimTheftEvidence(fieldKey, 'wreck-1', 'player-hull', 'miner', 10);
  assert.notEqual(restored.pendingClaimThefts(fieldKey)[0].incidentId, evidence.incidentId);
}
