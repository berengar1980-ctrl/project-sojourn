import { createMulberryRandom } from '../core/seeded-random';
import type { SectorNpcState } from '../core/npc-types';
import type { SectorSalvageEvent } from '../core/salvage-types';
import { npcCombatant } from '../systems/combat/npc-combatant-setup';
import { createCombatant } from '../systems/combat/strategic-combat-geometry';
import { applyDamage } from '../systems/combat/strategic-combat-damage';
import { campaignHullPoints } from '../systems/combat/campaign-combat-hull';
import type { MutableCombatant } from '../systems/combat/strategic-combat-types';
import { npcWorkTractor } from '../systems/npcs/npc-local-physical-pose';
import { podRecoveryRoster } from './pod-recovery-fleet';

const ROUND_SECONDS = 5;
const ARENA = { width: 2400, height: 1800 };

/** Abstract exposure only: no extra physical field/physics ticks in the sector sim. */
function volley(source: MutableCombatant, target: MutableCombatant, random: () => number) {
  if (source.hullHp <= 0 || target.hullHp <= 0) return;
  for (const component of source.setup.weapons) {
    const weapon = component.weapon;
    if (!weapon) continue;
    const cycles = Math.min(
      20,
      ROUND_SECONDS /
        Math.max(0.45, weapon.cooldownSeconds * (source.setup.cycleTimeMultiplier ?? 1))
    );
    const attempts = Math.floor(cycles) + Number(random() < cycles % 1);
    for (let shot = 0; shot < attempts && target.hullHp > 0; shot++) {
      const hit = (source.setup.hitChance ?? 0.7) * (1 - (target.setup.dodgeChance ?? 0)) * 0.45;
      if (random() >= hit) continue;
      applyDamage(
        target,
        weapon.combatShieldDamage ?? weapon.shieldDamage,
        weapon.combatHullDamage ?? weapon.hullDamage,
        source,
        random() < (source.setup.criticalChance ?? 0),
        source.position,
        weapon.mount === 'guided' ? 'missile' : 'laser',
        shot + 1
      );
    }
  }
}

function fightRound(
  attackers: readonly MutableCombatant[],
  defenders: readonly MutableCombatant[],
  rescue: MutableCombatant,
  exposed: boolean,
  random: () => number
) {
  for (const [index, defender] of defenders.entries()) {
    const opponent = attackers[index];
    if (defender.hullHp <= 0) continue;
    if (opponent && opponent.hullHp > 0) {
      volley(defender, opponent, random);
    } else if (opponent || exposed) {
      // The unpaired guard and every freed defender prioritize the salvager.
      volley(defender, rescue, random);
    }
  }
  for (const [index, attacker] of attackers.entries()) {
    if (attacker.hullHp <= 0) continue;
    const target =
      defenders[index]!.hullHp > 0
        ? defenders[index]
        : defenders.find((defender) => defender.hullHp > 0);
    if (target) volley(attacker, target, random);
  }
}

/** Resolve one claimed mission on arrival, publishing only the NPC's actual hull. */
export function resolveNpcPodRecovery(npc: SectorNpcState, event: SectorSalvageEvent): boolean {
  const setup = npcCombatant(npc);
  if (!setup || (npcWorkTractor(npc)?.range ?? 0) <= 0 || npc.hullHp <= 0) return false;
  const roster = podRecoveryRoster(event.fieldSeed);
  const attackers = roster
    .filter((ship) => ship.team === 'a')
    .map((ship) => createCombatant(ship.setup, 'attacker', ARENA));
  const defenders = roster
    .filter((ship) => ship.team === 'b')
    .map((ship) => createCombatant(ship.setup, 'defender', ARENA));
  const rescue = createCombatant(setup, 'attacker', ARENA);
  const random = createMulberryRandom(event.fieldSeed ^ 0x7b3d);
  // Approach, four-second tractor extraction, then outbound flight.
  const approachRounds = Math.max(
    2,
    Math.ceil(1000 / Math.max(25, setup.combatSpeed ?? 100) / ROUND_SECONDS)
  );
  const extractionRound = approachRounds + Math.ceil(4 / ROUND_SECONDS);
  const exitRound = extractionRound + approachRounds;
  for (let round = 0; round < exitRound && rescue.hullHp > 0; round++) {
    fightRound(attackers, defenders, rescue, round >= approachRounds - 1, random);
  }
  npc.hullHp = campaignHullPoints(rescue.hullHp, npc.hullMaxHp);
  return rescue.hullHp > 0 && extractionRound * ROUND_SECONDS <= 120;
}
