import type { StrategicCombatSnapshot } from '../../systems/combat/strategic-combat-types';
import type { ShipHardpoints } from '../../core/ship-types';
import { projectHardpoint, type ShipScreenGeometry } from '../ships/ship-hardpoint-projector';
import { wispVisibility } from '../space/wisp-textures';
import { paintDamageSmoke, smokeVentVelocity } from '../ships/damage-smoke';
import { drawHullMask, scarLocalScreen, scarUV } from './combat-hull-mask';

type Fighter = Pick<
  StrategicCombatSnapshot['attacker'],
  'id' | 'position' | 'velocity' | 'hullHp' | 'hullMaxHp' | 'hullScars'
> &
  Partial<Pick<StrategicCombatSnapshot['attacker'], 'subsystems' | 'tractorRangeMeters'>>;
type Point = { x: number; y: number };
interface Particle extends Point {
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  angle: number;
  seed: number;
  kind: 'smoke' | 'fire' | 'metal' | 'spark';
}

export class CombatHullParticles {
  private particles: Particle[] = [];
  private latest = 0;
  private clock = 0;
  private seed = 173;
  private emission = 0;

  private random(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  private spawn(
    origin: Point,
    velocity: Point,
    angle: number,
    kind: Particle['kind'],
    severity: number
  ): void {
    if (this.particles.length >= 180) return;
    const r = this.random();
    const speed = kind === 'metal' ? 12 + severity * 34 : kind === 'spark' ? 28 : 4;
    const direction = angle + (this.random() - 0.5) * 1.8;
    const motion =
      kind === 'smoke'
        ? smokeVentVelocity(velocity, angle, severity, () => this.random())
        : {
            x: velocity.x + Math.cos(direction) * speed,
            y: velocity.y + Math.sin(direction) * speed,
          };
    this.particles.push({
      ...origin,
      vx: motion.x,
      vy: motion.y,
      age: 0,
      life: kind === 'metal' ? 2 + r * 3 : kind === 'smoke' ? 1.5 + r * 2 : 0.25 + r * 0.5,
      size: kind === 'smoke' ? 2.4 + r * 3.2 : kind === 'metal' ? 0.6 + severity * r * 2 : 0.7 + r,
      angle: kind === 'smoke' ? direction : r * Math.PI * 2,
      seed: r,
      kind,
    });
  }

  update(
    ctx: CanvasRenderingContext2D,
    ship: Fighter,
    geometry: ShipScreenGeometry,
    image: HTMLImageElement | null,
    hardpoints: ShipHardpoints | undefined,
    length: number,
    now: number,
    scale: number
  ): void {
    const scars = ship.hullScars ?? [];
    const dt = this.clock ? Math.min(0.05, Math.max(0, now - this.clock)) : 0;
    this.clock = now;
    if (ship.hullHp >= ship.hullMaxHp) {
      this.latest = 0;
      this.particles = [];
      return;
    }
    const cos = Math.cos(geometry.angle);
    const sin = Math.sin(geometry.angle);
    const previousLatest = this.latest;
    this.emission += dt * 12;
    const emit = Math.floor(this.emission);
    this.emission -= emit;
    for (const scar of scars) {
      this.latest = Math.max(this.latest, scar.id);
      const fresh = scar.id > previousLatest;
      if (!fresh && (emit === 0 || scar.severity < 0.38)) continue;
      const uv = scarUV(scar, length, geometry.width / geometry.height, image, hardpoints);
      if (!uv) continue;
      const local = scarLocalScreen(uv, geometry, hardpoints);
      const origin = {
        x: ship.position.x + (local.x * cos - local.y * sin) / Math.max(scale, 0.0001),
        y: ship.position.y + (local.x * sin + local.y * cos) / Math.max(scale, 0.0001),
      };
      const angle = Math.atan2(origin.y - ship.position.y, origin.x - ship.position.x);
      if (fresh) {
        const count = 2 + Math.floor(scar.severity * 10);
        for (let i = 0; i < count; i += 1) {
          this.spawn(
            origin,
            ship.velocity,
            angle,
            scar.severity > 0.28 && i % 2 === 0 ? 'metal' : 'spark',
            scar.severity
          );
        }
      }
      if (scar.severity >= 0.38) {
        for (let i = 0; i < emit; i += 1) {
          this.spawn(
            origin,
            ship.velocity,
            angle,
            !image && scar.severity >= 0.65 && this.random() < 0.48 ? 'fire' : 'smoke',
            scar.severity
          );
        }
      }
    }
    const visible = wispVisibility(ctx);
    let alive = 0;
    for (const p of this.particles) {
      if (p.age >= p.life) continue;
      this.particles[alive++] = p;
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      this.paint(ctx, p, ship.position, geometry, scale, visible);
    }
    this.particles.length = alive;
  }

  private paint(
    ctx: CanvasRenderingContext2D,
    p: Particle,
    center: Point,
    geometry: ShipScreenGeometry,
    scale: number,
    visible: ReturnType<typeof wispVisibility>
  ): void {
    const point = {
      x: geometry.center.x + (p.x - center.x) * scale,
      y: geometry.center.y + (p.y - center.y) * scale,
    };
    if (p.kind === 'smoke') {
      paintDamageSmoke(ctx, point, p.size * scale, p.age / p.life, p.angle, p.seed, visible);
      return;
    }
    const alpha = Math.max(0, 1 - p.age / p.life);
    const radius = Math.max(0.55, p.size * scale);
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.globalAlpha = alpha;
    if (p.kind === 'metal') {
      ctx.rotate(p.angle + p.age * 4);
      ctx.fillStyle = '#a4a8aa';
      ctx.beginPath();
      ctx.moveTo(-radius, -radius * 0.3);
      ctx.lineTo(radius * 0.4, -radius);
      ctx.lineTo(radius, radius * 0.35);
      ctx.lineTo(-radius * 0.4, radius);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = p.kind === 'fire' ? '#ff8427' : '#ffe4a8';
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Vent at the real mount, including ships whose hull has no scar yet. */
export function drawSubsystemLeaks(
  ctx: CanvasRenderingContext2D,
  geometry: ShipScreenGeometry,
  hardpoints: ShipHardpoints,
  health: NonNullable<Fighter['subsystems']>,
  now: number,
  tractorFitted = true
): void {
  if (geometry.width < 18 || health.maximum <= 0) return;
  for (const key of ['engine', 'tractor'] as const) {
    if (key === 'tractor' && !tractorFitted) continue;
    const severity = 1 - health[key] / health.maximum;
    if (severity <= 0) continue;
    const mount = key === 'engine' ? hardpoints.engines[0] : hardpoints.tractorBeams?.[0];
    if (!mount) continue;
    const origin = projectHardpoint(mount, hardpoints, geometry);
    const angle = Math.atan2(origin.y - geometry.center.y, origin.x - geometry.center.x);
    const size = Math.min(48, geometry.width * 0.26) * (0.35 + 0.65 * severity);
    ctx.save();
    ctx.translate(origin.x, origin.y);
    ctx.rotate(angle);
    for (let i = 0; i < 6; i++) {
      const phase = (now * (i === 0 ? 3.7 : 1.55) + i * 0.37) % 1;
      const spark = i === 0 || i === 3;
      ctx.globalAlpha = (1 - phase) * (spark ? 0.95 : 0.38) * (0.35 + 0.65 * severity);
      ctx.fillStyle = spark ? (key === 'engine' ? '#ffb25b' : '#79e5ff') : '#b9dbe5';
      const x = size * phase;
      const y = x * Math.sin(i * 2.4 + now) * 0.38;
      if (spark) ctx.fillRect(x, y, Math.max(2, size * 0.15), 1.4);
      else {
        ctx.beginPath();
        ctx.arc(x, y, 1 + x * 0.21, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

export function drawCombatDamageParticles(
  context: CanvasRenderingContext2D,
  combatant: Fighter,
  geometry: ShipScreenGeometry,
  particlesById: Map<string, CombatHullParticles>,
  now: number,
  image: HTMLImageElement | null,
  hardpoints: ShipHardpoints | undefined,
  length: number,
  scale: number
): void {
  if (hardpoints && combatant.subsystems)
    drawSubsystemLeaks(
      context,
      geometry,
      hardpoints,
      combatant.subsystems,
      now,
      combatant.tractorRangeMeters !== 0
    );
  const scars = combatant.hullScars ?? [];
  if (!scars.length && !particlesById.has(combatant.id)) return;
  drawHullMask(context, image, geometry, hardpoints, scars, length, now);
  let particles = particlesById.get(combatant.id);
  if (!particles) {
    particles = new CombatHullParticles();
    particlesById.set(combatant.id, particles);
  }
  particles.update(context, combatant, geometry, image, hardpoints, length, now, scale);
}

/** The same effects on the non-combat field renderer. */
export function drawFieldHullDamage(
  ctx: CanvasRenderingContext2D,
  ship: {
    readonly position: Point;
    readonly velocity?: Point;
    readonly nominalLengthMeters: number;
    readonly hullScars?: Fighter['hullScars'];
    readonly hullHp?: number;
    readonly hullMaxHp?: number;
    readonly spriteUrl: string;
  },
  geometry: ShipScreenGeometry,
  particles: Map<string, CombatHullParticles>,
  now: number,
  image: HTMLImageElement,
  hardpoints: ShipHardpoints
): void {
  const max = ship.hullMaxHp ?? 1;
  drawCombatDamageParticles(
    ctx,
    {
      id: ship.spriteUrl,
      position: ship.position,
      velocity: ship.velocity ?? { x: 0, y: 0 },
      hullHp: ship.hullHp ?? max,
      hullMaxHp: max,
      hullScars: ship.hullScars ?? [],
    },
    geometry,
    particles,
    now,
    image,
    hardpoints,
    ship.nominalLengthMeters,
    geometry.width / ship.nominalLengthMeters
  );
}
