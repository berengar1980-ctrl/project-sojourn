import { isUncrewedDrone } from '../../core/security-drone';
import type { CombatAudio, CombatSound } from '../../systems/audio/game-audio-service';
import type { ShipHardpoints } from '../../core/ship-types';
import type { CombatCamera } from './combat-camera';
import { collectShips, type CinematicShip } from './cinematic/cinematic-events';
import type { StrategicCombatSnapshot } from '../../systems/combat/strategic-combat-types';

type Damage = Pick<CinematicShip, 'hullHp' | 'shieldHp' | 'subsystems'>;
type Source = { gain: number; pan: number };
type Cue = Source & { kind: CombatSound; priority: number; message: string };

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
  const name = ship.name || ship.id;
  const cue = (kind: CombatSound, priority: number, line: string): Cue => ({
    ...source,
    kind,
    priority,
    message: name + '  /  ' + line,
  });
  if (ship.hullHp <= 0) return cue('destruction', 10, 'Kontakt verloren.');
  if (
    ship.hullHp < old.hullHp &&
    ship.hullHp <= ship.hullMaxHp * 0.3 &&
    old.hullHp > ship.hullMaxHp * 0.3
  )
    return cue('hull', 8, 'Hülle kritisch! Schotten schließen!');
  if (ship.subsystems && old.subsystems) {
    if (ship.subsystems.engine < old.subsystems.engine)
      return cue('hull', 7, 'Treffer am Antrieb!');
    if (ship.subsystems.tractor < old.subsystems.tractor)
      return cue('hull', 6, 'Traktoremitter beschädigt!');
  }
  if (old.shieldHp > 0 && ship.shieldHp <= 0) return cue('shield', 5, 'Schilde ausgefallen!');
  if (ship.hullHp < old.hullHp) return cue('hull', 3, 'Hüllentreffer!');
  if (ship.shieldHp < old.shieldHp) return cue('shield', 1, 'Schilde unter Beschuss.');
  return;
}

/** One listener per viewport. Compare actual losses instead of replaying the impact history. */
export class CombatPresentation {
  private previous = new Map<string, Damage>();
  private sampled = -Infinity;
  private radioAt = -Infinity;
  private externalAt = -Infinity;
  private previousSignal = '';
  private previousOrder = '';
  private priority = 0;
  private message = '';
  private driveId = '';
  constructor(private readonly audio?: CombatAudio) {}

  reset(): void {
    this.previous.clear();
    this.externalAt = -Infinity;
    this.previousSignal = this.previousOrder = '';
    this.sampled = this.radioAt = -Infinity;
    this.message = this.driveId = '';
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
    mounts: (id: string) => ShipHardpoints | undefined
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
    this.radio(duels[0]!, hidden, now, replay);
    this.previous = next;
  }

  private radio(
    duel: StrategicCombatSnapshot,
    hidden: ReadonlySet<string>,
    now: number,
    replay: boolean
  ) {
    const { attacker: a, defender: b } = duel;
    const old = this.previous.get(a.id);
    const { connected, order, signal } = radioSignals(duel, hidden);
    const freshOrder = order !== this.previousOrder;
    const freshSignal = signal !== this.previousSignal;
    this.previousSignal = signal;
    this.previousOrder = order;
    if (replay || !old || !connected(a)) return;
    const hit = damageCue(a, old, { pan: 0, gain: 1 });
    const board = 'BORD / ' + (a.name || a.id) + ' · ';
    if (hit && hit.priority >= 5) this.emit('BORD / ' + hit.message, hit.priority, now);
    else if (freshOrder && order) this.emit(board + order, 4, now);
    else if (freshSignal && signal && now - this.externalAt >= 18 && now - this.radioAt >= 4) {
      this.emit('OFFENER KANAL / ' + (b.name || b.id) + ' · ' + signal, 2, now);
      this.externalAt = now;
    } else if (hit) this.emit('BORD / ' + hit.message, hit.priority, now);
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

  private emit(message: string, priority: number, now: number) {
    if (now - this.radioAt < 4 && (priority <= this.priority || now - this.radioAt < 1)) return;
    this.radioAt = now;
    this.priority = priority;
    this.message = message;
  }
  draw(ctx: CanvasRenderingContext2D, width: number, height: number, now: number): void {
    const age = now - this.radioAt;
    if (!this.message || age >= 2.6 || width < 180) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (2.6 - age) * 3);
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(4,12,16,0.82)';
    const w = Math.min(width - 32, ctx.measureText(this.message).width + 36);
    const y = height * 0.82;
    ctx.fillRect((width - w) / 2, y - 18, w, 26);
    ctx.fillStyle = this.priority >= 7 ? '#ffc294' : '#c2e8ee';
    ctx.fillText(this.message, width / 2, y, w - 18);
    ctx.restore();
  }
}

function radioSignals(duel: StrategicCombatSnapshot, hidden: ReadonlySet<string>) {
  const { attacker: a, defender: b, grapple } = duel;
  const connected = (s: CinematicShip) =>
    s.hullHp > 0 &&
    s.powerFault !== 'total' &&
    !hidden.has(s.id) &&
    !isUncrewedDrone(s.id, s.shipId);
  const live = connected(a) && b.hullHp > 0 && !hidden.has(b.id);
  const order = !live
    ? ''
    : a.tactic === 'flee'
      ? 'Rückzug. Löst euch vom Gegner.'
      : a.ramPhase === 'flank'
        ? 'Seitlich ansetzen. Rammstoß vorbereiten.'
        : a.ramPhase === 'impact'
          ? 'Rammkurs. Alle Mann sichern!'
          : '';
  const signal =
    !live || !connected(b)
      ? ''
      : grapple?.owner === 'defender' && grapple.success && grapple.resolved
        ? 'Die Leine sitzt. Legt die Waffen nieder.'
        : a.tractorLocked &&
            a.tactic === 'flee' &&
            b.tractorRangeMeters > 0 &&
            duel.beams?.some((beam) => beam.owner === 'defender' && beam.kind === 'tractor')
          ? 'Ihr hängt an unserem Strahl. Stellt den Antrieb ab.'
          : '';
  return { connected, order, signal };
}
