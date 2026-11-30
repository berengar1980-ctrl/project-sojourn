'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { createParallelNativeDuels } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/parallel-native-duels.ts'
);

function ship(id, team) {
  return {
    id,
    team,
    setup: {
      id,
      name: id,
      shipId: 'patrol-60m',
      shieldHp: 1000,
      hullHp: 1200,
      weapons: [],
      hitChance: 0.7,
      dodgeChance: 0.1,
      damageMultiplier: 1,
      criticalChance: 0,
      cycleTimeMultiplier: 1,
      combatSpeed: 100,
      preferredTactic: 'fight',
    },
  };
}
const arena = { width: 4200, height: 2600, asteroids: [], obstacles: [] };
const fleet = createParallelNativeDuels(
  [
    ship('player', 'a'),
    ship('ally-main', 'a'),
    ship('enemy-main', 'b'),
    ship('enemy-secondary', 'b'),
    ship('support-player', 'b'),
    ship('support-other', 'b'),
  ],
  arena,
  991
);

assert(fleet.selectPlayerTarget('player', 'support-other'));
fleet.getActor('player').tractorThrowCooldown = 2;
fleet.tick(0.08);
assert(
  Math.abs(fleet.getActor('player').tractorThrowCooldown - 1.92) < 1e-9,
  'the player ship still has exactly one simulation owner after leaving its original duel'
);
let engagements = fleet.getSnapshot().engagements;
assert(
  engagements.some(
    (link) =>
      link.role === 'duel' &&
      ((link.sourceId === 'player' && link.targetId === 'support-other') ||
        (link.sourceId === 'support-other' && link.targetId === 'player'))
  ),
  'the selected support attacker becomes the player’s main opponent'
);
assert(
  engagements.some(
    (link) => link.sourceId === 'enemy-main' && link.targetId === 'player' && link.role === 'linked'
  ),
  'the previous opponent keeps attacking and is shown as a hostile red link'
);
assert(fleet.hostileTargets('player').includes('support-other'));

// Joining the linked constellation triggers the agreed rebalance: if the
// linked opponent is a valid hostile for the newcomer, they form a new duel.
assert(
  fleet.addShip(ship('reinforcement', 'a'), 'a', 'support-other'),
  'reinforcement joins the existing constellation'
);
engagements = fleet.getSnapshot().engagements;
assert(
  engagements.some(
    (link) =>
      link.role === 'duel' &&
      ((link.sourceId === 'reinforcement' && link.targetId === 'enemy-main') ||
        (link.sourceId === 'enemy-main' && link.targetId === 'reinforcement'))
  ),
  'the valid newcomer is paired with the red-linked opponent'
);
assert(
  !engagements.some((link) => link.role === 'linked'),
  'the temporary red connection is resolved when the newcomer takes the linked opponent'
);

// Every living actor remains owned by exactly one driven side after the swap.
fleet.tick(0.08);
const liveDrivers = fleet.getSnapshot().engagements.flatMap((link) => [link.sourceId]);
assert.equal(new Set(liveDrivers).size, liveDrivers.length, 'no actor has two simultaneous orders');

const returningFleet = createParallelNativeDuels(
  [ship('pilot', 'a'), ship('return-target', 'b'), ship('focus-target', 'b')],
  arena,
  992
);
assert(returningFleet.selectPlayerTarget('pilot', 'focus-target'));
returningFleet.getActor('focus-target').hullHp = 0;
returningFleet.tick(0.08);
assert(
  returningFleet
    .getSnapshot()
    .engagements.some(
      (link) =>
        link.role === 'duel' &&
        ((link.sourceId === 'pilot' && link.targetId === 'return-target') ||
          (link.sourceId === 'return-target' && link.targetId === 'pilot'))
    ),
  'destroying the selected target returns the player to the original opponent as a duel'
);
console.log('PASS player target switching, red return link and hostile reinforcement rebalance');

const sameConstellation = createParallelNativeDuels(
  [ship('pilot', 'a'), ship('current-opponent', 'b'), ship('current-supporter', 'b')],
  arena,
  993
);
assert(sameConstellation.selectPlayerTarget('pilot', 'current-supporter'));
const sameConstellationLinks = sameConstellation.getSnapshot().engagements;
assert(
  sameConstellationLinks.some(
    (link) =>
      link.role === 'support' && link.sourceId === 'current-opponent' && link.targetId === 'pilot'
  ),
  'the former opponent becomes an ordinary supporter in the current constellation'
);
assert(
  !sameConstellationLinks.some((link) => link.role === 'linked'),
  'a supporter already in the player constellation does not create a red link'
);
