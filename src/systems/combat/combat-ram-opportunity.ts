import type { MutableCombatant } from './strategic-combat-types';
import { estimateRamExchange } from './combat-ram-risk';

function committedCharge(attacker: MutableCombatant, defender: MutableCombatant): boolean {
  return attacker.ramApproach?.phase === 'impact' && defender.hullHp > 0;
}

/** Deliberate ram doctrine: reinforced bows justify higher but still bounded risk. */
export function usefulRamAttempt(attacker: MutableCombatant, defender: MutableCombatant): boolean {
  // Campaign players use the same autonomous steering but intentionally omit
  // aiControlled to keep their chosen fight/flee tactic authoritative.
  if (attacker.setup.aiControlled === false || attacker.tactic === 'flee') return false;
  // Even all-around plating protects the bow, but less than focused bow armor.
  const bowArmor = Math.max(0, attacker.setup?.armor?.front ?? 0);
  const confidence = Math.min(1, bowArmor / 0.15);
  if (attacker.subsystems.engine <= 0) return false;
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
    ownCost < attacker.hullHp * 0.45
  );
}
