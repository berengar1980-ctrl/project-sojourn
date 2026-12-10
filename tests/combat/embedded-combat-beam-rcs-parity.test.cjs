'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');

const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const native = read('src/ui/combat/fleet-native-combat-renderer.ts');
const beam = read('src/ui/combat/combat-beam-visual.ts');
const thrust = read('src/ui/combat/embedded-combat-thrusters.ts');
const fieldNpcShip = read('src/ui/ships/field-npc-ship-renderer.ts');
const mining = read('src/ui/local-space/local-space-scene-layers.ts');
const salvage = read('src/ui/salvage/salvage-scene-layers.ts');
const miningPlayer = read('src/ui/local-space/local-space-renderer.ts');
const miningEffects = read('src/ui/local-space/mining-effects-renderer.ts');
const salvagePlayer = read('src/ui/salvage/salvage-space-renderer.ts');
const service = read('src/systems/combat/strategic-combat-step.ts');
const bridge = read('src/app/game-controller-field-world-bridge.ts');

assert(
  native.includes('drawCombatBeamVisual('),
  'shared native FleetCombat painter owns beam visuals'
);
assert(beam.includes("beam.family === 'pulse_laser'"));
assert(beam.includes("beam.family === 'railgun'"));
for (const field of [mining, salvage]) {
  assert(!field.includes('drawCombatBeamVisual('));
  assert(!field.includes('this.camera.worldToScreen(beam.origin, width, height)'));
  assert(!field.includes('this.camera.worldToScreen(beam.end, width, height)'));
  assert(!field.includes('beam.weaponIndex % weaponHardpoints.length'));
  assert(field.includes('drawFieldNpcShipBase('));
  assert(field.includes('combatDefender'));
}
assert(fieldNpcShip.includes('drawFieldNpcThrusters('));
assert(fieldNpcShip.includes('drawFieldShipSprite('));
assert(fieldNpcShip.includes('shieldImpacts.draw('));
assert(fieldNpcShip.includes('drawEmbeddedCombatShipTelemetry('));
assert(
  mining.includes('!npc.targetAsteroidId || this.model.combat?.defender.id === npc.id'),
  'a mining beam must stop for an NPC that is now in a duel'
);
assert(miningEffects.includes('model.combat || !model.laserActive'));
assert(miningEffects.includes('if (model.combat) return;'));
assert(thrust.includes('drawPhysicalThrusters('));
const calls = [];
class RecordingEngine {
  drawExhaust(_context, _points, _geometry, intensity, _time, layer, boost) {
    calls.push({ kind: 'exhaust', intensity, layer, boost });
  }
  drawGlow(_context, _points, _geometry, intensity, _time, layer) {
    calls.push({ kind: 'glow', intensity, layer });
  }
}
class RecordingManeuver {
  draw(_context, _points, _geometry, demand, _time, layer) {
    calls.push({ kind: 'rcs', demand, layer });
  }
}
const renderers = loadStandaloneTypeScriptModule(
  root,
  'src/ui/combat/embedded-combat-thrusters.ts',
  {
    'src/ui/ships/ship-engine-effects-renderer.ts': {
      ShipEngineEffectsRenderer: RecordingEngine,
    },
    'src/ui/ships/ship-maneuver-effects-renderer.ts': {
      ShipManeuverEffectsRenderer: RecordingManeuver,
    },
  }
);
const controls = {
  longitudinalThrust: 0.65,
  lateralThrust: -0.4,
  angularThrust: 0.3,
  turnRateRadiansPerSecond: 0.2,
};
const battle = { ...controls, boostActive: false };
const engine = new RecordingEngine();
const rcs = new RecordingManeuver();
for (const layer of ['below', 'above']) {
  renderers.drawEmbeddedCombatThrusters({}, {}, {}, battle, 1, layer);
  const expected = calls.splice(0);
  assert.deepEqual(expected, [
    { kind: 'exhaust', intensity: 0.65, layer, boost: false },
    { kind: 'glow', intensity: 0.65, layer },
    { kind: 'rcs', demand: controls, layer },
  ]);
  renderers.drawFieldPlayerThrusters({}, {}, {}, controls, null, 1, layer, engine, rcs);
  assert.deepEqual(calls.splice(0), expected, 'local player uses identical physical controls');
  renderers.drawFieldNpcThrusters({}, {}, {}, controls, null, 1, layer, engine);
  assert.deepEqual(calls.splice(0), expected, 'local NPC uses identical physical controls');
  renderers.drawFieldNpcThrusters(
    {},
    {},
    {},
    { longitudinalThrust: 0 },
    { ...battle, boostActive: true },
    1,
    layer,
    engine
  );
  assert.deepEqual(calls.splice(0), [
    { kind: 'exhaust', intensity: 0.65, layer, boost: true },
    ...expected.slice(1),
  ]);
}
renderers.drawFieldNpcThrusters({}, {}, {}, { speed: 120 }, null, 1, 'below', engine);
assert.equal(calls[0].intensity, 0, 'unpowered coasting must not invent thrust');
calls.length = 0;
renderers.drawFieldNpcThrusters({}, {}, {}, { longitudinalThrust: -0.5 }, null, 1, 'below', engine);
assert.equal(calls[0].intensity, 0, 'counterthrust does not fire the main engines');
assert.equal(calls[2].demand.longitudinalThrust, -0.5);
// Two hulls on the same canvas must never share a held thrust command.
const sharedContext = {};
const sharedPoints = {};
const renderShip = (ship, time) => {
  renderers.drawFieldNpcThrusters(
    sharedContext,
    sharedPoints,
    {},
    ship,
    null,
    time,
    'below',
    engine
  );
  return calls.splice(0);
};
calls.length = 0;
const powered = { id: 'one', longitudinalThrust: 0.6, angularThrust: 0.5 };
assert.equal(renderShip(powered, 2)[0].intensity, 0.6);
assert.equal(renderShip({ id: 'two' }, 2)[0].intensity, 0);
const held = renderShip({ id: 'one' }, 2.1);
assert.equal(held[0].intensity, 0.6);
assert.equal(held[2].demand.angularThrust, 0.5);
assert.equal(renderShip({ id: 'two' }, 2.1)[2].demand.angularThrust, 0);
assert.equal(renderShip({ id: 'one', longitudinalThrust: -0.5 }, 2.15)[0].intensity, 0);
assert.equal(renderShip({ id: 'one' }, 2.4)[2].demand.angularThrust, 0);
for (const field of [miningPlayer, salvagePlayer]) {
  assert(field.includes('new FleetNativeCombatRenderer(') && field.includes('model.combat,'));
  assert(field.includes('drawFieldPlayerThrusters('));
  assert(field.includes('this.model.combat?.attacker ?? null'));
}
assert(service.includes('moveCombatant('));
assert(bridge.includes('context.engagements.activePlayerCombat()?.getSnapshot()'));
console.log('PASS native PvP combat beam renderer, RCS and boost used in both career maps');
