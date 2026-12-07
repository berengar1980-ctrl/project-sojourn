'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const priorityPath = 'src/systems/navigation/field-traffic-priority.ts';
const trafficPath = 'src/systems/navigation/field-traffic-obstacles.ts';
const priority = loadStandaloneTypeScriptModule(root, priorityPath);
const traffic = loadStandaloneTypeScriptModule(root, trafficPath, { [priorityPath]: priority });
const { moveFieldShip } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/navigation/field-ship-routing.ts',
  { [priorityPath]: priority, [trafficPath]: traffic }
);
const { registerTrafficPose, beginTrafficLeg, trafficIntent, hasTrafficPriority } = priority;
const a = { npcId: 'a', position: { x: 100, y: 300 }, headingRadians: 0, speed: 0 };
const b = { npcId: 'b', position: { x: 180, y: 300 }, headingRadians: Math.PI, speed: 0 };
const bounds = { width: 1000, height: 600 };
registerTrafficPose(a, 'a', false, bounds);
registerTrafficPose(b, 'b', false, bounds);
beginTrafficLeg(a, { x: 900, y: 300 });
beginTrafficLeg(b, { x: 10, y: 300 });
assert(hasTrafficPriority('a', trafficIntent(a, 'a'), 'b', trafficIntent(b, 'b')));
assert(!hasTrafficPriority('b', trafficIntent(b, 'b'), 'a', trafficIntent(a, 'a')));
registerTrafficPose(b, 'b', false, bounds, true);
assert(hasTrafficPriority('b', trafficIntent(b, 'b'), 'a', trafficIntent(a, 'a')));
registerTrafficPose(b, 'b', false, bounds);
const obstacle = (ship) => ({
  id: ship.npcId,
  position: { ...ship.position },
  radius: 30,
  velocity: { x: 0, y: 0 },
  intent: trafficIntent(ship, ship.npcId),
});
// Freeze the encounter decision before the lower-ranked ship accumulates wait time.
assert.equal(priority.yieldsToTraffic(b, obstacle(a), 50), true);
assert.equal(priority.yieldsToTraffic(a, obstacle(b), 50), false);
for (let i = 0; i < 20; i += 1) priority.noteTrafficProgress(b, 0.1, true);
assert.equal(priority.yieldsToTraffic(b, obstacle(a), 50), true, 'encounter remains committed');
assert(hasTrafficPriority('b', trafficIntent(b, 'b'), 'a', trafficIntent(a, 'a')));
const escapeWaypoint = priority.trafficEscapeWaypoint(b, [obstacle(a)], 50);
assert(escapeWaypoint, 'lower priority ship must obtain a safe escape');
assert.deepEqual(escapeWaypoint, priority.trafficEscapeWaypoint(b, [obstacle(a)], 50));
assert(escapeWaypoint.y < b.position.y, 'head-on ship yields to starboard');
const before = { ...b.position };
moveFieldShip(b, { x: 10, y: 300 }, 60, 0.1, [obstacle(a)], 50);
assert(Math.hypot(b.position.x - before.x, b.position.y - before.y) <= 6.001);
assert(b.position.y < before.y, 'escape is integrated, not teleported');
assert(
  !traffic.trafficStepClear(a.position, { x: 170, y: 300 }, 0.1, [obstacle(b)], 50, a),
  'priority must not bypass immediate contact safety'
);
// Equal-priority arrivals need a total order, even when waits differ by fractions
// of a second. Pairwise tolerance comparisons can otherwise produce cycles.
const intent = (waitingSeconds) => ({ priority: 1, movable: true, waitingSeconds });
const ranks = [
  ['a', intent(0)],
  ['b', intent(0.2)],
  ['c', intent(0.4)],
  ['d', intent(0.6)],
];
for (const [id1, first] of ranks) {
  for (const [id2, second] of ranks) {
    for (const [id3, third] of ranks) {
      if (
        hasTrafficPriority(id1, first, id2, second) &&
        hasTrafficPriority(id2, second, id3, third)
      )
        assert(hasTrafficPriority(id1, first, id3, third), 'traffic ranking must be transitive');
    }
  }
}
console.log('PASS deterministic priority, committed starboard escape and immediate contact safety');

const stranded = { position: { x: 300, y: 300 }, headingRadians: 0, speed: 0 };
beginTrafficLeg(stranded, { x: 900, y: 300 });
const solid = { id: 'rock', position: { x: 340, y: 300 }, radius: 35 };
for (let i = 0; i < 40; i += 1) priority.noteTrafficProgress(stranded, 0.1, true);
const departure = priority.trafficEscapeWaypoint(stranded, [solid], 40, {
  left: 0,
  top: 0,
  right: 1000,
  bottom: 600,
});
assert(departure, 'a stalled ship also recovers from solid geometry, not only other ships');
assert.deepEqual(priority.trafficEscapeWaypoint(stranded, [solid], 40), departure);
priority.completeTrafficEscape(stranded);
assert.equal(priority.needsTrafficEscape(stranded), false);

// A geometrically clear escape can still fail at the physical step. It must expire.
const frozen = { position: { x: 300, y: 300 }, headingRadians: 0, speed: 0 };
beginTrafficLeg(frozen, { x: 900, y: 300 });
priority.noteTrafficProgress(frozen, 3.1, true);
const firstEscape = priority.trafficEscapeWaypoint(frozen, [solid], 40);
assert(firstEscape);
priority.noteTrafficProgress(frozen, 2.1, true);
const alternate = priority.trafficEscapeWaypoint(frozen, [solid], 40);
assert(alternate);
assert.notDeepEqual(alternate, firstEscape, 'blocked escape must choose a different safe point');

// A non-rejected step that produces no actual movement must also expire.
const motionless = { position: { x: 300, y: 300 }, headingRadians: 0, speed: 0 };
beginTrafficLeg(motionless, { x: 900, y: 300 });
priority.noteTrafficProgress(motionless, 3.1, true);
const stale = priority.trafficEscapeWaypoint(motionless, [solid], 40);
assert(stale);
for (let frame = 0; frame < 25; frame++) priority.noteTrafficProgress(motionless, 0.1, false);
assert.notDeepEqual(priority.trafficEscapeWaypoint(motionless, [solid], 40), stale);
