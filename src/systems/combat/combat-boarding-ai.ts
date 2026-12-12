import { isUncrewedDrone } from '../../core/security-drone';
import type {
  MutableCombatant,
  StrategicCombatArenaOptions,
  StrategicCombatRuntime,
  StrategicCombatSide,
} from './strategic-combat-types';
import { clamp, distance } from './strategic-combat-geometry';
import { runtimeEnemy, runtimeCombatant } from './strategic-combat-runtime';
import { boardingVictoryChance } from './combat-boarding-crew';
import { estimatedVictoryChance, escapeViability } from './combat-commitment';
import { hostileArcDamage } from './combat-maneuver-utility';
import { projectedPostureDamage } from './combat-weapon-posture-score';
import { directionalHullDamage } from './strategic-combat-damage';
import { grappleChance } from './combat-grapple-service';
import { grappleReelRate } from './combat-grapple-physics';
import { shipContact } from './combat-ship-contact-geometry';
import { hasClearTractorPath } from './combat-tractor-pulse';
import { missingRepairPoints, repairCost } from '../ships/ship-operating-costs';
import { usefulRamAttempt } from './combat-ram-opportunity';
import {
  BOARDING_APPROACH_TIMEOUT,
  BOARDING_FIRE_RANGE,
  BOARDING_PREP_RANGE,
  boardingApproachSeconds,
  preferredBoardingRange,
  setBoardingApproach,
} from './combat-boarding-approach';

function hullDamage(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  seconds: number
): number {
  const damage =
    Math.max(
      projectedPostureDamage(ship, enemy, { focus: 'forward' }, seconds, arena),
      projectedPostureDamage(ship, enemy, { focus: 'broadside', facing: 'port' }, seconds, arena),
      projectedPostureDamage(
        ship,
        enemy,
        { focus: 'broadside', facing: 'starboard' },
        seconds,
        arena
      )
    ) + projectedPostureDamage(ship, enemy, { focus: 'turret' }, seconds, arena);
  return enemy.shieldHp > 0
    ? Math.max(0, damage - enemy.shieldHp)
    : directionalHullDamage(enemy, damage, ship.position);
}

/** Cheap gates precede the bounded weapon forecasts. Manual hook commands are unaffected. */
function eligible(ship: MutableCombatant, enemy: MutableCombatant): boolean {
  return (
    !!ship.setup.aiControlled &&
    ship.tactic !== 'flee' &&
    ship.powerFault !== 'total' &&
    ship.hullHp > 0 &&
    enemy.hullHp > 0 &&
    enemy.shieldHp <= 0 &&
    !ship.ramApproach &&
    !isUncrewedDrone(ship.setup.id, ship.setup.shipId) &&
    !isUncrewedDrone(enemy.setup.id, enemy.setup.shipId) &&
    distance(ship.position, enemy.position) <= BOARDING_PREP_RANGE
  );
}

export interface BoardingOpportunity {
  readonly action: 'approach' | 'fire';
  readonly score: number;
  readonly hookChance: number;
  readonly crewChance: number;
  readonly spaceChance: number;
}

function projectedCouplingDamage(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  arena: StrategicCombatArenaOptions
): number {
  const contact = shipContact(ship, enemy);
  const relativeSpeed = Math.hypot(
    ship.velocity.x - enemy.velocity.x,
    ship.velocity.y - enemy.velocity.y
  );
  const couplingSeconds = clamp(
    1.5 +
      Math.max(0, contact.distance - contact.required) / grappleReelRate(ship, enemy) +
      relativeSpeed / 80,
    2,
    12
  );
  return Math.max(
    hostileArcDamage(enemy, ship, arena, couplingSeconds) - ship.shieldHp,
    hullDamage(enemy, ship, arena, couplingSeconds) * 0.65,
    0
  );
}

function repairExposure(ship: MutableCombatant, hostile: number) {
  const budget = ship.setup.boardingRepairBudget;
  const currentRepair = repairCost(missingRepairPoints(ship.hullHp, ship.hullMaxHp), true);
  const missing = missingRepairPoints(ship.hullHp - hostile, ship.hullMaxHp);
  const projectedRepair = repairCost(missing, true);
  const shortfall = Math.max(0, projectedRepair - (budget ?? projectedRepair));
  return {
    budget,
    currentRepair,
    affordable: budget === undefined || budget >= projectedRepair,
    pressure: clamp(shortfall / Math.max(1, projectedRepair), 0, 1),
  };
}

function shouldWaitForWeapons(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  hookChance: number,
  repair: ReturnType<typeof repairExposure>
): boolean {
  const nextSalvo = hullDamage(ship, enemy, arena, 3);
  const incoming = Math.max(0, hostileArcDamage(enemy, ship, arena, 3) - ship.shieldHp);
  if (nextSalvo >= enemy.hullHp * 0.85 && incoming < ship.hullHp * 0.25) return true;
  const nextHook = grappleChance(Math.max(1, enemy.hullHp - nextSalvo), enemy.hullMaxHp);
  const waitingCost = repair.currentRepair + repairCost(incoming, true);
  const canWait = repair.budget === undefined || repair.budget >= waitingCost;
  return nextHook - hookChance >= 0.045 && incoming < ship.hullHp * 0.12 && canWait;
}

