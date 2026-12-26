export interface DustPoint {
  readonly x: number;
  readonly y: number;
}

export interface DustShip {
  readonly id: string;
  readonly position: DustPoint;
  readonly headingRadians: number;
  readonly nominalLengthMeters: number;
  readonly velocity?: DustPoint;
  readonly longitudinalThrust?: number;
  readonly lateralThrust?: number;
  readonly cruiseThrust?: boolean;
}

export interface FieldDustCloud {
  readonly position: DustPoint;
  readonly radius: number;
  readonly angle: number;
  readonly seed: number;
}

export interface DustWakePuff {
  readonly position: DustPoint;
  readonly drift: DustPoint;
  readonly radius: number;
  readonly opacity: number;
  readonly angle: number;
  readonly born: number;
  readonly seed: number;
}

interface ShipTrail {
  position: DustPoint;
  carry: number;
  lastSeen: number;
}

const SAMPLE_SECONDS = 0.13;
export const DUST_WAKE_LIFETIME = 5.5;
const MAX_PUFFS = 144;

export function dustDensityAt(point: DustPoint, clouds: readonly FieldDustCloud[]): number {
  let clear = 1;
  for (const cloud of clouds) {
    const dx = point.x - cloud.position.x;
    const dy = point.y - cloud.position.y;
    const c = Math.cos(cloud.angle);
    const s = Math.sin(cloud.angle);
    const distance = Math.hypot(dx * c + dy * s, (-dx * s + dy * c) / 0.72) / cloud.radius;
    const density = Math.max(0, 1 - distance / 1.15);
    clear *= 1 - density * density;
  }
  return 1 - clear;
}

function exhaust(ship: DustShip): DustPoint {
  const forward = ship.longitudinalThrust || (ship.cruiseThrust ? 0.45 : 0);
  const lateral = ship.lateralThrust ?? 0;
  const c = Math.cos(ship.headingRadians);
  const s = Math.sin(ship.headingRadians);
  return { x: -c * forward + s * lateral, y: -s * forward - c * lateral };
}

function trailMotion(ship: DustShip, old: ShipTrail, dt: number): DustPoint {
  const dx = ship.position.x - old.position.x;
  const dy = ship.position.y - old.position.y;
  // A discontinuous view update must not paint a trail across the map.
  if (Math.hypot(dx, dy) > Math.max(600, ship.nominalLengthMeters * 12)) return { x: 0, y: 0 };
  return ship.velocity ?? { x: dx / dt, y: dy / dt };
}

/** Presentation-only dust entrained by a hull, then released into world-space. */
export class FieldDustWake {
  private readonly trails = new Map<string, ShipTrail>();
  private puffs: DustWakePuff[] = [];
  private lastSample = -Infinity;
  private serial = 0;

  advance(time: number, ships: readonly DustShip[], clouds: readonly FieldDustCloud[]): void {
    if (time - this.lastSample < SAMPLE_SECONDS) return;
    const dt = time - this.lastSample;
    this.lastSample = time;
    this.puffs = this.puffs.filter((puff) => time - puff.born < DUST_WAKE_LIFETIME);
    for (const ship of ships) this.sample(ship, clouds, time, dt);
    for (const [id, trail] of this.trails) {
      if (time - trail.lastSeen > 2) this.trails.delete(id);
    }
    if (this.puffs.length > MAX_PUFFS) this.puffs.splice(0, this.puffs.length - MAX_PUFFS);
  }

  private sample(
    ship: DustShip,
    clouds: readonly FieldDustCloud[],
    time: number,
    dt: number
  ): void {
    const density = dustDensityAt(ship.position, clouds);
    const previous = this.trails.get(ship.id);
    const carry = Math.max(density, (previous?.carry ?? 0) * Math.exp(-dt / 2.4));
    const trail = { position: { ...ship.position }, carry, lastSeen: time };
    this.trails.set(ship.id, trail);
    if (!previous || dt > 0.8 || carry < 0.025) return;
    const motion = trailMotion(ship, previous, dt);
    const speed = Math.hypot(motion.x, motion.y);
    const jet = exhaust(ship);
    const jetStrength = Math.hypot(jet.x, jet.y);
    const length = Math.max(12, ship.nominalLengthMeters);
    if (speed < 2 && jetStrength < 0.06) return;
    const direction =
      speed > 2
        ? { x: motion.x / speed, y: motion.y / speed }
        : { x: -jet.x / jetStrength, y: -jet.y / jetStrength };
    const intensity = Math.min(1, speed / (length * 0.9) + jetStrength * 0.6);
    this.puffs.push({
      position: {
        x: ship.position.x - direction.x * length * 0.52 + jet.x * length * 0.2,
        y: ship.position.y - direction.y * length * 0.52 + jet.y * length * 0.2,
      },
      drift: {
        x: motion.x * 0.17 + jet.x * length * 0.19,
        y: motion.y * 0.17 + jet.y * length * 0.19,
      },
      radius: length * (0.72 + intensity * 0.6),
      opacity: Math.min(1, Math.sqrt(carry) * intensity * 0.88),
      angle: Math.atan2(direction.y, direction.x),
      born: time,
      seed: this.serial++,
    });
  }

  visiblePuffs(): readonly DustWakePuff[] {
    return this.puffs;
  }
}
