import { hasCrossingBattery } from './combat-tactical-maneuvers';
import type {
  MutableCombatant,
  CombatStrategyPlan,
  StrategicCombatSide,
} from './strategic-combat-types';

import {
  scoreWeaponPosture,
  projectedPostureDamage,
  projectedBatterySequence,
  weaponGroup,
  type WeaponPostureGroup,
} from './combat-weapon-posture-score';
import { clearCombatRoute } from './combat-maneuver-state';

const PERIOD = 8;
const SWITCH_MARGIN = 0.16;

type ScoredPlan = CombatStrategyPlan & {
  readonly supportScore?: number;
  readonly orientationBonus?: number;
};

function directional(plan: CombatStrategyPlan): boolean {
  return plan.focus === 'forward' || plan.focus === 'broadside';
}

function activeHostileTractor(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  elapsed: number
): boolean {
  const reach = enemy.setup.tractorRangeMeters ?? 0;
  if (reach <= 0 || enemy.shieldHp > 0 || enemy.subsystems.tractor <= 0) return false;
  if ((ship.tractorThreatenedUntil ?? -1) <= elapsed) return false;
  const dx = ship.position.x - enemy.position.x;
  const dy = ship.position.y - enemy.position.y;
  return Math.hypot(dx, dy) <= reach * 1.1;
}

/** Disable the highest immediate threat before trying to destroy the hull. */
export function targetSubsystem(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  elapsed = 0
): 'hull' | 'tractor' | 'engine' {
  if (enemy.subsystems.engine > 0) {
    const relative = Math.hypot(
      (enemy.velocity?.x ?? 0) - (ship.velocity?.x ?? 0),
      (enemy.velocity?.y ?? 0) - (ship.velocity?.y ?? 0)
    );
    if (enemy.tactic === 'flee' || (ship.tactic === 'flee' && relative > 35)) return 'engine';
  }
  if (activeHostileTractor(ship, enemy, elapsed)) return 'tractor';
  return 'hull';
}

function scoreWeaponGroup(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  group: WeaponPostureGroup,
  enemyRange: number,
  currentRange: number,
  speedRatio: number,
  turnRatio: number,
  targetSubsystemChoice: 'hull' | 'engine' | 'tractor'
): ScoredPlan | null {
  const usable = scoreWeaponPosture(ship, enemy, group);
  if (!usable) return null;
  const range = usable.effectiveRange;
  const maintainRange = range > enemyRange && speedRatio >= 1.02;
  const effectiveRange = ship.setup.id?.startsWith('security-drone:')
    ? range * 0.85
    : Math.max(180, range);
  const travelPenalty = Math.max(0.55, 1 - Math.abs(currentRange - effectiveRange) / 6000);
  const relativeMobility = Math.min(1.3, Math.max(0.7, speedRatio));
  const turnFactor = group.focus === 'turret' ? 1 : Math.min(1.2, Math.max(0.75, turnRatio));
  const readiness = 1 / (1 + Math.min(12, usable.turnSeconds) * 0.06);
  const commonFactor = travelPenalty * relativeMobility * (maintainRange ? 1.2 : 1);
  const orientationFactor = turnFactor * readiness;
  const supportScore = usable.supportFirepower * commonFactor;
  return {
    kind:
      group.focus === 'forward'
        ? 'frontal'
        : group.focus === 'broadside'
          ? 'broadside'
          : 'skirmish',
    focus: group.focus,
    ...(group.facing ? { broadsideFacing: group.facing } : {}),
    targetSubsystem: targetSubsystemChoice,
    desiredRange: effectiveRange,
    score: usable.firepower * commonFactor * orientationFactor,
    supportScore,
    orientationBonus: supportScore * (1 - orientationFactor),
    reason: 'Nutzbare Waffenwirkung, Schusswinkel, Reichweite und Ausrichtungszeit abwägen',
  };
}

function canUseTractorLock(ship: MutableCombatant, enemy: MutableCombatant): boolean {
  return (
    ship.subsystems.tractor > 0 &&
    (ship.setup.tractorRangeMeters ?? 0) > 0 &&
    enemy.shieldHp <= 0 &&
    enemy.tactic === 'flee'
  );
}

function adjustDirectionalScores(plans: ScoredPlan[]): void {
  // Compare fixed firing directions without charging the common turret battery
  // for a bow turn. A pure turret versus fixed-gun doctrine keeps its own range value.
  if (plans.filter(directional).length > 1) {
    for (let index = 0; index < plans.length; index += 1) {
      const plan = plans[index]!;
      if (directional(plan))
        plans[index] = { ...plan, score: plan.score + (plan.orientationBonus ?? 0) };
    }
  }
}

