import type { BoardingAttackResult, BoardingUnit } from '../../core/boarding-types';
import { boardingAttackDamage } from './boarding-tactical-rules';

/** Apply a normal action and produce its presentation data without owning encounter state. */
export function resolveBoardingAttack(
  attacker: BoardingUnit,
  target: BoardingUnit,
  chancePercent: number,
  melee: boolean,
  suppress: boolean,
  roll: () => number
): { result: BoardingAttackResult; log: string } {
  attacker.ap -= 1;
  attacker.combatUsed = true;
  const hit = roll() * 100 < chancePercent;
  if (melee) attacker.meleeActions += 1;
  else attacker.rangedActions += 1;
  const damage = hit ? boardingAttackDamage(attacker, target, melee) : 0;
  target.hp = Math.max(0, target.hp - damage);
  const action = suppress ? 'unterdrückt' : melee ? 'greift an' : 'schießt auf';
  const log =
    attacker.name +
    ' ' +
    action +
    ' ' +
    target.name +
    ': ' +
    (hit ? damage + ' Schaden.' : 'verfehlt.');
  const result = {
    attackerId: attacker.id,
    targetId: target.id,
    hit,
    chancePercent,
    damage,
    targetHp: target.hp,
    targetDefeated: target.hp <= 0,
  };
  return { result, log };
}
