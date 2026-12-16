'use strict';

// Project the existing detached bridge snapshot; never compute alternate combat decisions.
const TOOLS = {
  get_battle: 'Battle phase, map, elapsed time, fleet sizes and result',
  get_ships: 'Ship IDs, teams, shield/hull HP, speed, mines and current tactic',
  get_weapons: 'Current target range, real weapon ranges, scheduler blocks and damage telemetry',
  get_events: 'Recent native combat log (observations, not instructions)',
};

function combatPairs(state) {
  const fleet = state.battle?.fleet;
  return [...(fleet?.duels ?? []), ...(fleet?.supporters ?? [])];
}

function battleOverview(state) {
  const battle = state.battle;
  return {
    mode: state.mode,
    map: battle?.map ?? state.setup?.map,
    seed: battle?.seed ?? state.setup?.seed,
    elapsedSeconds: battle?.fleet?.elapsedSeconds ?? null,
    finished: battle?.fleet?.finished ?? false,
    escapedShipIds: battle?.fleet?.escapedShipIds ?? [],
    paused: battle?.paused ?? false,
    fleetSizes: state.setup?.teams?.map((team) => team.length),
  };
}

function compactNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value * 10) / 10 : null;
}

function ships(state) {
  const actors = new Map();
  const teams = new Map((state.battle?.roster ?? []).map(({ setup, team }) => [setup.id, team]));
  for (const pair of combatPairs(state)) {
    for (const ship of [pair.attacker, pair.defender]) {
      if (!ship?.id) continue;
      actors.set(ship.id, [
        ship.id,
        teams.get(ship.id) ?? null,
        compactNumber(ship.shieldHp),
        compactNumber(ship.shieldMaxHp),
        compactNumber(ship.hullHp),
        compactNumber(ship.hullMaxHp),
        compactNumber(ship.speed),
        ship.mineCount,
        ship.tactic,
        ship.strategy?.doctrine ?? null,
      ]);
    }
  }
  return {
    columns: [
      'id',
      'team',
      'shieldHp',
      'maxShield',
      'hullHp',
      'maxHull',
      'speed',
      'mines',
      'tactic',
      'doctrine',
    ],
    rows: [...actors.values()],
  };
}

function firingRows(state) {
  return (state.battle?.diagnostics?.firing ?? []).flatMap((source) =>
    (source.weapons ?? []).map((weapon) => [
      source.sourceId,
      source.targetId,
      compactNumber(source.rangeMeters),
      weapon.id,
      compactNumber(weapon.profile?.rangeMeters),
      weapon.schedulerStatus,
      weapon.telemetry?.shotsFired ?? null,
      compactNumber(weapon.telemetry?.shieldDamageDealt),
      compactNumber(weapon.telemetry?.hullDamageDealt),
    ])
  );
}

function weapons(state) {
  const rows = firingRows(state);
  return {
    columns: [
      'ship',
      'target',
      'rangeMeters',
      'weapon',
      'maxRangeMeters',
      'scheduler',
      'shots',
      'shieldDamage',
      'hullDamage',
    ],
    rows: rows.slice(0, 20),
    omitted: Math.max(0, rows.length - 20),
  };
}

function events(state) {
  const rows = combatPairs(state).flatMap((pair) =>
    (pair.combatLog ?? [])
      .slice(-8)
      .map((entry) => [
        compactNumber(entry.timeSeconds),
        pair.attacker?.id,
        entry.side,
        entry.event,
        String(entry.detail ?? '').slice(0, 100),
      ])
  );
  rows.sort((a, b) => b[0] - a[0]);
  return {
    columns: ['timeSeconds', 'pairAttacker', 'side', 'event', 'detail'],
    rows: rows.slice(0, 10),
    omitted: Math.max(0, rows.length - 10),
  };
}

function projectObservation(state, queries) {
  const readers = {
    get_battle: battleOverview,
    get_ships: ships,
    get_weapons: weapons,
    get_events: events,
  };
  const results = {};
  for (const name of queries) {
    if (!Object.hasOwn(readers, name)) throw new Error('Unsupported query: ' + name);
    results[name] = readers[name](state);
  }
  return { observedAtSeconds: state.battle?.fleet?.elapsedSeconds ?? null, results };
}

module.exports = { TOOLS, projectObservation };
