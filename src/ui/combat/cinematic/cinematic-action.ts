import type {
  CombatPoint,
  StrategicCombatSnapshot,
} from '../../../systems/combat/strategic-combat-types';
import type { CinematicShip } from './cinematic-events';

type Body = { position: CombatPoint; velocity?: CombatPoint };
type ActionKind =
  | 'pass'
  | 'ramRun'
  | 'broadside'
  | 'boarding'
  | 'tractor'
  | 'arrival'
  | 'escape'
  | 'rock'
  | 'salvo';
export interface Action {
  kind: ActionKind;
  first: string;
  second: string;
  rock?: string;
  priority: number;
  until: number;
}
export function approach(a: Body, b: Body) {
  const x = b.position.x - a.position.x,
    y = b.position.y - a.position.y;
  const vx = (b.velocity?.x ?? 0) - (a.velocity?.x ?? 0),
    vy = (b.velocity?.y ?? 0) - (a.velocity?.y ?? 0);
  const speed2 = vx * vx + vy * vy;
  if (speed2 < 900) return null;
  const seconds = -(x * vx + y * vy) / speed2;
  if (seconds <= 0 || seconds > 3) return null;
  return { seconds, distance: Math.hypot(x + vx * seconds, y + vy * seconds) };
}

function batteryReady(s: CinematicShip) {
  return (
    s.strategy?.focus === 'broadside' && s.weaponTelemetry?.some((w) => w.cooldownRemaining <= 1)
  );
}

function salvo(duel: StrategicCombatSnapshot) {
  if ((duel.beams?.length ?? 0) + (duel.projectiles?.length ?? 0) >= 3) return true;
  return [duel.attacker, duel.defender].some(
    (s) => s.strategy?.phase === 'fire' && s.readyWeapons >= 2
  );
}

function pairAction(
  duel: StrategicCombatSnapshot,
  now: number,
  joined: boolean,
  clearance: number
): Action | undefined {
  const a = duel.attacker,
    b = duel.defender;
  const scene = (kind: ActionKind, priority: number, duration: number) => ({
    kind,
    first: a.id,
    second: b.id,
    priority,
    until: now + duration,
  });
  if (duel.grapple || duel.boardingInitiator) return scene('boarding', 58, 4);
  const crossing = approach(a, b);
  if (crossing && crossing.distance < clearance + 130) {
    const ram = a.ramPhase === 'impact' || b.ramPhase === 'impact';
    return scene(ram ? 'ramRun' : 'pass', ram ? 59 : 54, crossing.seconds + 1.5);
  }
  if (a.tractorLocked || b.tractorLocked) return scene('tractor', 51, 3.2);
  if (joined) return scene('arrival', 49, 3);
  if (a.tactic === 'flee' || b.tactic === 'flee') return scene('escape', 46, 3.5);
  if (Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y) > 1100) return;
  if (batteryReady(a) || batteryReady(b)) return scene('broadside', 44, 3);
  if (salvo(duel)) return scene('salvo', 42, 2.6);
  return;
}

function rockAction(
  duel: StrategicCombatSnapshot,
  ship: CinematicShip,
  now: number,
  radius: number
): Action | undefined {
  let best: Action | undefined;
  for (const rock of duel.arena.asteroids ?? []) {
    const pass = approach(ship, rock);
    if (!pass || pass.distance > radius + (rock.collisionRadius ?? rock.radius) + 65) continue;
    const until = now + pass.seconds + 1.4;
    if (!best || until < best.until)
      best = {
        kind: 'rock',
        priority: 53,
        first: ship.id,
        second: duel.defender.id,
        rock: rock.id,
        until,
      };
  }
  return best;
}

/** Sample geometry at 6 Hz, then track the chosen subjects at display rate. */
export class ActionTracker {
  private nextScan = 0;
  private known = new Set<string>();
  private cooldown = new Map<string, number>();
  current: Action | null = null;
  private closest = Infinity;
  private confirmed = false;
  reset() {
    this.current = null;
    this.nextScan = 0;
    this.known.clear();
    this.cooldown.clear();
  }
  choose(
    duels: readonly StrategicCombatSnapshot[],
    hidden: ReadonlySet<string>,
    now: number,
    lengthFor: (id: string) => number
  ) {
    if (this.current && now < this.current.until) return this.current;
    this.current = null;
    if (now < this.nextScan) return null;
    this.nextScan = now + 1 / 6;
    let best: Action | undefined;
    const ids = new Set<string>();
    const offer = (candidate?: Action) => {
      if (!candidate || candidate.priority <= (best?.priority ?? 0)) return;
      if ((this.cooldown.get(candidate.first + '|' + candidate.kind) ?? 0) > now) return;
      best = candidate;
    };
    for (const duel of duels) {
      const a = duel.attacker,
        b = duel.defender;
      if (duel.winner || a.hullHp <= 0 || b.hullHp <= 0 || hidden.has(a.id) || hidden.has(b.id))
        continue;
      const joined = this.known.size > 0 && (!this.known.has(a.id) || !this.known.has(b.id));
      const ra = lengthFor(a.shipId) * 0.5,
        rb = lengthFor(b.shipId) * 0.5;
      offer(pairAction(duel, now, joined, ra + rb));
      if (!ids.has(a.id)) offer(rockAction(duel, a, now, ra));
      if (!ids.has(b.id)) offer(rockAction(duel, b, now, rb));
      ids.add(a.id);
      ids.add(b.id);
    }
    this.known = ids;
    if (best) {
      this.cooldown.set(best.first + '|' + best.kind, best.until + 6);
      this.current = best;
      this.closest = Infinity;
      this.confirmed = false;
    }
    return this.current;
  }
  /** A forecast alone is never a highlight. Wait for separation after the close pass. */
  nearMiss(distance: number, clearance: number) {
    this.closest = Math.min(this.closest, distance);
    if (
      this.confirmed ||
      this.closest <= clearance ||
      this.closest > clearance + 80 ||
      distance < this.closest + 12
    )
      return false;
    this.confirmed = true;
    return true;
  }
}

export function actionRock(scene: Action, duels: readonly StrategicCombatSnapshot[]) {
  return scene.rock
    ? duels
        .find((d) => d.attacker.id === scene.first || d.defender.id === scene.first)
        ?.arena.asteroids?.find((r) => r.id === scene.rock)
    : undefined;
}
