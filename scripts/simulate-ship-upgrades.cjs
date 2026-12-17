'use strict';

// Native 2-vs-1 regression matrix, without changing tactical AI.
// Usage: node scripts/simulate-ship-upgrades.cjs [seeds=1] [map=empty|all] [role=all]
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../tests/ts-module-loader.cjs');
const root = path.resolve(__dirname, '..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { getPlayerShipDefinitions } = load('src/systems/ships/ship-registry.ts');
const { SHIP_COMPONENT_CATALOG } = load('src/data/ships/ship-component-catalog.ts');
const { fitsWeaponHardpoint } = load('src/systems/ships/ship-loadout-service.ts');
const { MINES_PER_SLOT } = load('src/systems/combat/combat-loadout-mounts.ts');
const { duelCombatant } = load('src/ui/start/duel-combatant-setup.ts');
const { createDuelArena, DUEL_MAPS } = load('src/systems/combat/duel-arena-presets.ts');
const { teamFleetStartPositions } = load('src/systems/combat/combat-field-spawns.ts');
const { createParallelNativeDuels } = load('src/systems/combat/parallel-native-duels.ts');

function setup(ship, stage, tier, id, team) {
  const weapons = ship.sprite.hardpoints.weaponMounts.map((mount) => {
    // Same weapon family per mount at every tier. The benchmark includes
    // normal power faults when a full battery exceeds its tier's reactor.
    const options = SHIP_COMPONENT_CATALOG.weapon.filter(
      (part) => part.tier === tier && fitsWeaponHardpoint(ship, mount.slotIndex, part.weapon)
    );
    return (
      options.find((part) => part.weapon.family === 'pulse_laser')?.id ??
      options.find((part) => part.weapon.family === 'front_repeater')?.id ??
      options.find((part) => part.weapon.family === 'railgun')?.id ??
      options[0]?.id ??
      ''
    );
  });
  const draft = {
    shipId: ship.id,
    upgradeStage: stage,
    weapons,
    mines: ['mine-ion-' + tier],
    crewId: '',
    reactorId: 'reactor' + tier,
    engineId: 'engine' + tier,
    shieldId: 'shield' + tier,
    sensorId: 'sensor' + tier,
    tractorId: 'tractor' + tier,
  };
  const combatant = duelCombatant(0, draft, ship);
  if (combatant.armor || combatant.mines.length !== MINES_PER_SLOT) {
    throw new Error(
      'Expected stage-I equipment layout: no armor and ammunition for exactly one mine slot'
    );
  }
  return { id, team, setup: { ...combatant, id, name: id } };
}

function simulate(ship, stage, highTier, map, seed) {
  const lowTier = (stage - 1) * 3 + 1;
  const roster = [
    setup(ship, stage, lowTier, 'low1', 'a'),
    setup(ship, stage, lowTier, 'low2', 'a'),
    setup(ship, stage + 1, highTier, 'high', 'b'),
  ];
  const arena = createDuelArena(map, seed);
  const fleet = createParallelNativeDuels(teamFleetStartPositions(arena, roster), arena, seed);
  const maxSteps = 3750; // 300 simulated seconds
  for (let step = 0; step < maxSteps && !fleet.isFinished(); step++) fleet.advance(0.08);
  const survivors = roster.map(({ id, team }) => {
    const actor = fleet.getActor(id);
    return {
      id,
      team,
      hp: Math.round(actor?.hullHp ?? 0),
      alive: (actor?.hullHp ?? 0) > 0,
      escaped: fleet.hasEscaped(id),
    };
  });
  const alive = (team) => survivors.filter((s) => s.team === team && s.alive && !s.escaped).length;
  const winner =
    alive('a') && !alive('b') ? 'two' : alive('b') && !alive('a') ? 'one' : 'unresolved';
  return {
    role: ship.role,
    stage,
    lowTier,
    highTier,
    map,
    seed,
    winner,
    survivors,
    seconds: Math.round(fleet.getSnapshot().elapsedSeconds),
  };
}

const seeds = Math.max(1, Math.min(100, Number(process.argv[2]) || 1));
const mapChoice = process.argv[3] ?? 'empty';
const maps = mapChoice === 'all' ? DUEL_MAPS.map((m) => m.id) : [mapChoice];
const roles =
  process.argv[4] && process.argv[4] !== 'all'
    ? [process.argv[4]]
    : ['patrol', 'mining', 'salvage', 'freighter'];
function simulateRole(role) {
  const ship = getPlayerShipDefinitions(role)[0];
  if (!ship) throw new Error('Unknown role ' + role);
  for (const stage of [1, 2]) {
    for (const highTier of [stage * 3 + 1, stage * 3 + 3]) {
      for (const map of maps) {
        for (let seed = 0; seed < seeds; seed++) {
          const result = simulate(ship, stage, highTier, map, 900 + seed);
          console.log(JSON.stringify(result));
        }
      }
    }
  }
}
roles.forEach(simulateRole);
