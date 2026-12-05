import type { CombatCamera, CombatCameraPose } from '../combat-camera';
import type {
  CombatPoint,
  StrategicCombatSnapshot,
} from '../../../systems/combat/strategic-combat-types';
import {
  CinematicEvents,
  collectShips,
  duelKey,
  intensity,
  living,
  type CinematicEvent,
  type CinematicShip,
} from './cinematic-events';

interface Focus extends CombatPoint {
  readonly zoom: number;
  readonly angle: number;
}

export interface CinematicSettings {
  readonly interval: number;
  readonly rotation: boolean;
  readonly shipId: string | null;
  readonly replay?: boolean;
}

const DEFAULT_SETTINGS: CinematicSettings = { interval: 5.5, rotation: true, shipId: null };

function pairFocus(
  a: CinematicShip,
  b: CinematicShip,
  width: number,
  height: number,
  scale: number
): Focus {
  const dx = Math.abs(a.position.x - b.position.x);
  const dy = Math.abs(a.position.y - b.position.y);
  const zoom = Math.min(
    8,
    (width * 0.68) / Math.max(1, (dx + 140) * scale),
    (height * 0.56) / Math.max(1, (dy + 140) * scale)
  );
  return {
    x: (a.position.x + b.position.x) / 2,
    y: (a.position.y + b.position.y) / 2,
    zoom: Math.max(1, zoom),
    angle: Math.sin(Math.atan2(b.position.y - a.position.y, b.position.x - a.position.x)) * 0.045,
  };
}

function shipFocus(ship: CinematicShip, scale: number, length: number, now: number): Focus {
  const heading = ship.headingRadians || 0;
  const zoom = Math.max(1, Math.min(8, 220 / Math.max(1, length * scale)));
  // Large vessels get a slower longitudinal tracking shot instead of a tight fighter crop.
  const lead = length >= 400 ? 0 : Math.min(160, length * 0.45);
  const driftRate = length >= 400 ? 0.25 : 0.45;
  const driftDistance = length * (length >= 400 ? 0.32 : 0.12);
  const drift = Math.sin(now * driftRate) * driftDistance;
  return {
    x: ship.position.x + Math.cos(heading) * (lead + drift),
    y: ship.position.y + Math.sin(heading) * (lead + drift),
    zoom,
    angle: Math.sin(heading) * 0.065,
  };
}

export class CinematicDirector {
  private original: CombatCameraPose | null = null;
  private lastFrameAt = 0;
  private nextShotAt = 0;
  private shot = 0;
  private pairId: string | null = null;
  private event: CinematicEvent | null = null;
  private eventUntil = 0;
  private missileLast: CombatPoint | null = null;
  private readonly events = new CinematicEvents();
  private readonly lastShown = new Map<string, number>();
  private settings = DEFAULT_SETTINGS;
  angle = 0;
  highlight = 0;

  get replayEnabled(): boolean {
    return this.settings.replay === true;
  }

  get active(): boolean {
    return this.original !== null;
  }

  configure(settings: CinematicSettings): void {
    this.settings = settings;
    this.nextShotAt = 0;
  }

  start(camera: CombatCamera, now: number): void {
    if (this.active) return;
    this.original = camera.pose();
    this.lastFrameAt = now - 1 / 60;
    this.nextShotAt = now;
    this.shot = 0;
    this.highlight = 0;
    this.pairId = null;
    this.event = null;
    this.missileLast = null;
    this.angle = 0;
    this.events.reset();
    this.lastShown.clear();
  }

  stop(camera: CombatCamera): void {
    if (this.original) camera.restorePose(this.original);
    this.original = null;
    this.angle = 0;
    this.event = null;
    this.events.reset();
  }

  private observe(
    duels: readonly StrategicCombatSnapshot[],
    ships: ReadonlyMap<string, CinematicShip>,
    escaped: ReadonlySet<string>,
    now: number
  ): void {
    const event = this.events.observe(duels, ships, escaped);
    if (!event || (this.event && now < this.eventUntil && event.priority <= this.event.priority)) {
      return;
    }
    this.event = event;
    if (event.priority >= 70) this.highlight += 1;
    this.eventUntil = now + (event.kind === 'missile' ? 8 : 3.2);
    this.missileLast = event.position;
  }

