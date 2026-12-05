import type { CombatCamera, CombatCameraPose } from '../combat-camera';
import type { StrategicCombatSnapshot } from '../../../systems/combat/strategic-combat-types';

type Ship = StrategicCombatSnapshot['attacker'];
interface Focus {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

const SHOT_SECONDS = 5.5;
const EVENT_SECONDS = 2.8;

function living(ship: Ship, escaped: ReadonlySet<string>): boolean {
  return ship.hullHp > 0 && !escaped.has(ship.id);
}

function pairFocus(a: Ship, b: Ship, width: number, height: number, scale: number): Focus {
  const dx = Math.abs(a.position.x - b.position.x);
  const dy = Math.abs(a.position.y - b.position.y);
  const zoom = Math.min(
    8,
    (width * 0.72) / Math.max(1, (dx + 140) * scale),
    (height * 0.62) / Math.max(1, (dy + 140) * scale)
  );
  return {
    x: (a.position.x + b.position.x) / 2,
    y: (a.position.y + b.position.y) / 2,
    zoom: Math.max(1, zoom),
  };
}

function shipFocus(ship: Ship): Focus {
  return { ...ship.position, zoom: 7 };
}

/** A presentation-only director. It reads snapshots and writes only the existing camera pose. */
export class CinematicDirector {
  private original: CombatCameraPose | null = null;
  private startedAt = 0;
  private lastFrameAt = 0;
  private eventUntil = 0;
  private eventShipId: string | null = null;
  private readonly previous = new Map<string, { hull: number; shield: number }>();

  get active(): boolean {
    return this.original !== null;
  }

  start(camera: CombatCamera, now: number): void {
    if (this.active) return;
    this.original = camera.pose();
    this.startedAt = now;
    this.lastFrameAt = now - 1 / 60;
    this.eventUntil = now;
    this.eventShipId = null;
    this.previous.clear();
  }

  stop(camera: CombatCamera): void {
    if (this.original) camera.restorePose(this.original);
    this.original = null;
    this.previous.clear();
    this.eventShipId = null;
  }

  private observe(
    duels: readonly StrategicCombatSnapshot[],
    escaped: ReadonlySet<string>,
    now: number
  ): ReadonlyMap<string, Ship> {
    const ships = new Map<string, Ship>();
    for (const duel of duels) {
      for (const ship of [duel.attacker, duel.defender]) {
        if (!ships.has(ship.id)) ships.set(ship.id, ship);
      }
    }
    for (const ship of ships.values()) {
      const old = this.previous.get(ship.id);
      if (old && now >= this.eventUntil && !escaped.has(ship.id)) {
        const destroyed = old.hull > 0 && ship.hullHp <= 0;
        const shieldBreak = old.shield > 0 && ship.shieldHp <= 0 && ship.hullHp > 0;
        if (destroyed || shieldBreak) {
          this.eventShipId = ship.id;
          this.eventUntil = now + EVENT_SECONDS;
        }
      }
      this.previous.set(ship.id, { hull: ship.hullHp, shield: ship.shieldHp });
    }
    return ships;
  }

  private focus(
    duels: readonly StrategicCombatSnapshot[],
    escaped: ReadonlySet<string>,
    now: number,
    width: number,
    height: number,
    scale: number
  ): Focus | null {
    const ships = this.observe(duels, escaped, now);
    const eventShip = this.eventShipId ? ships.get(this.eventShipId) : undefined;
    if (eventShip && now < this.eventUntil && !escaped.has(eventShip.id))
      return shipFocus(eventShip);
    const shot = Math.floor(Math.max(0, now - this.startedAt) / SHOT_SECONDS);
    const pairs = duels.filter(
      (duel) =>
        duel.winner === null && living(duel.attacker, escaped) && living(duel.defender, escaped)
    );
    const pair = pairs.length > 0 ? pairs[Math.floor(shot / 3) % pairs.length] : undefined;
    if (pair) {
      if (shot % 3 === 1) return shipFocus(pair.attacker);
      if (shot % 3 === 2) return shipFocus(pair.defender);
      return pairFocus(pair.attacker, pair.defender, width, height, scale);
    }
    const survivors = [...ships.values()].filter((ship) => living(ship, escaped));
    const survivor = survivors.length > 0 ? survivors[shot % survivors.length] : undefined;
    return survivor ? shipFocus(survivor) : null;
  }

  update(
    camera: CombatCamera,
    duels: readonly StrategicCombatSnapshot[],
    escaped: ReadonlySet<string>,
    width: number,
    height: number,
    now: number
  ): void {
    const arena = duels[0]?.arena;
    if (!this.active || !arena || width <= 0 || height <= 0) return;
    const baseScale = camera.scale(width, height, arena.width, arena.height) / camera.zoom;
    const focus = this.focus(duels, escaped, now, width, height, baseScale);
    const dt = Math.max(0, Math.min(0.12, now - this.lastFrameAt));
    this.lastFrameAt = now;
    if (!focus || baseScale <= 0) return;
    const blend = 1 - Math.exp(-dt * 3);
    const pose = camera.pose();
    const currentScale = baseScale * pose.zoom;
    const currentX = arena.width / 2 - pose.offsetX / currentScale;
    const currentY = arena.height / 2 - pose.offsetY / currentScale;
    const zoom = pose.zoom + (focus.zoom - pose.zoom) * blend;
    const x = currentX + (focus.x - currentX) * blend;
    const y = currentY + (focus.y - currentY) * blend;
    camera.restorePose({
      zoom,
      offsetX: (arena.width / 2 - x) * baseScale * zoom,
      offsetY: (arena.height / 2 - y) * baseScale * zoom,
    });
  }
}