function candidatePlans(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  elapsed: number
): ScoredPlan[] {
  const enemyRange = Math.max(
    0,
    ...enemy.setup.weapons.flatMap((component) =>
      component.weapon ? [component.weapon.rangeMeters] : []
    )
  );
  const currentRange = Math.hypot(
    ship.position.x - enemy.position.x,
    ship.position.y - enemy.position.y
  );
  const targetSubsystemChoice = targetSubsystem(ship, enemy, elapsed);
  const speedRatio =
    ship.subsystems.engine > 0
      ? (ship.setup.combatSpeed ?? 120) /
        Math.max(65, enemy.subsystems.engine > 0 ? (enemy.setup.combatSpeed ?? 120) : 1)
      : 0.35;
  const turnRatio =
    (ship.setup.turnRateRadiansPerSecond ?? 1) /
    Math.max(0.4, enemy.setup.turnRateRadiansPerSecond ?? 1);
  const plans: ScoredPlan[] = [];
  const groups: readonly WeaponPostureGroup[] = [
    { focus: 'forward' },
    { focus: 'broadside', facing: 'port' },
    { focus: 'broadside', facing: 'starboard' },
    { focus: 'turret' },
  ];
  for (const group of groups) {
    const plan = scoreWeaponGroup(
      ship,
      enemy,
      group,
      enemyRange,
      currentRange,
      speedRatio,
      turnRatio,
      targetSubsystemChoice
    );
    if (plan) plans.push(plan);
  }
  adjustDirectionalScores(plans);
  if (canUseTractorLock(ship, enemy)) {
    plans.push({
      kind: 'tractor_lock',
      focus: 'turret',
      targetSubsystem: targetSubsystemChoice,
      desiredRange: Math.max(160, (ship.setup.tractorRangeMeters ?? 0) * 0.7),
      score: Math.max(1, ...plans.map((plan) => plan.score)) * 1.4,
      reason: 'Flucht mit intaktem Traktorstrahl unterbinden',
    });
  }
  if (ship.mineStock.length && ship.subsystems.engine > 0) {
    plans.push({
      kind: 'minefield',
      focus: 'mine',
      targetSubsystem: targetSubsystemChoice,
      desiredRange: 460,
      score:
        (ship.hullHp / ship.hullMaxHp < 0.55 ? 1.4 : 0.6) *
        Math.max(1, ...plans.map((plan) => plan.score)),
      reason: 'Minen als Rückzugs- und Distanzkontrolle einsetzen',
    });
  }
  if (!plans.length) {
    plans.push({
      kind: 'approach',
      focus: 'turret',
      targetSubsystem: targetSubsystemChoice,
      desiredRange: 300,
      score: 1,
      reason: 'Waffenposition suchen',
    });
  }
  // A disabled opponent cannot sustain a chase: close to the optimal weapon envelope
  // rather than endlessly kiting at the far edge of the nominal range.
  if (enemy.subsystems.engine <= 0 && ship.subsystems.engine > 0) {
    return plans.map((plan) => ({
      ...plan,
      desiredRange: Math.min(plan.desiredRange, Math.max(180, plan.desiredRange * 0.75)),
      reason: plan.reason + ' · Gegner ohne Hauptantrieb',
    }));
  }
  return plans;
}

function selectStablePlan(
  previous: CombatStrategyPlan | null,
  options: readonly ScoredPlan[],
  phaseChanged: boolean
): CombatStrategyPlan {
  const best = options[0]!;
  const equivalent = options.find(
    (option) =>
      option.kind === previous?.kind && option.broadsideFacing === previous?.broadsideFacing
  );
  const shared =
    equivalent && directional(equivalent) && directional(best)
      ? Math.min(equivalent.supportScore ?? 0, best.supportScore ?? 0)
      : 0;
  const selected =
    !phaseChanged &&
    equivalent &&
    equivalent.score - shared >= (best.score - shared) * (1 - SWITCH_MARGIN)
      ? { ...equivalent, reason: previous!.reason }
      : best;
  const samePosture =
    previous?.kind === selected.kind &&
    previous.focus === selected.focus &&
    previous.broadsideFacing === selected.broadsideFacing;
  // Reconsidering the same posture must not restart a partially completed turn.
  const { supportScore: _support, orientationBonus: _bonus, ...plan } = selected;
  return samePosture && previous.phase ? { ...plan, phase: previous.phase } : plan;
}

