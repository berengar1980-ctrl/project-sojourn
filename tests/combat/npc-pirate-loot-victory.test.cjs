'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const { settleNpcCombatPirateLoot } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/npc-combatant-setup.ts'
);

function ship(job, pirate, cargo) {
  return {
    job,
    pirate,
    cargo: { ...cargo },
    cargoCapacity: 20,
    name: job,
    hullHp: 0,
    combatMovement: { mode: 'engaged' },
    combatRecoverySeconds: 0,
  };
}

{
  const pirate = ship('pirate', true, {});
  const victim = ship('freighter', false, { steel: 7, ferrite: 8 });
  assert.equal(settleNpcCombatPirateLoot(pirate, victim, 'attacker'), 10);
  assert.deepEqual(pirate.cargo, { ferrite: 8, steel: 2 });
  assert.deepEqual(victim.cargo, { steel: 5 });
  assert.equal(
    Object.values(pirate.cargo).reduce((sum, n) => sum + n, 0) +
      Object.values(victim.cargo).reduce((sum, n) => sum + n, 0),
    15,
    'combat loot cannot create or destroy cargo'
  );
}

{
  const victim = ship('miner', false, { ferrite: 6 });
  const pirate = ship('pirate', true, {});
  assert.equal(settleNpcCombatPirateLoot(victim, pirate, 'defender'), 6);
  assert.equal(pirate.cargo.ferrite, 6);
}

{
  const pirate = ship('pirate', true, {});
  const freighter = ship('freighter', false, { steel: 5 });
  assert.equal(settleNpcCombatPirateLoot(pirate, freighter, 'defender'), 0);
  assert.deepEqual(pirate.cargo, {});
  assert.deepEqual(freighter.cargo, { steel: 5 });
}

{
  const pirate = ship('pirate', true, {});
  const patrol = ship('patrol', false, { steel: 5 });
  assert.equal(settleNpcCombatPirateLoot(pirate, patrol, 'attacker'), 0);
  assert.deepEqual(patrol.cargo, { steel: 5 });
}

{
  const pirate = ship('pirate', true, { steel: 7 });
  pirate.cargoCapacity = 10;
  const victim = ship('salvager', false, { ferrite: 8 });
  assert.equal(settleNpcCombatPirateLoot(pirate, victim, 'attacker'), 3);
  assert.deepEqual(pirate.cargo, { steel: 7, ferrite: 3 });
  assert.deepEqual(victim.cargo, { ferrite: 5 });
  assert.equal(settleNpcCombatPirateLoot(pirate, victim, 'attacker'), 0);
}

console.log('PASS pirate combat victory transfers disabled civilian cargo only');

{
  const { resolveBackgroundCombats } = loadStandaloneTypeScriptModule(
    root,
    'src/systems/combat/star-map-engagement-fleet-resolution.ts'
  );
  for (const reason of ['escape', 'destruction', 'surrender', 'draw']) {
    const first = { ...ship('pirate', true, {}), id: 'p', hullHp: reason === 'draw' ? 0 : 100 };
    const second = {
      ...ship('freighter', false, { steel: 8 }),
      id: 'f',
      hullHp: reason === 'escape' || reason === 'surrender' ? 40 : 0,
    };
    const model = {
      attacker: first,
      defender: second,
      arena: {},
      winner: reason === 'draw' ? 'draw' : 'attacker',
      outcomeReason: reason === 'draw' ? 'destruction' : reason,
      lastEvent: reason,
    };
    const fleet = {
      getSnapshot: () => ({ duels: [model], escapedShipIds: reason === 'escape' ? ['f'] : [] }),
      getActor: () => null,
      isFinished: () => true,
      drainNpcBoardingResults: () => [],
    };
    const entry = {
      first,
      second,
      combat: { getSnapshot: () => model },
      fleet: {
        fleet,
        joinNearby() {},
        tick() {},
        members: new Map([
          ['p', first],
          ['f', second],
        ]),
      },
    };
    const runtime = {
      backgroundCombats: new Map([[1, entry]]),
      options: {
        log() {},
        sectorNpcs: {
          livePosition() {
            return { x: 0, y: 0 };
          },
          recoverFromCombat() {},
          npcs: [],
        },
      },
    };
    resolveBackgroundCombats(runtime, 0.08);
    assert.equal(runtime.backgroundCombats.size, 0);
    const stolen = reason === 'escape' || reason === 'draw' ? 0 : 8;
    assert.equal(first.cargo.steel ?? 0, stolen);
    assert.equal(second.cargo.steel ?? 0, 8 - stolen);
  }
}
