import type { NativeFleetDriver } from './native-fleet-reassignment';
import type { StrategicCombatSnapshot } from './strategic-combat-types';

/** Live directed engagements for the FleetCombat map; no duplicate ship objects. */
export interface NativeFleetEngagement {
  readonly sourceId: string;
  readonly targetId: string;
  /** 1-based original duel index, or 1-based initial extra-attacker index. */
  readonly label: string;
  readonly role: 'duel' | 'support' | 'linked';
}

/** Mark original native pairs and any reciprocal single-owner pair as genuine duels. */
export function activeNativeFleetEngagements(
  states: readonly StrategicCombatSnapshot[],
  drivers: readonly NativeFleetDriver[],
  pairedCount: number,
  escaped: ReadonlySet<string>
): NativeFleetEngagement[] {
  const directed = states.flatMap((state, index) => {
    if (state.winner !== null) return [];
    const driver = drivers[index]!;
    const source = driver === 'both' ? state.attacker : state[driver];
    const target =
      driver === 'both' ? state.defender : state[driver === 'attacker' ? 'defender' : 'attacker'];
    if (
      source.hullHp <= 0 ||
      target.hullHp <= 0 ||
      escaped.has(source.id) ||
      escaped.has(target.id)
    ) {
      return [];
    }
    return [
      {
        sourceId: source.id,
        targetId: target.id,
        label: String(index < pairedCount ? index + 1 : index - pairedCount + 1),
        role: driver === 'both' ? ('duel' as const) : ('support' as const),
        index,
      },
    ];
  });

  // A native 1v1 service may become one-sided when its enemy is destroyed.
  // If its survivor and an existing one-sided attacker now target each other,
  // their TWO original owners form the new logical main duel. They must never
  // become a 'both' driver: that would double-tick the promoted opponent.
  const main: NativeFleetEngagement[] = [];
  const claimed = new Set<string>();
  for (const link of directed) {
    if (link.role !== 'duel') continue;
    main.push(link);
    claimed.add(link.sourceId);
    claimed.add(link.targetId);
  }
  // Any two original, single-owner AI drivers can become a genuine new
  // 1v1. In dynamically joined encounters the second driver is often an
  // EXTRA service (index >= pairedCount), not another original pair.
  for (const link of directed) {
    if (link.role !== 'support') continue;
    if (claimed.has(link.sourceId) || claimed.has(link.targetId)) continue;
    const reciprocal = directed.find(
      (candidate) =>
        candidate !== link &&
        candidate.role === 'support' &&
        candidate.sourceId === link.targetId &&
        candidate.targetId === link.sourceId
    );
    if (!reciprocal) continue;
    main.push({
      sourceId: link.sourceId,
      targetId: link.targetId,
      label: link.label,
      role: 'duel',
    });
    claimed.add(link.sourceId);
    claimed.add(link.targetId);
  }
  return [
    ...main,
    ...directed.filter((link) => link.role === 'support' && !claimed.has(link.sourceId)),
  ];
}

export interface ParallelNativeDuelSnapshot {
  readonly radioTeams?: Readonly<Record<string, string>>;
  readonly duels: readonly StrategicCombatSnapshot[];
  /** One-sided original 1vs1 AI participants; defender is a shared live ship. */
  readonly supporters: readonly StrategicCombatSnapshot[];
  readonly elapsedSeconds: number;
  readonly finished: boolean;
  readonly escapedShipIds: readonly string[];
  /** A duel draws one solid link; support is dashed; temporary player links are red. */
  readonly engagements: readonly NativeFleetEngagement[];
}

/** Keep the renderer's primary duel intact while the spectator follows an active pair. */
export function fleetSpectatorView(fleet: ParallelNativeDuelSnapshot) {
  const states = [...fleet.duels, ...fleet.supporters];
  const present = (id: string) => !fleet.escapedShipIds.includes(id);
  const live = states.find(
    (d) =>
      d.winner === null &&
      d.attacker.hullHp > 0 &&
      d.defender.hullHp > 0 &&
      present(d.attacker.id) &&
      present(d.defender.id)
  );
  const focus = live ?? states.reduce((a, b) => (a.elapsedSeconds >= b.elapsedSeconds ? a : b));
  return { focus, elapsedSeconds: fleet.elapsedSeconds, finished: fleet.finished };
}

export function visibleDuelState(state: StrategicCombatSnapshot, escaped: ReadonlySet<string>) {
  if (state.winner === null && !escaped.has(state.attacker.id) && !escaped.has(state.defender.id))
    return state;
  return {
    ...state,
    projectiles: state.projectiles.filter((p) => p.sourceShipId),
    beams: [],
    thrownAsteroids: state.thrownAsteroids.filter((r) => r.sourceShipId),
  };
}
