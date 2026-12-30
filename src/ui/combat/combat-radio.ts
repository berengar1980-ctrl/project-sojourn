import { isUncrewedDrone } from '../../core/security-drone';
import type { CombatRadioCrewMember } from '../../core/crew-types';
import type { ShipStationSkill } from '../../core/ship-types';
import type { StrategicCombatSnapshot as Duel } from '../../systems/combat/strategic-combat-types';
import { personalRadioLines, type RadioEvent } from './combat-radio-lines';
import {
  radioDamageCause,
  RadioImpactTracker,
  type RadioDamage,
  type DamageCause,
} from './combat-radio-impacts';

type Ship = Duel['attacker'];
type Channel = 'BORD' | 'VERBAND' | 'OFFENER KANAL';
type Role = ShipStationSkill | 'captain';
type Transmission = {
  key: RadioEvent;
  priority: number;
  channel: Channel;
  sender: Ship;
  role: Role;
  repeatAfter: number;
  detail?: string;
};
export interface RadioMessage {
  readonly channel: Channel;
  readonly side: 'player' | 'opponent';
  readonly ship: string;
  readonly speaker: string;
  readonly position: string;
  readonly portrait: string | null;
  readonly line: string;
  readonly priority: number;
  readonly at: number;
}

const ROLE_LABELS: Record<ShipStationSkill, string> = {
  piloting: 'Steuerstand',
  engineering: 'Maschinenraum',
  weapons: 'Feuerleitung',
  sensors: 'Sensorik',
  mining: 'Förderdeck',
  salvage: 'Bergungsdeck',
  logistics: 'Logistik',
};

function connected(ship: Ship, hidden: ReadonlySet<string>) {
  return (
    ship.hullHp > 0 &&
    ship.radioCrew?.length !== 0 &&
    ship.powerFault !== 'total' &&
    !hidden.has(ship.id) &&
    !isUncrewedDrone(ship.id, ship.shipId)
  );
}

function opposing(
  a: Ship,
  b: Ship,
  teams: Readonly<Record<string, string>>,
  hidden: ReadonlySet<string>
) {
  return b.hullHp > 0 && !hidden.has(b.id) && !(teams[a.id] && teams[a.id] === teams[b.id]);
}

function call(
  sender: Ship,
  key: RadioEvent,
  priority: number,
  role: Role,
  repeatAfter = Infinity,
  channel: Channel = 'BORD',
  detail?: string
): Transmission {
  return { sender, key, priority, role, repeatAfter, channel, ...(detail ? { detail } : {}) };
}

function causedDamage(ship: Ship, cause: DamageCause, old: RadioDamage): Transmission | undefined {
  const down = ship.shieldHp <= 0 && old.shieldHp > 0;
  const detail = down ? 'Schilde ausgefallen!' : undefined;
  if (cause === 'asteroid' || cause === 'ship-contact')
    return call(ship, cause, down ? 7 : 4, 'piloting', down ? 0 : 12, 'BORD', detail);
  if (cause === 'mine' || cause === 'thrown-rock')
    return call(ship, cause, down ? 7 : 5, 'sensors', down ? 0 : 12, 'BORD', detail);
}

function damage(ship: Ship, old: RadioDamage, cause: DamageCause): Transmission | undefined {
  const hp = ship.subsystems;
  const before = old.subsystems;
  if (hp && before && hp.engine < before.engine) {
    return hp.engine <= 0
      ? call(ship, 'drive-out', 10, 'engineering')
      : call(ship, 'drive', 7, 'engineering', 20);
  }
  if (
    ship.hullHp < old.hullHp &&
    ship.hullHp <= ship.hullMaxHp * 0.3 &&
    old.hullHp > ship.hullMaxHp * 0.3
  )
    return call(ship, 'critical', 9, 'engineering');
  if (hp && before && hp.tractor < before.tractor) {
    return hp.tractor <= 0
      ? call(ship, 'beam-out', 8, 'engineering')
      : call(ship, 'beam', 6, 'engineering', 20);
  }
  if (ship.hullHp >= old.hullHp && ship.shieldHp >= old.shieldHp) return;
  const collision = causedDamage(ship, cause, old);
  if (collision) return collision;
  if (ship.shieldHp <= 0 && old.shieldHp > 0) return call(ship, 'down', 7, 'engineering');
  if (ship.hullHp < old.hullHp)
    return call(ship, cause === 'weapon' ? 'hull-fire' : 'hull', 3, 'engineering', 14);
  return call(ship, cause === 'weapon' ? 'shield' : 'shield-unknown', 1, 'engineering', 14);
}

