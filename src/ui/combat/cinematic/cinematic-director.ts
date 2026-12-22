import { ActionTracker, actionRock } from './cinematic-action';
import type { CombatCamera, CombatCameraPose } from '../combat-camera';
import type {
  CombatPoint,
  StrategicCombatSnapshot,
} from '../../../systems/combat/strategic-combat-types';
import {
  CinematicEvents,
  trackedMissile,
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
  readonly live?: boolean;
  readonly mode?: CinematicMode;
  readonly shake?: boolean;
}

export type CinematicMode = 'balanced' | 'action' | 'documentary' | 'epic';

const STYLES = {
  balanced: { duration: 1, motion: 3, roll: 1, shake: 1 },
  action: { duration: 0.65, motion: 5, roll: 1.3, shake: 1.5 },
  documentary: { duration: 1.8, motion: 1.6, roll: 0.35, shake: 0 },
  epic: { duration: 1.5, motion: 1.35, roll: 0.65, shake: 0.4 },
} as const;

const DEFAULT_SETTINGS: CinematicSettings = { interval: 5.5, rotation: true, shipId: null };

interface Viewport {
  readonly width: number;
  readonly height: number;
  readonly scale: number;
}

interface Subject extends CombatPoint {
  readonly radius: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function frameSubjects(subjects: readonly Subject[], viewport: Viewport): Focus {
  const left = Math.min(...subjects.map((s) => s.x - s.radius));
  const right = Math.max(...subjects.map((s) => s.x + s.radius));
  const top = Math.min(...subjects.map((s) => s.y - s.radius));
  const bottom = Math.max(...subjects.map((s) => s.y + s.radius));
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    zoom: clamp(
      Math.min(
        (viewport.width * 0.68) / Math.max(1, (right - left) * viewport.scale),
        (viewport.height * 0.56) / Math.max(1, (bottom - top) * viewport.scale)
      ),
      0.45,
      8
    ),
    angle: 0,
  };
}

function subject(ship: CinematicShip, length: number, lookAhead = 0): Subject {
  const velocity = ship.velocity ?? { x: 0, y: 0 };
  const speed = Math.hypot(velocity.x, velocity.y);
  const lead = Math.min(speed * lookAhead, length * 0.5);
  const factor = speed > 0 ? lead / speed : 0;
  return {
    x: ship.position.x + velocity.x * factor,
    y: ship.position.y + velocity.y * factor,
    radius: Math.max(70, length * 0.6),
  };
}

