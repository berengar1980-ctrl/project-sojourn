'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const geometry = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/strategic-combat-geometry.ts'
);
const arena = loadStandaloneTypeScriptModule(root, 'src/systems/combat/strategic-combat-arena.ts');
const shipStats = loadStandaloneTypeScriptModule(root, 'src/systems/ships/ship-stats.ts');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
for (const role of ['patrol', 'freighter', 'mining', 'salvage']) {
  const ship = { role, navigation: { cruiseSpeed: 480 }, nominalLengthMeters: 85 };
  assert.equal(
    shipStats.resolveShipLocalCruiseSpeed(ship),
    shipStats.resolveShipCombatMovementStats(ship).combatSpeed,
    role + ' shares unboosted combat and local cruise speed'
  );
}
const setup = (id) => ({
  id,
  name: id,
  shipId: 'patrol-test',
  shieldHp: 70,
  hullHp: 100,
  weapons: [],
  hitChance: 1,
  dodgeChance: 0,
  damageMultiplier: 1,
  criticalChance: 0,
  cycleTimeMultiplier: 1,
});
const attacker = setup('attacker'),
  defender = setup('defender');
const options = {
  width: 1800,
  height: 1200,
  attackerPosition: { x: 600, y: 650 },
  defenderPosition: { x: 1300, y: 650 },
  attackerVelocity: { x: -23, y: 41 },
  defenderVelocity: { x: 12, y: -7 },
  attackerHeadingRadians: 1.4,
  defenderHeadingRadians: -0.7,
};
const prepared = arena.buildCombatArena(attacker, defender, 1234, options);
const first = geometry.createCombatant(attacker, 'attacker', prepared);
const second = geometry.createCombatant(defender, 'defender', prepared);
assert.deepEqual(first.velocity, options.attackerVelocity);
assert.deepEqual(second.velocity, options.defenderVelocity);
assert.equal(first.headingRadians, options.attackerHeadingRadians);
assert.equal(second.headingRadians, options.defenderHeadingRadians);
assert.equal(first.speed, Math.hypot(-23, 41));
const defaults = geometry.createCombatant(attacker, 'attacker', prepared);
assert.deepEqual(defaults.position, options.attackerPosition);
const campaign = read('src/app/game-controller.ts');
assert(campaign.includes('startPlayerMiningCombat(context, id)'));