function order(ship: Ship) {
  if (ship.tactic === 'flee') return call(ship, 'retreat', 5, 'captain');
  if (ship.ramPhase === 'flank') return call(ship, 'flank', 4, 'piloting');
  if (ship.ramPhase === 'impact') return call(ship, 'ram', 7, 'piloting');
}

type Demand = 'hook' | 'lock' | 'ramming' | 'exposed';
const response: Record<Demand, RadioEvent> = {
  hook: 'reply-hook',
  lock: 'reply-lock',
  ramming: 'reply-ramming',
  exposed: 'reply-exposed',
};

function threat(duel: Duel): Demand | undefined {
  const { attacker: a, defender: b, grapple } = duel;
  if (grapple?.owner === 'defender' && grapple.success && grapple.resolved) return 'hook';
  if (
    a.tractorLocked &&
    a.tactic === 'flee' &&
    b.tractorRangeMeters > 0 &&
    duel.beams.some((beam) => beam.owner === 'defender' && beam.kind === 'tractor')
  )
    return 'lock';
  if (b.tactic === 'flee' || b.hullHp <= b.hullMaxHp * 0.3) return;
  if (b.ramPhase === 'impact' && a.shieldHp <= 0) return 'ramming';
  if (a.shieldHp <= 0 && a.hullHp <= a.hullMaxHp * 0.3 && b.readyWeapons > 0) return 'exposed';
}

function chooseSpeaker(ship: Ship, role: Role): CombatRadioCrewMember | undefined {
  const crew = ship.radioCrew ?? [];
  const captain = crew.find((member) => member.captain);
  if (role === 'captain') return captain ?? crew[0];
  return crew.find((member) => member.station === role) ?? captain ?? crew[0];
}

function position(member: CombatRadioCrewMember | undefined, role: Role): string {
  if (role === 'captain') return 'Kapitän · Brücke';
  if (member?.captain)
    return 'Kapitän · ' + (member.station ? ROLE_LABELS[member.station] : 'Brücke');
  return ROLE_LABELS[member?.station ?? role];
}

/** Encounter-local, independent from simulation RNG. No immediate repetition, and
 * recurring damage may speak again only after its event cooldown. */
export class CombatRadio {
  private readonly used = new Map<string, number>();
  private readonly spoken = new Map<string, string>();
  private readonly impacts = new RadioImpactTracker();
  private externalAt = -Infinity;
  private reply?: { enemy: string; key: Demand; at: number };
  private at = -Infinity;
  private priority = 0;
  private message: RadioMessage | null = null;
  private pending?: { call: Transmission; until: number };
  private contact = '';
  private contactAt = -Infinity;
  private ownId = '';
  private opponentId = '';
  private mineContact = false;

  constructor(private readonly random: () => number = Math.random) {}

  private eventId(transmission: Transmission): string {
    return JSON.stringify([transmission.sender.id, transmission.channel, transmission.key]);
  }

  private send(transmission: Transmission, now: number): boolean {
    const { channel, key, priority, sender, role, repeatAfter, detail } = transmission;
    const event = this.eventId(transmission);
    const last = this.used.get(event);
    if (last !== undefined && now - last < repeatAfter) return false;
    if (now - this.at < 4 && (priority <= this.priority || now - this.at < 0.35)) return false;
    const member = chooseSpeaker(sender, role);
    const voice = JSON.stringify([sender.id, member?.id ?? role, key]);
    const pirate = Boolean(
      sender.pirateMark || sender.factionId === 'pirates' || sender.factionId === 'pirates2'
    );
    const options = personalRadioLines(key, member, pirate).filter(
      (line) => line !== this.spoken.get(voice)
    );
    const line = options[Math.floor(this.random() * options.length)] ?? options[0]!;
    this.used.set(event, now);
    this.spoken.set(voice, line);
    this.at = now;
    this.priority = priority;
    this.message = {
      channel,
      side: sender.id === this.ownId ? 'player' : 'opponent',
      ship: sender.name || sender.id,
      speaker: member?.name ?? (role === 'captain' ? sender.name || sender.id : ROLE_LABELS[role]),
      position: position(member, role),
      portrait: member?.portraitAssetUrl ?? null,
      line: detail ? line + ' ' + detail : line,
      priority,
      at: now,
    };
    return true;
  }

  private queueHit(hit: Transmission | undefined, now: number) {
    if (!hit) return;
    const last = this.used.get(this.eventId(hit));
    if (last !== undefined && now - last < hit.repeatAfter) return;
    if (!this.pending || now > this.pending.until || hit.priority >= this.pending.call.priority)
      this.pending = { call: hit, until: now + 4 };
  }

