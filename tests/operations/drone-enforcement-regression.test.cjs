'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { SectorLegalRegistry } = load('src/systems/operations/sector-legal-registry.ts');
const demands = [];
const battles = [];
let liveShips = [];
const { reportUnauthorizedWreckSalvage, scanPendingWreckThefts } = loadStandaloneTypeScriptModule(
  root,
  'src/app/game-controller-salvage-legal-response.ts',
  {
    'src/app/game-controller-field-traffic.ts': { liveFieldShips: () => liveShips },
    'src/app/game-controller-claim-sensors.ts': { claimOwnerScanRadius: () => 650 },
    'src/app/game-controller-law-enforcement.ts': { dispatchPatrolToReport() {} },
    'src/app/game-controller-legal-decisions.ts': {
      offerLegalDemand(_context, shipId, title) {
        demands.push({ shipId, title });
        return true;
      },
    },
  }
);
const { detectedSecurityPirate, securityPirateApproach } = load(
  'src/app/game-controller-drone-pirate-response.ts'
);

const legal = new SectorLegalRegistry();
legal.registerShip('player-hull', 'player');
legal.registerShip('salvage-hull:salvager-9', 'salvager-9');
let owner = 'salvager-9';
const worker = {
  id: 'salvager-9',
  name: 'Salvager 9',
  shipId: 'salvage-hull',
  credits: 1000,
  aggression: 10,
};
const player = { credits: 1000 };
const context = {
  economy: {
    wreckClaims: { claim: () => (owner ? { ownerId: owner } : null) },
    situations: { currentDay: 18 },
    legal,
    trade: { player },
    sectorNpcs: { npcs: [worker] },
  },
  state: { activeShip: { id: 'player-hull' } },
  engagements: {
    engageNpcsInArena(attacker, defender, arena) {
      battles.push({ attacker, defender, arena });
      return true;
    },
  },
  systemLog: { write() {} },
};
const field = {
  id: 'wreck-44',
  sourceLocationId: 'wreck-44',
  seed: 44,
  width: 2000,
  height: 2000,
  wrecks: [],
};
const drone = {
  position: { x: 100, y: 100 },
  snapshot() {
    return { operational: true, position: this.position };
  },
  detect(position) {
    return position.x < 400;
  },
};

function recover(intruder, value, x, ownerPosition) {
  reportUnauthorizedWreckSalvage(
    context,
    field,
    'foreign-wreck',
    intruder,
    value,
    { x, y: 100 },
    ownerPosition,
    drone
  );
}

// Only an actual, witnessed foreign recovery is chargeable.
recover('player', 0, 200);
recover('player', 100, 800);
assert.equal(legal.snapshot().charges.length, 0);
// The same hull can be identified later without another extraction.
const pose = (id, x) => ({
  id,
  fixed: false,
  pose: { position: { x, y: 100 }, headingRadians: 0, velocity: { x: 2, y: 0 } },
});
liveShips = [pose('player', 200)];
scanPendingWreckThefts(context, field, drone, 1);
assert.equal(legal.debt('player-hull'), 150);
scanPendingWreckThefts(context, field, drone, 1);
assert.equal(legal.debt('player-hull'), 150, 'Later scan must not charge twice');
recover('player', 100, 200);
assert.equal(legal.snapshot().charges[0].creditorId, 'salvager-9');
assert.equal(legal.debt('player-hull'), 300);
assert.equal(legal.status('player-hull'), 'demand');
assert.equal(demands[0].shipId, 'player-hull');
recover('player', 40, 800, { x: 900, y: 100 });
assert.equal(legal.debt('player-hull'), 360, 'Owner may witness theft outside drone range');

// NPC theft uses the same calculation and pays the actual owner.
owner = 'player';
recover('player', 100, 200);
assert.equal(legal.debt('player-hull'), 360, 'Own claim must not incur a charge');
recover('salvager-9', 100, 200);
assert.equal(worker.credits, 850);
assert.equal(player.credits, 1150);
assert.equal(legal.debt('salvage-hull:salvager-9'), 0);
owner = null;
recover('player', 100, 200);
assert.equal(legal.debt('player-hull'), 360, 'Unclaimed wreck must remain free');

// An NPC owner can use the native field combat engine against a refusing thief.
owner = 'owner-2';
worker.credits = 0;
worker.aggression = 80;
liveShips = [pose('owner-2', 900), pose('salvager-9', 800)];
recover('salvager-9', 100, 800, { x: 900, y: 100 });
assert.equal(legal.debt('salvage-hull:salvager-9'), 150);
assert(legal.isWanted('salvage-hull:salvager-9'));
assert.equal(battles.length, 1);
assert.equal(battles[0].attacker, 'owner-2');
assert.equal(battles[0].defender, 'salvager-9');
assert.deepEqual(battles[0].arena.attackerPosition, { x: 900, y: 100 });
assert.deepEqual(battles[0].arena.defenderVelocity, { x: 2, y: 0 });
scanPendingWreckThefts(context, field, drone, 1);
assert.equal(battles.length, 1);

const npcs = [
  { id: 'pirate-1', pirate: true, hullHp: 100 },
  { id: 'pirate-2', pirate: true, hullHp: 100, combatMovement: {} },
];
const security = {
  economy: { sectorNpcs: { npcs } },
};
const mining = {
  drone,
  pirates: {
    snapshot() {
      return [
        { npcId: 'pirate-2', position: { x: 180, y: 100 } },
        { npcId: 'pirate-1', position: { x: 300, y: 100 } },
      ];
    },
  },
  instance: { asteroids: [] },
};
assert.equal(detectedSecurityPirate(security, mining), null, 'Pirate identity alone is neutral');
npcs[0].combatMovement = { mode: 'pursue', targetId: 'miner', targetKind: 'npc' };
assert.equal(
  detectedSecurityPirate(security, mining).id,
  'pirate-1',
  'Aggressive pursuit is actionable even if another pirate is already fighting'
);
const point = securityPirateApproach(drone.position, { x: 300, y: 100 });
assert.deepEqual(point, { x: 175, y: 100 });
console.log('PASS witnessed wreck theft accounting and reactive pirate detection');

const { claimOwnerScanRadius } = load('src/app/game-controller-claim-sensors.ts');
const sensorOwner = {
  id: 'sensor-owner',
  shipId: 'salvage-100m-mk4',
  job: 'salvager',
  hullHp: 100,
  installedComponents: { reactor: ['reactor1'], sensor: ['sensor1'] },
};
const sensorContext = { economy: { sectorNpcs: { npcs: [sensorOwner] } } };
assert(claimOwnerScanRadius(sensorContext, sensorOwner.id) > 0);
sensorOwner.installedComponents.sensor = [];
assert.equal(claimOwnerScanRadius(sensorContext, sensorOwner.id), 0);
