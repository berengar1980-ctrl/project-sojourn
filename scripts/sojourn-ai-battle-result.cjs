'use strict';

function battleEvidence(battle) {
  const teams = new Map(battle.roster.map((ship) => [ship.id ?? ship.setup.id, ship.team]));
  const escaped = new Set(battle.fleet.escapedShipIds ?? []);
  const counts = { a: 0, b: 0 };
  const actors = battle.finalActors;
  if (
    !Array.isArray(actors) ||
    actors.length !== teams.size ||
    new Set(actors.map((actor) => actor.id)).size !== teams.size
  )
    throw new Error('Final native actor state is incomplete');
  for (const actor of actors) {
    const team = teams.get(actor.id);
    if (team !== 'a' && team !== 'b') throw new Error('Final actor team is unknown');
    if (actor.hullHp > 0 && !escaped.has(actor.id)) counts[team]++;
  }
  const duels = [...(battle.fleet.duels ?? []), ...(battle.fleet.supporters ?? [])];
  const decisions = duels
    .filter((duel) => duel.winner === 'attacker' || duel.winner === 'defender')
    .map((duel) => ({
      team: teams.get(duel[duel.winner].id),
      reason: duel.outcomeReason ?? null,
    }));
  return { counts, decisions, actors, escaped: [...escaped] };
}

function outcome(evidence) {
  const { counts, decisions } = evidence;
  if (counts.a === 0 && counts.b > 0) return { label: 'win', basis: 'only team b remains active' };
  if (counts.b === 0 && counts.a > 0) return { label: 'loss', basis: 'only team a remains active' };
  if (counts.a === 0 && counts.b === 0)
    return { label: 'inconclusive', basis: 'neither team remains active' };
  if (decisions.length && decisions.every((entry) => entry.team === 'b'))
    return { label: 'win', basis: 'all reported duel winners belong to team b' };
  if (decisions.length && decisions.every((entry) => entry.team === 'a'))
    return { label: 'loss', basis: 'all reported duel winners belong to team a' };
  return { label: 'inconclusive', basis: 'mixed or insufficient native outcome evidence' };
}

function completedBattle(battle, planId) {
  if (!battle?.fleet?.finished || battle.aiPlan?.planId !== planId) return null;
  const { aiPlan } = battle;
  if (typeof aiPlan.battleId !== 'string' || !Number.isFinite(battle.fleet.elapsedSeconds))
    throw new Error('Invalid completed battle identity');
  const evidence = battleEvidence(battle);
  const result = outcome(evidence);
  return {
    battleId: aiPlan.battleId,
    planId,
    seed: battle.seed,
    map: battle.map,
    budget: aiPlan.budget,
    elapsed: battle.fleet.elapsedSeconds,
    outcome: result.label,
    outcomeEvidence: result.basis,
    finalTeamCounts: evidence.counts,
    decisions: evidence.decisions,
    escaped: evidence.escaped,
    finalActors: evidence.actors,
    // Observed only after a completed battle, not disclosed about the next opponent.
    roster: battle.roster.map(({ team, setup }) => ({
      team,
      id: setup.id,
      shipId: setup.shipId,
      weapons: setup.weapons.map((part) => part.id),
      hullHp: setup.hullHp,
      shieldHp: setup.shieldHp,
      power: setup.power,
    })),
  };
}

module.exports = { completedBattle };