  private sendPending(now: number, minimum: number) {
    const pending = this.pending;
    if (!pending) return false;
    if (now > pending.until) {
      delete this.pending;
      return false;
    }
    if (pending.call.priority < minimum || !this.send(pending.call, now)) return false;
    delete this.pending;
    return true;
  }

  update(
    duels: readonly Duel[],
    teams: Readonly<Record<string, string>>,
    hidden: ReadonlySet<string>,
    previous: ReadonlyMap<string, RadioDamage>,
    now: number,
    replay: boolean
  ): void {
    const impacts = this.impacts.sample(duels);
    const duel = duels[0];
    if (!duel || replay) {
      this.silence();
      return;
    }
    const { attacker: a, defender: b } = duel;
    this.focus(a, b);
    const old = previous.get(a.id);
    if (!old || !connected(a, hidden) || duel.winner) {
      this.silence();
      return;
    }
    const cause =
      a.hullHp < old.hullHp || a.shieldHp < old.shieldHp
        ? radioDamageCause(a, old, impacts.get(a.id) ?? [])
        : 'unknown';
    const hit = damage(a, old, cause);
    this.queueHit(hit, now);
    if (this.sendPending(now, 5)) return;
    if (!opposing(a, b, teams, hidden)) {
      if (this.message?.side === 'opponent') this.message = null;
      delete this.reply;
      this.sendPending(now, 0);
      return;
    }
    const command = order(a);
    if (command && this.send(command, now)) return;
    if (this.exchange(duel, hidden, now) || this.sendPending(now, 0)) return;
    if (this.observations(duel, impacts.get(b.id) ?? [], now)) return;
    this.hail(b, hidden, now);
  }

  private focus(a: Ship, b: Ship) {
    if (this.ownId !== a.id || this.opponentId !== b.id) {
      this.silence();
      this.ownId = a.id;
      this.opponentId = b.id;
      this.contact = '';
      this.contactAt = -Infinity;
      this.mineContact = false;
    }
  }

  private hail(b: Ship, hidden: ReadonlySet<string>, now: number) {
    if (
      connected(b, hidden) &&
      this.contact === b.id &&
      now - this.contactAt >= 8 &&
      now - this.externalAt >= 18 &&
      this.send(call(b, 'enemy-contact', 2, 'captain', Infinity, 'OFFENER KANAL'), now)
    ) {
      this.externalAt = now;
    }
  }

  private observations(duel: Duel, hits: readonly Duel['recentImpacts'][number][], now: number) {
    const { attacker: a, defender: b } = duel;
    const mines = (duel.mines ?? []).some(
      (mine) =>
        mine.owner === 'defender' && (mine.detection === 'mine' || mine.detection === 'identified')
    );
    if (mines && !this.mineContact && this.send(call(a, 'mine-detected', 5, 'sensors', 20), now)) {
      this.mineContact = true;
      return true;
    }
    if (!mines) this.mineContact = false;
    if (this.contact !== b.id) {
      // The target may be a drone, but its detection is reported by our manned ship.
      if (this.send(call(a, 'contact', 2, 'sensors', 10), now)) {
        this.contact = b.id;
        this.contactAt = now;
        return true;
      }
    }
    if (hits.some((hit) => (hit.weaponFamily || hit.weaponKind) && hit.sourceShipId === a.id))
      return this.send(call(a, 'weapon-hit', 1, 'weapons', 18), now);
    return false;
  }

  private exchange(duel: Duel, hidden: ReadonlySet<string>, now: number) {
    const { attacker: a, defender: b } = duel;
    const key = connected(b, hidden) ? threat(duel) : undefined;
    const pending = this.reply;
    if (!key || pending?.enemy !== b.id || pending.key !== key || now - pending.at > 9)
      delete this.reply;
    if (!key) return false;
    if (this.reply && now - this.reply.at >= 4) {
      const channel = key === 'ramming' ? 'BORD' : 'OFFENER KANAL';
      if (
        this.send(
          call(a, response[key], 4, key === 'ramming' ? 'piloting' : 'captain', Infinity, channel),
          now
        )
      ) {
        delete this.reply;
        return true;
      }
    }
    if (now - this.externalAt < 18 || now - this.at < 4) return false;
    if (!this.send(call(b, key, 3, 'captain', Infinity, 'OFFENER KANAL'), now)) return false;
    this.externalAt = now;
    this.reply = { enemy: b.id, key, at: now };
    return true;
  }

  silence(): void {
    delete this.reply;
    delete this.pending;
    this.message = null;
  }

  current(now: number): RadioMessage | null {
    if (!this.message || now - this.at >= 5) return null;
    return this.message;
  }
}