  private eventFocus(
    duels: readonly StrategicCombatSnapshot[],
    ships: ReadonlyMap<string, CinematicShip>,
    escaped: ReadonlySet<string>,
    now: number
  ): Focus | null {
    const event = this.event;
    if (!event || now >= this.eventUntil) return null;
    if (event.kind === 'missile') {
      const duel = duels.find((candidate) => duelKey(candidate) === event.duelId);
      const missile = duel?.projectiles?.find((candidate) => candidate.id === event.missileId);
      if (missile) {
        this.missileLast = missile.position;
        return { ...missile.position, zoom: 8, angle: 0 };
      }
      if (this.missileLast) {
        this.eventUntil = Math.min(this.eventUntil, now + 1.4);
        const impact = duel?.lastImpact;
        const last = this.missileLast;
        const distance = impact
          ? Math.hypot(impact.position.x - last.x, impact.position.y - last.y)
          : Infinity;
        const hit = impact?.weaponKind === 'missile' && distance < 200;
        const point = hit ? impact.position : last;
        this.event = { kind: 'missile', priority: 60, position: point };
        this.missileLast = null;
      }
      return { ...(this.event?.position ?? event.position), zoom: 7, angle: 0 };
    }
    if (event.shipId && escaped.has(event.shipId)) return null;
    const ship = event.shipId ? ships.get(event.shipId) : undefined;
    return { ...(ship?.position ?? event.position), zoom: 7, angle: 0 };
  }

  private choosePair(
    duels: readonly StrategicCombatSnapshot[],
    escaped: ReadonlySet<string>,
    now: number
  ): StrategicCombatSnapshot | undefined {
    const pairs = duels.filter(
      (duel) =>
        duel.winner === null && living(duel.attacker, escaped) && living(duel.defender, escaped)
    );
    const current = pairs.find((duel) => duelKey(duel) === this.pairId);
    if (current && now < this.nextShotAt) return current;
    const score = (duel: StrategicCombatSnapshot): number => {
      const shown = this.lastShown.get(duelKey(duel)) ?? now - 30;
      return 50 + intensity(duel) + Math.min(30, now - shown);
    };
    const selected = [...pairs].sort((a, b) => score(b) - score(a))[0];
    if (selected) {
      this.shot += 1;
      this.pairId = duelKey(selected);
      this.lastShown.set(this.pairId, now);
      this.nextShotAt = now + Math.max(3, Math.min(12, this.settings.interval));
    }
    return selected;
  }

  private focus(
    duels: readonly StrategicCombatSnapshot[],
    escaped: ReadonlySet<string>,
    viewport: { width: number; height: number; scale: number },
    now: number,
    lengthFor: (shipId: string) => number
  ): Focus | null {
    const ships = collectShips(duels);
    this.observe(duels, ships, escaped, now);
    const manual = this.settings.shipId ? ships.get(this.settings.shipId) : undefined;
    const follow = (ship: CinematicShip): Focus =>
      shipFocus(ship, viewport.scale, lengthFor(ship.shipId), now);
    if (manual && living(manual, escaped)) return follow(manual);
    const event = this.eventFocus(duels, ships, escaped, now);
    if (event) return event;
    const pair = this.choosePair(duels, escaped, now);
    if (pair) {
      if (this.shot % 3 === 2) return follow(pair.attacker);
      if (this.shot % 3 === 0) return follow(pair.defender);
      const { width, height, scale } = viewport;
      return pairFocus(pair.attacker, pair.defender, width, height, scale);
    }
    const survivor = [...ships.values()].find((ship) => living(ship, escaped));
    return survivor ? follow(survivor) : null;
  }

  update(
    camera: CombatCamera,
    duels: readonly StrategicCombatSnapshot[],
    escaped: ReadonlySet<string>,
    width: number,
    height: number,
    now: number,
    lengthFor: (shipId: string) => number = () => 60
  ): void {
    const arena = duels[0]?.arena;
    if (!this.active || !arena || width <= 0 || height <= 0) return;
    const scale = camera.scale(width, height, arena.width, arena.height) / camera.zoom;
    const focus = this.focus(duels, escaped, { width, height, scale }, now, lengthFor);
    const dt = Math.max(0, Math.min(0.12, now - this.lastFrameAt));
    this.lastFrameAt = now;
    if (!focus || scale <= 0) return;
    const blend = 1 - Math.exp(-dt * 3);
    const pose = camera.pose();
    const currentScale = scale * pose.zoom;
    const currentX = arena.width / 2 - pose.offsetX / currentScale;
    const currentY = arena.height / 2 - pose.offsetY / currentScale;
    const zoom = pose.zoom + (focus.zoom - pose.zoom) * blend;
    const x = currentX + (focus.x - currentX) * blend;
    const y = currentY + (focus.y - currentY) * blend;
    this.angle += ((this.settings.rotation ? focus.angle : 0) - this.angle) * blend;
    camera.restorePose({
      zoom,
      offsetX: (arena.width / 2 - x) * scale * zoom,
      offsetY: (arena.height / 2 - y) * scale * zoom,
    });
  }
}
