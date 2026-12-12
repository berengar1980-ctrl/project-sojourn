import type { MutableCombatant } from './strategic-combat-types';
import { estimateRamExchange } from './combat-ram-risk';
import { projectedPostureDamage } from './combat-weapon-posture-score';

function committedCharge(attacker: MutableCombatant, defender: MutableCombatant): boolean {
  return attacker.ramApproach?.phase === 'impact' && defender.hullHp > 0;
}

function armedRamWorthwhile(
  attacker: MutableCombatant,
  defender: MutableCombatant,
  range: number,
  ownCost: number,
  enemyCost: number,
  confidence: number
): boolean {
  if (!attacker.setup.weapons?.some((part) => part.weapon)) return true;
  if (attacker.tactic === 'minefield' || attacker.strategy?.kind === 'tractor_lock') return false;
  const aggression = Math.max(0, Math.min(1, (attacker.setup.aiAggression ?? 50) / 100));
  if (range > 450 + 200 * confidence || ownCost >= attacker.hullHp * (0.05 + 0.1 * confidence))
    return false;
  // Compare a projected impact with the strongest available directional salvo
  // plus turret support over the time required to close and line up.
  const horizon = Math.min(8, Math.max(3, range / Math.max(65, attacker.setup.combatSpeed ?? 120)));
  const weaponDamage =
    Math.max(
      projectedPostureDamage(attacker, defender, { focus: 'forward' }, horizon),
      projectedPostureDamage(attacker, defender, { focus: 'broadside', facing: 'port' }, horizon),
      projectedPostureDamage(
        attacker,
        defender,
        { focus: 'broadside', facing: 'starboard' },
        horizon
      )
    ) + projectedPostureDamage(attacker, defender, { focus: 'turret' }, horizon);
  const finish = enemyCost >= defender.hullHp && defender.shieldHp <= 0;
  const shieldValue = Math.min(defender.shieldHp, enemyCost * 0.2);
  const impactValue = enemyCost + shieldValue - ownCost * (2 - aggression);
  const margin = attacker.flightPass ? 1.8 : 1.15 - aggression * confidence * 0.35;
  return (
    impactValue > Math.max(8, weaponDamage * margin * (finish ? 0.65 : 1)) &&
    enemyCost > ownCost * 1.5
  );
}

function ramEligible(attacker: MutableCombatant, defender: MutableCombatant): boolean {
  return (
    attacker.setup.aiControlled !== false &&
    attacker.tactic !== 'flee' &&
    (attacker.ramCooldownSeconds ?? 0) <= 0 &&
    defender.hullHp > 0 &&
    attacker.subsystems.engine > 0
  );
}

/** Deliberate ram doctrine: reinforced bows justify higher but still bounded risk. */
export function usefulRamAttempt(attacker: MutableCombatant, defender: MutableCombatant): boolean {
  // Campaign players use the same autonomous steering but intentionally omit
  // aiControlled to keep their chosen fight/flee tactic authoritative.
  if (!ramEligible(attacker, defender)) return false;
  // Even all-around plating protects the bow, but less than focused bow armor.
  const bowArmor = Math.max(0, attacker.setup?.armor?.front ?? 0);
  const confidence = Math.min(1, bowArmor / 0.15);
  if (attacker.hullHp < attacker.hullMaxHp * (0.65 - 0.1 * confidence)) return false;
  // A committed charge is not a new risk decision on every physics tick.
  // Damage, explicit retreat and unavailable propulsion still override it.
  if (committedCharge(attacker, defender)) return true;
  if (attacker.shieldMaxHp <= 0) return false;
  // Armored bows can deliberately ram while shields are empty; compare the
  // expected collision cost instead of demanding a fixed shield reserve.
  if (confidence < 0.5 && attacker.shieldHp < attacker.shieldMaxHp * 0.3) return false;
  const range = Math.hypot(
    attacker.position.x - defender.position.x,
    attacker.position.y - defender.position.y
  );
  // Keep the entire deliberate approach, including a failed impact's
  // realignment phase, eligible inside the initial opportunity radius.
  const committed = attacker.ramApproach !== undefined;
  const { ownCost, enemyCost } = estimateRamExchange(attacker, defender, bowArmor);
  const favorable = enemyCost > ownCost * 1.2 && ownCost < attacker.hullHp * 0.45;
  return (
    (range >= 160 || committed) &&
    range <= 850 + 250 * confidence &&
    defender.hullHp < attacker.hullHp * (0.65 + 0.5 * confidence) &&
    (favorable || defender.shieldHp <= defender.shieldMaxHp * (0.3 + 0.4 * confidence)) &&
    ownCost < attacker.hullHp * 0.45 &&
    armedRamWorthwhile(attacker, defender, range, ownCost, enemyCost, confidence)
  );
}
