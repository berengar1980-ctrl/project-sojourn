import { CombatRadio, type RadioMessage } from './combat-radio';
import type { RadioDamage } from './combat-radio-impacts';
import type { CombatAudio, CombatSound } from '../../systems/audio/game-audio-service';
import type { ShipHardpoints } from '../../core/ship-types';
import type { CombatCamera } from './combat-camera';
import { collectShips, type CinematicShip } from './cinematic/cinematic-events';
import type { StrategicCombatSnapshot } from '../../systems/combat/strategic-combat-types';

type Damage = RadioDamage;
type Source = { gain: number; pan: number };
type Cue = Source & { kind: CombatSound; priority: number };

export function listenerPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  angle: number
): Source {
  const dx = x - width / 2,
    dy = y - height / 2;
  const pan = ((dx * Math.cos(angle) - dy * Math.sin(angle)) * 2) / width;
  const vertical = ((dx * Math.sin(angle) + dy * Math.cos(angle)) * 2) / height;
  const gain = 1 / (1 + 1.6 * (pan * pan + vertical * vertical));
  return { gain, pan: Math.max(-1, Math.min(1, pan)) };
}

function damageCue(ship: CinematicShip, old: Damage, source: Source): Cue | undefined {
  if (old.hullHp <= 0) return;
  const cue = (kind: CombatSound, priority: number): Cue => ({ ...source, kind, priority });
  if (ship.hullHp <= 0) return cue('destruction', 10);
  if (
    ship.hullHp < old.hullHp &&
    ship.hullHp <= ship.hullMaxHp * 0.3 &&
    old.hullHp > ship.hullMaxHp * 0.3
  )
    return cue('hull', 8);
  if (ship.subsystems && old.subsystems) {
    if (ship.subsystems.engine < old.subsystems.engine) return cue('hull', 7);
    if (ship.subsystems.tractor < old.subsystems.tractor) return cue('hull', 6);
  }
  if (old.shieldHp > 0 && ship.shieldHp <= 0) return cue('shield', 5);
  if (ship.hullHp < old.hullHp) return cue('hull', 3);
  if (ship.shieldHp < old.shieldHp) return cue('shield', 1);
  return;
}

/** One listener per viewport. Compare actual losses instead of replaying the impact history. */
export class CombatPresentation {
  private previous = new Map<string, Damage>();
  private sampled = -Infinity;
  private radio = new CombatRadio();
  private driveId = '';
  constructor(private readonly audio?: CombatAudio) {}

  reset(newEncounter = true): void {
    this.previous.clear();
    if (newEncounter) this.radio = new CombatRadio();
    else this.radio.silence();
    this.sampled = -Infinity;
    this.driveId = '';
    if (this.audio) {
      this.audio.drive = null;
      this.audio.silenceDrive = false;
    }
  }

  update(
    duels: readonly StrategicCombatSnapshot[],
    hidden: ReadonlySet<string>,
    camera: CombatCamera,
    width: number,
    height: number,
    angle: number | null,
    now: number,
    replay: boolean,
    mounts: (id: string) => ShipHardpoints | undefined,
    teams: Readonly<Record<string, string>> = {}
  ): void {
    const arena = duels[0]?.arena;
    if (!arena || width <= 0 || height <= 0 || now - this.sampled < 1 / 12) return;
    this.sampled = now;
    let best: Cue | undefined;
    let drive: CinematicShip | undefined;
    let strength = 0;
    let gain = 0;
    const next = new Map<string, Damage>();
    for (const ship of collectShips(duels).values()) {
      if (hidden.has(ship.id)) continue;
      next.set(ship.id, {
        hullHp: ship.hullHp,
        shieldHp: ship.shieldHp,
        subsystems: ship.subsystems,
        shieldImpacts: ship.shieldImpacts,
      });
      if (replay) continue;
      const point = camera.project(ship.position, width, height, arena.width, arena.height);
      const source = listenerPosition(point.x, point.y, width, height, angle ?? 0);
      if (source.gain < 0.12) continue;
      best = this.select(best, ship, source);
      const score = source.gain * (ship.id === this.driveId ? 1.18 : 1);
      if (angle !== null && ship.hullHp > 0 && score > strength && mounts(ship.shipId)) {
        strength = score;
        gain = source.gain;
        drive = ship;
      }
    }
    this.mix(drive, gain, mounts, angle !== null || replay);
    if (best) this.audio?.play(best.kind, best.gain, best.pan);
    this.radio.update(duels, teams, hidden, this.previous, now, replay);
    this.previous = next;
  }

  private select(best: Cue | undefined, ship: CinematicShip, source: Source): Cue | undefined {
    const old = this.previous.get(ship.id);
    const cue = old && damageCue(ship, old, source);
    return cue && (!best || cue.priority * cue.gain > best.priority * best.gain) ? cue : best;
  }

  private mix(
    ship: CinematicShip | undefined,
    gain: number,
    mounts: (id: string) => ShipHardpoints | undefined,
    cinema: boolean
  ): void {
    if (!this.audio) return;
    this.driveId = ship?.id ?? '';
    const hardpoints = ship && mounts(ship.shipId);
    this.audio.drive = ship && hardpoints ? { state: ship, hardpoints, gain } : null;
    this.audio.silenceDrive = cinema && !this.audio.drive;
  }

  radioMessage(now: number): RadioMessage | null {
    return this.radio.current(now);
  }
}
