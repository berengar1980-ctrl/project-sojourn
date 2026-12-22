import { combatImpactEvents } from '../../../systems/combat/combat-log-analysis';
import type {
  CombatPoint,
  StrategicCombatSnapshot,
} from '../../../systems/combat/strategic-combat-types';

export type CinematicShip = StrategicCombatSnapshot['attacker'];

export interface CinematicEvent {
  readonly kind: 'destruction' | 'ram' | 'mine' | 'shield' | 'missile' | 'critical';
  readonly priority: number;
  readonly position: CombatPoint;
  readonly shipId?: string;
  readonly missileId?: number;
  readonly sourceId?: string;
  readonly targetId?: string;
  readonly duelId?: string;
}

export function duelKey(duel: StrategicCombatSnapshot): string {
  return JSON.stringify([duel.attacker.id, duel.defender.id]);
}

export function living(ship: CinematicShip, escaped: ReadonlySet<string>): boolean {
  return ship.hullHp > 0 && !escaped.has(ship.id);
}

export function collectShips(
  duels: readonly StrategicCombatSnapshot[]
): ReadonlyMap<string, CinematicShip> {
  const ships = new Map<string, CinematicShip>();
  for (const duel of duels) {
    for (const ship of [duel.attacker, duel.defender]) {
      if (!ships.has(ship.id)) ships.set(ship.id, ship);
    }
  }
  return ships;
}

export class CinematicEvents {
  private readonly previous = new Map<
    string,
    Pick<CinematicShip, 'hullHp' | 'shieldHp' | 'ramImpactAt'>
  >();
  private readonly seenHits = new Map<string, number>();
  private readonly visibleDetonations = new Map<string, Set<string>>();
  private missiles = new Set<string>();

  reset(): void {
    this.previous.clear();
    this.seenHits.clear();
    this.visibleDetonations.clear();
    this.missiles.clear();
  }

  private shipEvents(ship: CinematicShip, escaped: ReadonlySet<string>): CinematicEvent[] {
    const old = this.previous.get(ship.id);
    this.previous.set(ship.id, {
      hullHp: ship.hullHp,
      shieldHp: ship.shieldHp,
      ...(ship.ramImpactAt === undefined ? {} : { ramImpactAt: ship.ramImpactAt }),
    });
    if (!old || escaped.has(ship.id)) return [];
    const focus = { position: ship.position, shipId: ship.id };
    if (old.hullHp > 0 && ship.hullHp <= 0)
      return [{ ...focus, kind: 'destruction', priority: 100 }];
    if (ship.ramImpactAt !== undefined && ship.ramImpactAt !== old.ramImpactAt)
      return [{ ...focus, kind: 'ram', priority: 90 }];
    if (old.shieldHp > 0 && ship.shieldHp <= 0) {
      return [{ ...focus, kind: 'shield', priority: 70 }];
    }
    if (
      ship.hullMaxHp > 0 &&
      old.hullHp / ship.hullMaxHp > 0.3 &&
      ship.hullHp / ship.hullMaxHp <= 0.3
    ) {
      return [{ ...focus, kind: 'critical', priority: 65 }];
    }
    return [];
  }

  private mineEvents(duel: StrategicCombatSnapshot, key: string): CinematicEvent[] {
    // Native snapshots always include the rolling hit history. Only older
    // log-only views need the text fallback below.
    if (duel.recentImpacts || duel.lastImpact) {
      const seen = this.seenHits.get(key);
      const latest = Math.max(
        duel.recentImpacts?.at(-1)?.serial ?? -1,
        duel.lastImpact?.serial ?? -1
      );
      if (seen === latest) return [];
      this.seenHits.set(key, latest);
      if (seen === undefined && !this.visibleDetonations.has(key)) return [];
      return combatImpactEvents(duel, seen ?? -1)
        .filter((hit) => hit.kind === 'mine')
        .map(({ impact, targetShipId }) => ({
          kind: 'mine' as const,
          priority: 80,
          position: impact.position,
          shipId: targetShipId,
        }));
    }
    const log = duel.combatLog ?? [];

    // The snapshot is a rolling window. Keep only the mine events still
    // visible in this pair's window so a full log never stalls the camera.
    const previous = this.visibleDetonations.get(key);
    const current = new Set<string>();
    this.visibleDetonations.set(key, current);
    const events: CinematicEvent[] = [];
    for (const entry of log) {
      if (!entry.detail.startsWith('MINE_DETONATE ') || entry.side === 'system') continue;
      const id = entry.timeSeconds + '|' + entry.side + '|' + entry.detail;
      current.add(id);
      if (!previous || previous.has(id)) continue;
      const target = entry.side === 'attacker' ? duel.defender : duel.attacker;
      events.push({
        kind: 'mine',
        priority: 80,
        position: target.position,
        shipId: entry.targetShipId ?? target.id,
      });
    }
    return events;
  }

  private missileEvents(
    duel: StrategicCombatSnapshot,
    key: string,
    active: Set<string>
  ): CinematicEvent[] {
    const events: CinematicEvent[] = [];
    for (const missile of duel.projectiles ?? []) {
      if (missile.kind !== 'missile') continue;
      const sourceId = missile.sourceShipId ?? duel[missile.owner]?.id;
      const targetId =
        missile.targetShipId ??
        (missile.owner === 'attacker' ? duel.defender.id : duel.attacker.id);
      const id = JSON.stringify([sourceId, targetId, missile.id]);
      active.add(id);
      if (this.missiles.has(id)) continue;
      events.push({
        kind: 'missile',
        priority: 60,
        position: missile.position,
        missileId: missile.id,
        sourceId,
        targetId,
        duelId: key,
      });
    }
    return events;
  }

  observe(
    duels: readonly StrategicCombatSnapshot[],
    ships: ReadonlyMap<string, CinematicShip>,
    escaped: ReadonlySet<string>
  ): CinematicEvent | undefined {
    const events: CinematicEvent[] = [];
    const active = new Set<string>();
    for (const ship of ships.values()) events.push(...this.shipEvents(ship, escaped));
    for (const duel of duels) {
      const key = duelKey(duel);
      events.push(...this.mineEvents(duel, key), ...this.missileEvents(duel, key, active));
    }
    this.missiles = active;
    return events
      .filter((event) => !event.shipId || !escaped.has(event.shipId))
      .sort((a, b) => b.priority - a.priority)[0];
  }
}

export function intensity(duel: StrategicCombatSnapshot): number {
  const impacts = (duel.recentImpacts ?? []).filter((impact) => impact.damage > 0).length;
  const activity = impacts * 3 + (duel.beams?.length ?? 0) * 2 + (duel.projectiles?.length ?? 0);
  return Math.min(20, activity);
}

export function trackedMissile(event: CinematicEvent, duels: readonly StrategicCombatSnapshot[]) {
  const matches = (state: StrategicCombatSnapshot) =>
    state.projectiles?.find(
      (shot) =>
        shot.kind === 'missile' &&
        shot.id === event.missileId &&
        (shot.sourceShipId ?? state[shot.owner]?.id) === event.sourceId &&
        (shot.targetShipId ??
          (shot.owner === 'attacker' ? state.defender.id : state.attacker.id)) === event.targetId
    );
  const duel =
    duels.find((state) => matches(state)) ?? duels.find((state) => duelKey(state) === event.duelId);
  const missile = duel && matches(duel);

  return { duel, missile };
}