const campaignArena = read('src/systems/combat/field-combat-arena.ts');
const miningCombatAction = read('src/app/game-controller-mining-combat-action.ts');
const campaignEntry = read('src/app/game-controller-combat.ts');
assert(
  /localMiningCombatArena\s*\(\s*local\.instance\s*,\s*state\.localSpace!\.getShipWorldVelocity\(\)\s*,/.test(
    miningCombatAction
  ),
  'campaign delegates arena setup using full local inertial velocity'
);
assert(
  campaignArena.includes('...instance.asteroids.map(') &&
    campaignEntry.includes('miningFieldCombatArena as localMiningCombatArena'),
  'mining arena preserves moving asteroid bodies'
);
assert(
  miningCombatAction.includes('defenderHeadingRadians: target.headingRadians') &&
    miningCombatAction.includes('patrolCombatTarget(context, id)?.velocity ?? drone?.velocity') &&
    miningCombatAction.includes('defenderVelocity: targetVelocity ?? fallbackVelocity') &&
    miningCombatAction.includes('Math.cos(target.headingRadians) * target.speed'),
  'mining combat also inherits the target ship motion'
);
assert(
  campaignArena.includes('attackerHeadingRadians: instance.ship.headingRadians'),
  'mining arena carries over player heading'
);
const localService = read('src/systems/local-space/local-space-service.ts');
assert(
  localService.includes('getShipWorldVelocity(): WorldPoint'),
  'local-space exposes its authoritative instantaneous world velocity'
);
const salvage = read('src/app/game-controller-salvage.ts');
const salvageCombatEntry = read('src/app/game-controller-salvage-attack.ts');
assert(
  salvageCombatEntry.includes('attackerHeadingRadians: playerShip.headingRadians'),
  'salvage encounters transfer the player heading'
);
assert(
  salvageCombatEntry.includes('defenderHeadingRadians: target.headingRadians') &&
    salvageCombatEntry.includes('defenderVelocity: stationed?.velocity ?? {') &&
    salvageCombatEntry.includes('Math.cos(target.headingRadians) * target.speed'),
  'salvage combat also inherits the target ship motion'
);
assert(
  salvageCombatEntry.includes('attackerVelocity: {'),
  'salvage encounters transfer the player starting velocity'
);
const mining = read('src/app/game-controller-mining.ts');
const npcMining = read('src/systems/npcs/npc-local-mining-service.ts');
const npcSalvage = read('src/systems/npcs/npc-local-salvage-service.ts');
const npcLocalPose = read('src/systems/npcs/npc-local-physical-pose.ts');
for (const localSetup of [mining, salvage]) {
  assert(localSetup.includes('resolveShipCombatMovementStats('));
  assert(localSetup.includes('runtime.stationSkills.piloting'));
  assert(localSetup.includes('approachSpeed: flightPerformance.combatSpeed'));
  assert(localSetup.includes('flightPerformance,'));
}
assert(npcMining.includes('localNpcCruiseSpeed(npc, FLIGHT_SPEED)'));
assert(npcSalvage.includes('localNpcCruiseSpeed(npc, FLIGHT_SPEED)'));
assert(npcLocalPose.includes('resolveShipCombatMovementStats'));
assert(npcLocalPose.includes('ensureNpcInstalledComponents(npc)'));
const combatProfile = read('src/systems/ships/ship-combat-profile.ts');
assert(combatProfile.includes('crewSkillEffects('));
assert(combatProfile.includes('effects.sensors.weaponHitChanceBonus'));
for (const setupFile of [
  'src/app/game-controller-combat.ts',
  'src/systems/combat/npc-combatant-setup.ts',
  'src/ui/start/duel-combatant-setup.ts',
]) {
  assert(read(setupFile).includes('resolveShipCombatProfile('), setupFile);
}
const shared = 'combatEquippedWeapons';
for (const setupFile of [
  'src/ui/start/duel-combatant-setup.ts',
  'src/app/game-controller-combat.ts',
  'src/systems/combat/npc-combatant-setup.ts',
]) {
  const source = read(setupFile);
  assert(source.includes(shared), setupFile + ' uses shared weapon slot mapping');
  assert(source.includes('combatWeaponMounts'), setupFile + ' uses shared mount geometry');
}
const { advanceCombatAsteroids } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/combat/combat-asteroid-motion.ts'
);
const movingRock = {
  id: 'moving-rock',
  kind: 'resource',
  position: { x: 700, y: 600 },
  velocity: { x: 25, y: -10 },
  radius: 40,
  rotation: 0,
};
const movingBlocker = { id: movingRock.id, position: { ...movingRock.position }, radius: 40 };
const otherBlocker = { id: 'other', position: { x: 900, y: 900 }, radius: 50 };
advanceCombatAsteroids(
  { width: 1800, height: 1200, asteroids: [movingRock], obstacles: [movingBlocker, otherBlocker] },
  0.08
);
assert.notDeepEqual(movingRock.position, { x: 700, y: 600 });
assert.deepEqual(movingBlocker.position, movingRock.position, 'moving blocker follows its body');
assert.deepEqual(otherBlocker.position, { x: 900, y: 900 }, 'unrelated blocker is untouched');
const { CombatCamera } = loadStandaloneTypeScriptModule(root, 'src/ui/combat/combat-camera.ts');
const { PvPMapCamera } = loadStandaloneTypeScriptModule(root, 'src/ui/combat/pvp-map-camera.ts');
const nativeCamera = new CombatCamera();
const fieldCamera = new PvPMapCamera(4200, 2600);
nativeCamera.zoomAt(100, 800, 450, 1600, 900);
fieldCamera.zoomAt(100, { x: 800, y: 450 }, 1600, 900);
assert.equal(nativeCamera.zoom, 8);
assert.equal(fieldCamera.getRelativeZoom(), nativeCamera.zoom);
const duel = read('src/ui/start/duel-lobby.ts');
const engagements = read('src/systems/combat/star-map-engagement-service.ts');
assert(duel.includes('createStrategicCombatService('));
const campaignFleet = read('src/systems/combat/career-fleet-encounter.ts');
const dynamic = read('src/systems/combat/dynamic-fleet-combat.ts');
const nativeFleet = read('src/systems/combat/parallel-native-duels.ts');
assert(
  engagements.includes('createCareerFleetEncounter(') &&
    engagements.includes('createNpcFleetEncounter(') &&
    campaignFleet.includes('createDynamicFleetCombat(') &&
    dynamic.includes('createParallelNativeDuels(') &&
    nativeFleet.includes('createStrategicCombatService('),
  'campaign and duel must share the native 1vs1 simulator through FleetCombat'
);
console.log('PASS campaign/duel shared simulator and preserved combat entry motion');

const { resolveShipRuntimeSetup } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/ships/ship-runtime.ts'
);
const { resolveShipCombatProfile } = loadStandaloneTypeScriptModule(
  root,
  'src/systems/ships/ship-combat-profile.ts'
);
const { getShipDefinition, getShipComponent, defaultInstalledShipComponents } =
  loadStandaloneTypeScriptModule(root, 'src/systems/ships/index.ts');
const { createPlayerCombatant } = loadStandaloneTypeScriptModule(
  root,
  'src/app/game-controller-combat.ts'
);
const hull = getShipDefinition('patrol-60m-variant-01');
assert(hull);
const installed = {
  ...defaultInstalledShipComponents(hull),
  tractor: ['tractor1'],
  mine: ['mine-ion-1'],
};
assert(getShipComponent('tractor', 'tractor1'));
assert(getShipComponent('mine', 'mine-ion-1'));
const runtime = resolveShipRuntimeSetup(hull, { installed });
assert.deepEqual(runtime.installed.tractor, installed.tractor);
assert.deepEqual(runtime.installed.mine, installed.mine);
const profile = resolveShipCombatProfile(hull, runtime.installed, runtime.stationSkills);
const player = createPlayerCombatant(hull, { installed });
assert.equal(player.hullHp, runtime.hullMaxHp);
assert.equal(player.shieldHp, runtime.shieldMaxHp);
assert.equal(profile.hullMaxHp, runtime.hullMaxHp);
assert.equal(profile.shieldMaxHp, runtime.shieldMaxHp);
assert.equal(player.tractorRangeMeters, profile.tractorRangeMeters);
assert.deepEqual(player.power, profile.power);
assert.equal(
  player.mines.length,
  2,
  'installed campaign mine rack is not lost by runtime filtering'
);
assert(player.mines.every((mine) => mine.id === 'mine-ion-1'));
const { duelCombatant } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/start/duel-combatant-setup.ts'
);
const mineDraft = { shipId: hull.id, weapons: [], mines: ['mine-ion-1'], crewId: '' };
const duelPlayer = duelCombatant(0, mineDraft, hull);
assert.deepEqual(duelPlayer.mines, player.mines);