function damageLayerChanged(ship: MutableCombatant, enemy: MutableCombatant): boolean {
  const planned = ship.strategy?.targetShielded;
  const shielded = enemy.shieldHp > 0;
  return planned !== undefined && planned !== shielded;
}

function preferredWeaponsStalled(ship: MutableCombatant, elapsed: number): boolean {
  const plan = ship.strategy;
  if (!plan || !directional(plan) || plan.postureSince === undefined) return false;
  const slots = ship.setup.weapons.flatMap((component, index) => {
    const group = weaponGroup(ship, index);
    if (group?.focus !== plan.focus || group.facing !== plan.broadsideFacing) return [];
    return [
      { index, cycle: (component.weapon?.cooldownSeconds ?? 0) * ship.setup.cycleTimeMultiplier },
    ];
  });
  if (!slots.length) return false;
  const wait = Math.max(12, ...slots.map((slot) => slot.cycle + 4));
  const latest = Math.max(
    plan.postureSince,
    ...slots.map((slot) => ship.weaponTelemetry?.[slot.index]?.lastFiredAt ?? -1)
  );
  return elapsed - latest >= wait;
}

function applySelectedPlan(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  options: readonly ScoredPlan[],
  elapsed: number,
  phaseChanged: boolean
): void {
  const previous = ship.strategy;
  const selected = selectStablePlan(previous, options, phaseChanged);
  const changed =
    !previous ||
    previous.kind !== selected.kind ||
    previous.focus !== selected.focus ||
    previous.broadsideFacing !== selected.broadsideFacing;
  const stalled = preferredWeaponsStalled(ship, elapsed);
  if (changed || phaseChanged || stalled) {
    clearCombatRoute(ship);
    delete ship.flightPass;
    delete ship.regularManeuver;
    delete ship.lastPlanPhaseChangeAt;
  }
  const { phase: _phase, ...fresh } = selected;
  ship.strategy = {
    ...(changed || phaseChanged || stalled ? fresh : selected),
    targetShielded: enemy.shieldHp > 0,
    postureSince:
      changed || phaseChanged || stalled ? elapsed : (previous?.postureSince ?? elapsed),
  };
}

/** Short tactical review, independent of the eight-second strategic clock. */
function reviewLoadedBattery(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  elapsed: number
): void {
  const current = ship.strategy;
  if (!current || !directional(current) || ship.ramApproach || ship.tactic === 'flee') return;
  if (elapsed < (ship.nextWeaponReviewAt ?? 0) || elapsed - (current.postureSince ?? 0) < 2) return;
  ship.nextWeaponReviewAt = elapsed + 2;
  const currentGroup: WeaponPostureGroup = {
    focus: current.focus === 'forward' ? 'forward' : 'broadside',
    ...(current.broadsideFacing ? { facing: current.broadsideFacing } : {}),
  };
  const horizon = 4;
  const currentDamage = projectedPostureDamage(ship, enemy, currentGroup, horizon);
  const options = candidatePlans(ship, enemy, elapsed).filter(directional);
  const groups = options.map((plan): WeaponPostureGroup => ({
    focus: plan.focus === 'forward' ? 'forward' : 'broadside',
    ...(plan.broadsideFacing ? { facing: plan.broadsideFacing } : {}),
  }));
  if (groups.length < 2) return;
  const ranked = options
    .map((plan, index) => {
      const group = groups[index]!;
      return {
        plan,
        damage: projectedPostureDamage(ship, enemy, group, horizon),
        sequence: projectedBatterySequence(ship, enemy, group, groups),
      };
    })
    .sort((a, b) => b.damage + b.sequence * 0.25 - (a.damage + a.sequence * 0.25));
  const best = ranked[0];
  const currentSequence = projectedBatterySequence(ship, enemy, currentGroup, groups);
  if (!best || best.damage <= 0) return;
  if (best.damage + best.sequence * 0.25 <= (currentDamage + currentSequence * 0.25) * 1.25) return;
  if (best.plan.kind === current.kind && best.plan.broadsideFacing === current.broadsideFacing)
    return;
  applySelectedPlan(
    ship,
    enemy,
    [{ ...best.plan, reason: 'Schussbereite Batterie nach Drehzeit und Ladezeit wählen' }],
    elapsed,
    true
  );
}

