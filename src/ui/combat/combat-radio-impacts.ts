import type {
  CombatImpactSnapshot,
  StrategicCombatSnapshot as Duel,
  StrategicCombatantSnapshot as Ship,
} from '../../systems/combat/strategic-combat-types';

export type RadioDamage = Pick<Ship, 'hullHp' | 'shieldHp' | 'subsystems'> &
  Partial<Pick<Ship, 'shieldImpacts'>>;
export type DamageCause =
  'weapon' | 'asteroid' | 'ship-contact' | 'mine' | 'thrown-rock' | 'unknown';

function freshShieldImpacts(ship: Ship, old: RadioDamage) {
  return (ship.shieldImpacts ?? []).filter(
    (hit) =>
      hit.damage > 0 &&
      !(old.shieldImpacts ?? []).some(
        (previous) =>
          previous.id === hit.id &&
          previous.source === hit.source &&
          previous.ageSeconds <= hit.ageSeconds
      )
  );
}

function impactCause(hit: CombatImpactSnapshot): DamageCause {
  if (hit.mineBlast) return 'mine';
  if (hit.source === 'tractor_asteroid') return 'thrown-rock';
  if (hit.weaponKind || hit.weaponFamily) return 'weapon';
  // The untyped ram spark is presentation-only; it is not evidence of weapon fire.
  return 'unknown';
}

/** Prefer actual new impact provenance. Unknown losses must never be reported as gunfire. */
export function radioDamageCause(
  ship: Ship,
  old: RadioDamage,
  hits: readonly CombatImpactSnapshot[]
): DamageCause {
  const effects = freshShieldImpacts(ship, old);
  const causes = hits.map(impactCause);
  if (causes.includes('mine')) return 'mine';
  if (causes.includes('thrown-rock')) return 'thrown-rock';
  if (effects.some((hit) => hit.source === 'asteroid')) return 'asteroid';
  if (effects.some((hit) => hit.source === 'ship')) return 'ship-contact';
  if (causes.includes('weapon')) return 'weapon';
  if (effects.some((hit) => hit.source === 'laser' || hit.source === 'missile')) return 'weapon';
  return 'unknown';
}

/** A viewport consumes each runtime's bounded event history once. Track both
 * participants, including retargeted volleys and other fleet attackers. */
export class RadioImpactTracker {
  private cursor = new Map<string, number>();

  sample(duels: readonly Duel[]): ReadonlyMap<string, CombatImpactSnapshot[]> {
    const next = new Map<string, number>();
    const hits = new Map<string, CombatImpactSnapshot[]>();
    for (const duel of duels) {
      const key = JSON.stringify([duel.attacker.id, duel.defender.id].sort());
      if (next.has(key)) continue;
      const history = duel.recentImpacts ?? [];
      const last = history.at(-1)?.serial ?? 0;
      const previous = this.cursor.get(key);
      next.set(key, last);
      if (previous === undefined || last <= previous) continue;
      for (let index = history.length - 1; index >= 0; index--) {
        const impact = history[index]!;
        if (impact.serial <= previous) break;
        if (impact.damage <= 0 || (impact.layer !== 'shield' && impact.layer !== 'hull')) continue;
        const id = impact.targetShipId ?? duel[impact.target].id;
        const target = hits.get(id) ?? [];
        target.push(
          impact.sourceShipId || (!impact.weaponFamily && !impact.weaponKind)
            ? impact
            : {
                ...impact,
                sourceShipId: duel[impact.target === 'attacker' ? 'defender' : 'attacker'].id,
              }
        );
        hits.set(id, target);
      }
    }
    this.cursor = next;
    return hits;
  }
}