/** Approach only when closing safely is better than spending the sole hook from afar. */
function boardingAction(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  repair: ReturnType<typeof repairExposure>
): BoardingOpportunity['action'] | null {
  const range = distance(ship.position, enemy.position);
  if (range > preferredBoardingRange(ship, enemy) + 80) {
    const seconds = boardingApproachSeconds(ship, enemy);
    if (seconds <= BOARDING_APPROACH_TIMEOUT) {
      const damage = Math.max(
        hostileArcDamage(enemy, ship, arena, seconds) - ship.shieldHp,
        hullDamage(enemy, ship, arena, seconds) * 0.65,
        0
      );
      const cost = repair.currentRepair + repairCost(damage, true);
      const affordable = repair.budget === undefined || repair.budget >= cost || damage <= 0;
      if (damage < ship.hullHp * 0.12 && affordable) return 'approach';
    }
  }
  return range <= BOARDING_FIRE_RANGE ? 'fire' : null;
}

export function evaluateBoardingOpportunity(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  additionalHostiles = 0
): BoardingOpportunity | null {
  if (!eligible(ship, enemy) || additionalHostiles > 0) return null;
  const risk = clamp(ship.setup.boardingRiskTolerance ?? 0.5, 0, 1);
  const crewChance = boardingVictoryChance(ship.setup, enemy.setup);
  if (crewChance < 0.6 - risk * 0.06 || usefulRamAttempt(ship, enemy)) return null;
  if (!hasClearTractorPath(ship.position, enemy.position, arena)) return null;
  const spaceChance = estimatedVictoryChance(ship, enemy);
  const hookChance = grappleChance(enemy.hullHp, enemy.hullMaxHp);
  const hostile = projectedCouplingDamage(ship, enemy, arena);
  if (hostile >= ship.hullHp * 0.55) return null;
  const repair = repairExposure(ship, hostile);
  if (shouldWaitForWeapons(ship, enemy, arena, hookChance, repair)) return null;
  const ownRatio = ship.hullHp / Math.max(1, ship.hullMaxHp);
  const targetRatio = enemy.hullHp / Math.max(1, enemy.hullMaxHp);
  const survival = clamp(1 - hostile / Math.max(1, ship.hullHp), 0, 1);
  const urgency = (1 - ownRatio) * 0.18 + repair.pressure * 0.13;
  const incoming = Math.max(0, hostileArcDamage(enemy, ship, arena, 3) - ship.shieldHp);
  if (spaceChance >= 0.72 && incoming < ship.hullHp * 0.2 && repair.pressure < 0.5) return null;
  if (!repair.affordable && spaceChance < 0.45) {
    if (escapeViability(ship, enemy, arena) > 0.65) return null;
  }
  if (targetRatio > 0.65 && urgency < 0.14) return null;
  const score = hookChance * crewChance * survival + urgency - spaceChance * 0.48 - 0.03;
  if (score < 0.075 - risk * 0.05) return null;
  const action = boardingAction(ship, enemy, arena, repair);
  return action ? { action, score, hookChance, crewChance, spaceChance } : null;
}

function reviewBoardingSide(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide,
  additionalHostiles: number
): BoardingOpportunity | null {
  const ship = runtimeCombatant(runtime, side);
  const enemy = runtimeEnemy(runtime, side);
  const elapsed = runtime.elapsedSeconds;
  if (runtime.grappleUsed[side] || !eligible(ship, enemy) || additionalHostiles > 0) {
    setBoardingApproach(ship, null, elapsed);
    return null;
  }
  if (elapsed < (ship.nextBoardingReviewAt ?? 0)) return null;
  ship.nextBoardingReviewAt = elapsed + 2;
  const opportunity = evaluateBoardingOpportunity(ship, enemy, runtime.arena, additionalHostiles);
  if (opportunity?.action === 'approach') {
    const started = ship.boardingApproach?.startedAt ?? elapsed;
    if (elapsed - started >= BOARDING_APPROACH_TIMEOUT) {
      setBoardingApproach(ship, null, elapsed);
      ship.nextBoardingReviewAt = elapsed + 6;
    } else {
      setBoardingApproach(ship, enemy.setup.id, elapsed);
    }
    return null;
  }
  setBoardingApproach(ship, null, elapsed);
  return opportunity;
}

export function maybeAttemptBoarding(
  runtime: StrategicCombatRuntime,
  attempt: (side: StrategicCombatSide) => boolean,
  sides: readonly StrategicCombatSide[] = ['attacker', 'defender'],
  additionalHostiles?: (shipId: string, targetId: string) => number
): void {
  if (runtime.grapple || runtime.winner) return;
  const candidates: { side: StrategicCombatSide; opportunity: BoardingOpportunity }[] = [];
  for (const side of sides) {
    const ship = runtimeCombatant(runtime, side);
    const enemy = runtimeEnemy(runtime, side);
    const opportunity = reviewBoardingSide(
      runtime,
      side,
      additionalHostiles?.(ship.setup.id, enemy.setup.id) ?? 0
    );
    if (opportunity) candidates.push({ side, opportunity });
  }
  candidates.sort((a, b) => b.opportunity.score - a.opportunity.score);
  for (const { side, opportunity } of candidates) {
    if (!attempt(side)) continue;
    runtime.combatLog.push({
      timeSeconds: Number(runtime.elapsedSeconds.toFixed(2)),
      side,
      event: 'plan',
      detail:
        'ENTERENTSCHEIDUNG · Crew ' +
        Math.round(opportunity.crewChance * 100) +
        '% · Haken ' +
        Math.round(opportunity.hookChance * 100) +
        '% · Raumkampf ' +
        Math.round(opportunity.spaceChance * 100) +
        '%',
    });
    break;
  }
}
