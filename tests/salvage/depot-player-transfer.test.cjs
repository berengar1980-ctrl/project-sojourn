'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const transfer = loadStandaloneTypeScriptModule(root, 'src/app/game-controller-depot-actions.ts');
const { handleDepotUnload, tickDepotTransfer } = transfer;
const { depotTransferPresentation, cancelDepotTransfer } = transfer;
const { LOGISTICS_DEPOT_IDS, DEPOT_TRANSFER_SECONDS } = loadStandaloneTypeScriptModule(
  root,
  'src/core/logistics-depot.ts'
);

const depotId = LOGISTICS_DEPOT_IDS[0];
assert.equal(DEPOT_TRANSFER_SECONDS, 3);

function scenario(pickup) {
  const snapshot = {
    field: { wrecks: [{ id: depotId, position: { x: 0, y: 0 }, radius: 220 }] },
    ship: { position: { x: 325, y: 0 }, speed: 0 },
    phase: 'idle',
    selectedWreckId: depotId,
    cargoCapacityTons: 100,
  };
  const service = { getSnapshot: () => snapshot };
  let transfers = 0;
  let combat = false;
  const quote = {
    depotId,
    eligible: true,
    quantity: 20,
    stock: 50,
    payout: pickup ? 0 : 1200,
    ...(pickup ? { action: 'pickup', cargoCost: 800 } : {}),
  };
  const messages = [];
  const options = {
    location: { id: depotId },
    depotTrade: {
      quote: () => quote,
      unload: () => {
        transfers++;
        return quote;
      },
    },
    log: { write: (message) => messages.push(message) },
    isCombatActive: () => combat,
  };
  const start = () => handleDepotUnload(options, service, depotId);
  const tick = (seconds) => tickDepotTransfer(options, service, seconds);
  const presentation = () => depotTransferPresentation(service);
  assert(start());
  assert.equal(presentation().depotTransfer.pickup, pickup);
  tick(1.5);
  assert.equal(presentation().depotTransfer.progress, 0.5);
  assert(start(), 'a second click must not restart or duplicate the transaction');
  tick(1.49);
  assert.equal(transfers, 0, 'cargo and credits must remain unchanged before three seconds');
  tick(0.01);
  assert.equal(transfers, 1);
  assert.equal(presentation().depotTransfer, undefined);
  const expected = pickup
    ? '20 t ÜBERNOMMEN · 800 CR BEI VERKAUF FÄLLIG'
    : '20 t ABGELADEN · +1200 CR';
  assert.equal(presentation().depotTransferMessage, expected);
  assert.equal(messages.at(-1), 'DEPOT > ' + expected);
  tick(8);
  assert.equal(transfers, 1);
  assert.equal(presentation().depotTransferMessage, undefined);

  start();
  tick(1);
  cancelDepotTransfer(options, service);
  tick(3);
  assert.equal(transfers, 1);
  start();
  snapshot.ship.position.x = 1000;
  tick(3);
  assert.equal(transfers, 1, 'leaving the transfer range cancels the transaction');
  snapshot.ship.position.x = 325;
  start();
  combat = true;
  tick(3);
  assert.equal(transfers, 1, 'combat cancels a pending transaction');
}

scenario(false);
scenario(true);
console.log('PASS timed depot delivery, pickup and cancellation');