function shipFocus(
  ship: CinematicShip,
  viewport: Viewport,
  length: number,
  now: number,
  detail = false
): Focus {
  const heading = ship.headingRadians || 0;
  const large = length >= 400;
  const predicted = subject(ship, length, large ? 0.35 : 0.7);
  const drift = Math.sin(now * (large ? 0.25 : 0.45)) * length * (detail ? 0.3 : 0.08);
  const lead = detail ? drift : Math.min(160, length * 0.25) + drift;
  const framed = frameSubjects([subject(ship, length)], viewport);
  const targetPixels = detail ? viewport.height * 0.72 : viewport.height * 0.32;
  const targetZoom = targetPixels / Math.max(1, length * viewport.scale);
  return {
    x: predicted.x + Math.cos(heading) * lead,
    y: predicted.y + Math.sin(heading) * lead,
    zoom: clamp(targetZoom, 0.45, detail ? 8 : framed.zoom),
    angle: Math.sin(heading + now * (large ? 0.15 : 0.35)) * (large ? 0.07 : 0.12),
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
  private eventStarted = 0;
  private missileCooldownUntil = 0;
  private lastShotKey = '';
  private lastEventKey = '';
  private eventSerial = 0;
  private missileLast: CombatPoint | null = null;
  private readonly events = new CinematicEvents();
  private readonly lastShown = new Map<string, number>();
  private settings = DEFAULT_SETTINGS;
  angle = 0;
  highlight = 0;
  replayRate = 0.5;
  private readonly action = new ActionTracker();
  private actionKey = '';
  private lastHighlight = -Infinity;

  private markHighlight(now: number, rate: number) {
    if (now - this.lastHighlight < 4 && rate >= this.replayRate) return;
    this.highlight++;
    this.replayRate = rate;
    this.lastHighlight = now;
  }

  get replayEnabled(): boolean {
    return this.settings.replay === true;
  }

  get active(): boolean {
    return this.original !== null;
  }

  configure(settings: CinematicSettings): void {
    this.settings = settings;
    this.action.reset();
    this.event = null;
    this.actionKey = '';
    this.nextShotAt = 0;
  }

  start(camera: CombatCamera, now: number): void {
    if (this.active) return;
    this.original = camera.pose();
    this.lastFrameAt = now - 1 / 60;
    this.nextShotAt = now;
    this.shot = 0;
    this.highlight = 0;
    this.lastHighlight = -Infinity;
    this.action.reset();
    this.actionKey = '';
    this.pairId = null;
    this.event = null;
    this.missileLast = null;
    this.missileCooldownUntil = 0;
    this.lastShotKey = '';
    this.lastEventKey = '';
    this.eventSerial = 0;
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
    if (
      event.kind === 'missile' &&
      (now < this.missileCooldownUntil || (this.action.current?.until ?? 0) > now)
    )
      return;
    if (this.settings.shipId) return;
    this.event = event;
    this.eventStarted = now;
    this.eventSerial += 1;
    this.action.current = null;
    if (event.priority >= 70)
      this.markHighlight(
        now,
        event.kind === 'destruction' ? 0.35 : event.kind === 'ram' ? 0.4 : 0.6
      );
    const durations = { destruction: 6, ram: 4, mine: 3.5, shield: 3.5, missile: 8, critical: 4 };
    this.eventUntil = now + durations[event.kind];
    if (event.kind === 'missile') this.missileCooldownUntil = now + 14;
    this.missileLast = event.position;
  }

  private eventFocus(
    duels: readonly StrategicCombatSnapshot[],
    ships: ReadonlyMap<string, CinematicShip>,
    escaped: ReadonlySet<string>,
    now: number,
    viewport: Viewport,
    lengthFor: (shipId: string) => number
  ): Focus | null {
    const event = this.event;
    if (!event || now >= this.eventUntil) return null;
    if (event.kind === 'missile') {
      return this.missileFocus(event, duels, now, viewport, lengthFor);
    }
    if (event.shipId && escaped.has(event.shipId)) return null;
    const ship = event.shipId ? ships.get(event.shipId) : undefined;
    const length = ship ? lengthFor(ship.shipId) : 60;
    const focus = frameSubjects(
      [{ ...(ship?.position ?? event.position), radius: Math.max(90, length * 0.7) }],
      viewport
    );
    const elapsed = now - this.eventStarted;
    const zoomOut = event.kind === 'destruction' ? Math.min(0.55, elapsed * 0.09) : 0;
    return { ...focus, zoom: Math.max(0.45, focus.zoom * (1 - zoomOut)) };
  }

  private missileFocus(
    event: CinematicEvent,
    duels: readonly StrategicCombatSnapshot[],
    now: number,
    viewport: Viewport,
    lengthFor: (shipId: string) => number
  ): Focus {
    if (event.missileId === undefined)
      return this.missileImpactFocus(event, undefined, now, viewport);
    const { duel, missile } = trackedMissile(event, duels);
    if (!duel || !missile) return this.missileImpactFocus(event, duel, now, viewport);
    this.missileLast = missile.position;
    if (this.event && event.duelId !== duelKey(duel))
      this.event = { ...event, duelId: duelKey(duel) };
    const target = missile.targetShipId
      ? collectShips(duels).get(missile.targetShipId)
      : missile.owner === 'attacker'
        ? duel.defender
        : duel.attacker;
    if (!target || target.hullHp <= 0) return { ...missile.position, zoom: 8, angle: 0 };
    const distance = Math.hypot(
      target.position.x - missile.position.x,
      target.position.y - missile.position.y
    );
    const length = lengthFor(target.shipId);
    const projectile = { ...missile.position, radius: 65 };
    if (distance < Math.max(500, length * 3)) {
      return frameSubjects([projectile, subject(target, length)], viewport);
    }
    return { ...missile.position, zoom: 8, angle: 0 };
  }

  private missileImpactFocus(
    event: CinematicEvent,
    duel: StrategicCombatSnapshot | undefined,
    now: number,
    viewport: Viewport
  ): Focus {
    if (this.missileLast) {
      this.eventUntil = Math.min(this.eventUntil, now + 1.4);
      const impact = duel?.lastImpact;
      const last = this.missileLast;
      const distance = impact
        ? Math.hypot(impact.position.x - last.x, impact.position.y - last.y)
        : Infinity;
      const hit =
        impact?.weaponKind === 'missile' &&
        !impact.mineBlast &&
        !impact.source &&
        distance < 200 &&
        (!impact.targetShipId || impact.targetShipId === event.targetId);
      const point = hit ? impact.position : last;
      this.event = { kind: 'missile', priority: 60, position: point };
      this.missileLast = null;
    }
    const point = this.event?.position ?? event.position;
    return frameSubjects([{ ...point, radius: 100 }], viewport);
  }

  private shotChanged(now: number): boolean {
    const eventKey =
      this.event && now < this.eventUntil && !this.settings.shipId ? String(this.eventSerial) : '';
    const shotKey = this.settings.shipId ?? (this.actionKey || String(this.shot));
    const changed = shotKey !== this.lastShotKey || eventKey !== this.lastEventKey;
    this.lastShotKey = shotKey;
    this.lastEventKey = eventKey;
    return changed;
  }

  private impactShake(now: number, strength: number): number {
    if (this.settings.shake === false || !this.lastEventKey) return 0;
    if (!this.event || this.event.priority < 80) return 0;
    return Math.max(0, 1 - (now - this.eventStarted) / 0.65) * strength * 2;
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
      const style = STYLES[this.settings.mode ?? 'balanced'];
      const sizeFactor = this.shot % 6 === 5 ? 1.3 : 1;
      this.nextShotAt = now + clamp(this.settings.interval * style.duration * sizeFactor, 2.5, 18);
    }
    return selected;
  }

  private actionFocus(
    duels: readonly StrategicCombatSnapshot[],
    ships: ReadonlyMap<string, CinematicShip>,
    hidden: ReadonlySet<string>,
    now: number,
    viewport: Viewport,
    lengthFor: (id: string) => number
  ): Focus | null {
    if (this.settings.live || this.settings.shipId) return null;
    const scene = this.action.choose(duels, hidden, now, lengthFor);
    if (!scene) return null;
    const a = ships.get(scene.first);
    const b = ships.get(scene.second);
    const rock = actionRock(scene, duels);
    if (
      !a ||
      !living(a, hidden) ||
      (!rock && (!b || !living(b, hidden))) ||
      (scene.rock && !rock)
    ) {
      this.action.current = null;
      return null;
    }
    const length = lengthFor(a.shipId);
    const other = rock
      ? { ...rock.position, radius: rock.radius + 35 }
      : subject(b!, lengthFor(b!.shipId), 0.25);
    const target = rock?.position ?? b!.position;
    const gap = Math.hypot(a.position.x - target.x, a.position.y - target.y);
    const clearance = length / 2 + (rock?.radius ?? lengthFor(b!.shipId) / 2);
    if (
      (scene.kind === 'pass' || scene.kind === 'ramRun' || rock) &&
      this.action.nearMiss(gap, clearance)
    )
      this.markHighlight(now, 0.55);
    this.actionKey = scene.kind + scene.first + scene.second;
    return frameSubjects([subject(a, length, 0.25), other], viewport);
  }

  private focus(
    duels: readonly StrategicCombatSnapshot[],
    escaped: ReadonlySet<string>,
    viewport: Viewport,
    now: number,
    lengthFor: (shipId: string) => number
  ): Focus | null {
    const ships = collectShips(duels);
    this.actionKey = '';
    if (!this.settings.live) this.observe(duels, ships, escaped, now);
    const manual = this.settings.shipId ? ships.get(this.settings.shipId) : undefined;
    const follow = (ship: CinematicShip, detail = false): Focus =>
      shipFocus(ship, viewport, lengthFor(ship.shipId), now, detail);
    if (manual && living(manual, escaped)) return follow(manual);
    const event = this.eventFocus(duels, ships, escaped, now, viewport, lengthFor);
    if (event) return event;
    const action = this.actionFocus(duels, ships, escaped, now, viewport, lengthFor);
    if (action) return action;
    const pair = this.choosePair(duels, escaped, now);
    if (pair) {
      const shot = this.shot % 6;
      if (shot === 2) return follow(pair.attacker);
      if (shot === 3) return follow(pair.defender);
      const a = subject(pair.attacker, lengthFor(pair.attacker.shipId), 0.35);
      const b = subject(pair.defender, lengthFor(pair.defender.shipId), 0.35);
      if (shot === 4 || (this.shot === 1 && ships.size >= 6)) {
        const group = [...ships.values()].filter((ship) => living(ship, escaped));
        if (group.length > 2) {
          const subjects = group.map((ship) => subject(ship, lengthFor(ship.shipId)));
          return frameSubjects(subjects, viewport);
        }
      }
      if (shot === 5) {
        const large =
          lengthFor(pair.attacker.shipId) >= lengthFor(pair.defender.shipId)
            ? pair.attacker
            : pair.defender;
        return follow(large, true);
      }
      if (shot === 0) {
        const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const distance = (point: CombatPoint): number =>
          Math.hypot(point.x - center.x, point.y - center.y);
        const rock = [...(pair.arena.asteroids ?? [])]
          .filter((candidate) => distance(candidate.position) < 500)
          .sort((left, right) => distance(left.position) - distance(right.position))[0];
        if (rock) {
          return frameSubjects([a, b, { ...rock.position, radius: rock.radius }], viewport);
        }
      }
      const focus = frameSubjects([a, b], viewport);
      return {
        ...focus,
        angle: Math.sin(Math.atan2(b.y - a.y, b.x - a.x) + now * 0.2) * 0.08,
      };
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
    const style = STYLES[this.settings.mode ?? 'balanced'];
    const blend = 1 - Math.exp(-dt * style.motion);
    const pose = camera.pose();
    const currentScale = scale * pose.zoom;
    const currentX = arena.width / 2 - pose.offsetX / currentScale;
    const currentY = arena.height / 2 - pose.offsetY / currentScale;
    const changed = this.shotChanged(now);
    const travel = Math.hypot(focus.x - currentX, focus.y - currentY) * currentScale;
    const cut = changed && travel > Math.min(width, height) * 0.8;
    const move = cut ? 1 : blend;
    const zoom = pose.zoom + (focus.zoom - pose.zoom) * move;
    const shake = this.impactShake(now, style.shake);
    const x = currentX + (focus.x - currentX) * move + (Math.sin(now * 71) * shake) / currentScale;
    const y = currentY + (focus.y - currentY) * move + (Math.cos(now * 83) * shake) / currentScale;
    this.angle += ((this.settings.rotation ? focus.angle * style.roll : 0) - this.angle) * move;
    if (!this.settings.rotation) this.angle = 0;
    camera.restorePose({
      zoom,
      offsetX: (arena.width / 2 - x) * scale * zoom,
      offsetY: (arena.height / 2 - y) * scale * zoom,
    });
  }
}