function reviewProgress(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  elapsed: number,
  mixed: boolean
) {
  const enemyHp = enemy.shieldHp + enemy.hullHp;
  // Observe real hits between strategic reviews. Small hits accumulate before resetting the clock.
  if (ship.lastEnemyHpObserved === undefined || enemyHp < ship.lastEnemyHpObserved - 1) {
    ship.lastProgressAt = elapsed;
    ship.lastEnemyHpObserved = enemyHp;
    delete ship.stalledPlanKind;
    delete ship.stalledPlanFacing;
  }
  if (!mixed) ship.lastEnemyHpObserved = enemyHp;
  if (!ship.strategy || elapsed - (ship.lastProgressAt ?? elapsed) < (mixed ? 12 : 3 * PERIOD))
    return;
  if (mixed) {
    // Limit the recovery flank to six seconds. If it cannot restore fire,
    // release the lateral order and let the normal attack planner take over.
    if (elapsed - (ship.lastProgressAt ?? elapsed) >= 18) {
      delete ship.stalledPlanKind;
      delete ship.stalledPlanFacing;
      return;
    }
    if (ship.stalledPlanKind) return;
    delete ship.flightPass;
    delete ship.regularManeuver;
  }
  ship.stalledPlanKind = ship.strategy.kind;
  ship.stalledPlanFacing = ship.strategy.broadsideFacing;
}

function trackBatteryProgress(ship: MutableCombatant, enemy: MutableCombatant, elapsed: number) {
  if (ship.tactic === 'flee' || ship.tactic === 'minefield' || !hasCrossingBattery(ship)) return;
  reviewProgress(ship, enemy, elapsed, true);
}

/** Strategic reviews and bounded battery reviews own weapon posture. */
export function reviewCombatStrategy(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  _side: StrategicCombatSide,
  elapsed: number
): void {
  const phaseChanged = damageLayerChanged(ship, enemy);
  if (ship.hullHp <= 0) return;
  trackBatteryProgress(ship, enemy, elapsed);
  if (!phaseChanged && elapsed + 0.00001 < ship.nextStrategyReviewAt) {
    reviewLoadedBattery(ship, enemy, elapsed);
    return;
  }
  if (phaseChanged) {
    ship.nextStrategyReviewAt = elapsed;
    ship.lastProgressAt = elapsed;
    delete ship.stalledPlanKind;
    delete ship.stalledPlanFacing;
  }
  // The first planning side is selected per fight. Keep each ship's own
  // eight-second cadence, without using attacker/defender as the fixed offset.
  ship.nextStrategyReviewAt +=
    (Math.floor((elapsed - ship.nextStrategyReviewAt) / PERIOD) + 1) * PERIOD;
  if (ship.tactic === 'flee') {
    ship.strategy = {
      kind: 'escape',
      focus: 'turret',
      desiredRange: 1000,
      score: 999,
      reason: 'Flucht befohlen oder notwendig',
    };
    return;
  }

  // A selected minefield tactic is an instruction, not a low-scoring weapon plan.
  // Keep deploying while there is stock and an operational main engine.
  if (ship.tactic === 'minefield' && ship.mineStock.length > 0 && ship.subsystems.engine > 0) {
    ship.strategy = {
      kind: 'minefield',
      focus: 'mine',
      desiredRange: 460,
      score: 999,
      reason: 'Angewiesene Minentaktik ausführen',
    };
    return;
  }
  if (!hasCrossingBattery(ship)) reviewProgress(ship, enemy, elapsed, false);
  const candidates = candidatePlans(ship, enemy, elapsed);
  const stalled = candidates.find(
    (option) =>
      option.kind === ship.stalledPlanKind && option.broadsideFacing === ship.stalledPlanFacing
  );
  const alternative = candidates
    .filter((option) => option !== stalled)
    .reduce((highest, option) => Math.max(highest, option.score), 0);
  // Never abandon a dominant hardpoint group for a drastically weaker angle
  // merely because a well-armoured enemy took little damage recently.
  const viableFallback = stalled && alternative >= stalled.score * 0.7;
  const options = candidates
    .map((option) =>
      viableFallback && option === stalled
        ? {
            ...option,
            score: option.score * 0.7,
            reason: 'Vergleichbar wirksame Waffenposition als Ausweichplan',
          }
        : option
    )
    .sort((a, b) => b.score - a.score);
  applySelectedPlan(ship, enemy, options, elapsed, phaseChanged);
  // Combat commitment owns fight/flee; the planner only selects combat posture.
  if (!ship.combatTacticLocked) {
    ship.tactic =
      ship.strategy?.kind === 'minefield'
        ? 'minefield'
        : ship.strategy?.kind === 'skirmish'
          ? 'kite'
          : 'fight';
  }
}
