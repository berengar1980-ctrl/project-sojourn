import { isUncrewedDrone } from '../../core/security-drone';
import type { StrategicCombatSnapshot as Duel } from '../../systems/combat/strategic-combat-types';

type Ship = Duel['attacker'];
type Damage = Pick<Ship, 'hullHp' | 'shieldHp' | 'subsystems'>;
type Channel = 'BORD' | 'VERBAND' | 'OFFENER KANAL';
type Transmission = {
  key: string;
  priority: number;
  channel: Channel;
  sender: Ship;
  lines: string[];
};

function connected(ship: Ship, hidden: ReadonlySet<string>) {
  return (
    ship.hullHp > 0 &&
    ship.powerFault !== 'total' &&
    !hidden.has(ship.id) &&
    !isUncrewedDrone(ship.id, ship.shipId)
  );
}

function board(sender: Ship, key: string, priority: number, ...lines: string[]): Transmission {
  return { sender, key, priority, lines, channel: 'BORD' };
}

function damage(ship: Ship, old: Damage): Transmission | undefined {
  const hp = ship.subsystems;
  const before = old.subsystems;
  if (hp && before && hp.engine < before.engine) {
    if (hp.engine <= 0) {
      return board(ship, 'drive-out', 10, 'Hauptantrieb ausgefallen. Nur noch Manövrierdüsen.');
    }
    return board(ship, 'drive', 7, 'Treffer am Antrieb!', 'Maschinenraum meldet Antriebsschaden.');
  }
  if (hp && before && hp.tractor < before.tractor) {
    if (hp.tractor <= 0) return board(ship, 'beam-out', 8, 'Traktoremitter ausgefallen.');
    return board(ship, 'beam', 6, 'Emitter getroffen.', 'Schaden am Traktorsystem.');
  }
  if (ship.hullHp < old.hullHp) {
    if (ship.hullHp <= ship.hullMaxHp * 0.3) {
      return board(ship, 'critical', 9, 'Hülle kritisch. Schotten zu!', 'Rumpf kurz vor Bruch!');
    }
    return board(ship, 'hull', 3, 'Hüllentreffer!', 'Einschlag im Rumpf. Schäden prüfen.');
  }
  if (ship.shieldHp < old.shieldHp) {
    if (ship.shieldHp <= 0) return board(ship, 'down', 6, 'Schilde weg!', 'Schildfeld weg.');
    return board(ship, 'shield', 1, 'Schilde unter Beschuss.', 'Einschläge auf dem Schild.');
  }
}

function order(ship: Ship) {
  if (ship.tactic === 'flee') {
    return board(ship, 'retreat', 5, 'Kontakt abbrechen. Absetzen!', 'Loslösen. Wir ziehen ab.');
  }
  if (ship.ramPhase === 'flank') {
    return board(ship, 'flank', 4, 'Seitlich ansetzen. Rammstoß vorbereiten.', 'In die Flanke!');
  }
  if (ship.ramPhase === 'impact') {
    return board(ship, 'ram', 7, 'Rammkurs. Alle sichern!', 'Festhalten. Wir gehen auf Kontakt!');
  }
}

function threat(duel: Duel) {
  const { attacker: a, defender: b, grapple } = duel;
  if (grapple?.owner === 'defender' && grapple.success && grapple.resolved) return 'hook';
  if (
    a.tractorLocked &&
    a.tactic === 'flee' &&
    b.tractorRangeMeters > 0 &&
    duel.beams.some((beam) => beam.owner === 'defender' && beam.kind === 'tractor')
  ) {
    return 'lock';
  }
  if (b.tactic === 'flee' || b.hullHp <= b.hullMaxHp * 0.3) return;
  if (b.ramPhase === 'impact' && a.shieldHp <= 0) return 'ramming';
  if (a.shieldHp <= 0 && a.hullHp <= a.hullMaxHp * 0.3 && b.readyWeapons > 0) return 'exposed';
}

const demands = {
  hook: [
    'Die Leine sitzt. Legt die Waffen nieder.',
    'Wir haben euch am Haken. Öffnet die Schleusen.',
    'Die Verbindung steht. Spart euch den Widerstand.',
  ],
  lock: [
    'Ihr hängt im Strahl. Antrieb abschalten.',
    'Ihr kommt hier nicht mehr weg. Spart den Treibstoff.',
    'Wir halten euch fest. Stellt die Maschinen ab.',
  ],
  ramming: [
    'Räumt den Kurs oder wir brechen durch.',
    'Mal sehen, was euer Kiel noch aushält.',
    'Wir schneiden euch in zwei.',
  ],
  exposed: [
    'Ihre Hülle versagt. Stellen Sie das Feuer ein.',
    'Euer Kahn bricht auf. Wollt ihr mit ihm sterben?',
    'Noch eine Salve. Oder ihr streicht die Flagge.',
  ],
};

const replies = {
  hook: 'Ihr wollt an Bord? Wir erwarten euch an der Schleuse.',
  lock: 'Ihr habt uns am Strahl. Noch habt ihr uns nicht an Bord.',
  ramming: 'Rudergänger, aus seiner Bahn! Schnell!',
  exposed: 'Hier spricht die Brücke. Wir ergeben uns nicht.',
};

function warning(sender: Ship, key: keyof typeof demands): Transmission {
  const pirate = sender.pirateMark || sender.factionId === 'pirates';
  const second = sender.pirateMark === 'black-tide' || sender.factionId === 'pirates2';
  const voice = second ? 2 : pirate ? 1 : 0;
  return { sender, key, priority: 3, lines: [demands[key][voice]!], channel: 'OFFENER KANAL' };
}

function support(
  duels: readonly Duel[],
  teams: Readonly<Record<string, string>>,
  hidden: ReadonlySet<string>,
  previous: ReadonlyMap<string, Damage>
): Transmission | undefined {
  const { attacker: lead, defender: target } = duels[0]!;
  const team = teams[lead.id];
  if (!team || team === teams[target.id]) return;
  for (const duel of duels) {
    const sender = duel.attacker;
    if (sender.id === lead.id || teams[sender.id] !== team) continue;
    if (duel.winner || duel.defender.id !== target.id || !connected(sender, hidden)) continue;
    const old = previous.get(sender.id);
    if (!old) continue;
    const channel = 'VERBAND';
    if (sender.shieldHp <= 0 && old.shieldHp > 0) {
      const lines = ['Schilde ausgefallen. Brauchen Deckung!', 'Wir liegen offen. Deckt uns!'];
      return { sender, key: 'cover', priority: 5, channel, lines };
    }
    if (sender.ramPhase === 'impact' && sender.tactic !== 'flee') {
      const lines = ['Haltet unsere Bahn frei. Wir rammen!', 'Aus der Flugbahn. Rammstoß!'];
      return { sender, key: 'clear', priority: 4, channel, lines };
    }
  }
}

/** Per encounter. A repeated event stays suppressed even if another wording is available. */
export class CombatRadio {
  private readonly used = new Set<string>();
  private readonly spoken = new Set<string>();
  private externalAt = -Infinity;
  private reply?: { enemy: string; key: keyof typeof demands; at: number };
  private at = -Infinity;
  private priority = 0;
  private message = '';

  private send(call: Transmission, now: number): boolean {
    const { channel, key, priority, sender, lines } = call;
    const event = JSON.stringify([sender.id, channel, key]);
    if (this.used.has(event)) return false;
    if (now - this.at < 4 && (priority <= this.priority || now - this.at < 1)) return false;
    const options = lines.filter((line) => !this.spoken.has(line));
    if (!options.length) return false;
    const line = options[Math.floor(now * 1000) % options.length]!;
    this.used.add(event);
    this.spoken.add(line);
    this.at = now;
    this.priority = priority;
    this.message = channel + ' / ' + (sender.name || sender.id) + ' · ' + line;
    return true;
  }

  update(
    duels: readonly Duel[],
    teams: Readonly<Record<string, string>>,
    hidden: ReadonlySet<string>,
    previous: ReadonlyMap<string, Damage>,
    now: number,
    replay: boolean
  ): void {
    const duel = duels[0]!;
    const { attacker: a, defender: b } = duel;
    const old = previous.get(a.id);
    if (replay || !old || !connected(a, hidden) || duel.winner) {
      this.silence();
      return;
    }
    const hit = damage(a, old);
    if (hit && hit.priority >= 5 && this.send(hit, now)) return;
    if (b.hullHp <= 0 || hidden.has(b.id)) {
      delete this.reply;
      return;
    }
    const command = order(a);
    if (command && this.send(command, now)) return;
    const ally = support(duels, teams, hidden, previous);
    if (ally && this.send(ally, now)) return;
    if (this.exchange(duel, hidden, now)) return;
    if (hit && hit.priority < 5) this.send(hit, now);
  }

  private exchange(duel: Duel, hidden: ReadonlySet<string>, now: number) {
    const { attacker: a, defender: b } = duel;
    const key = connected(b, hidden) ? threat(duel) : undefined;
    const pending = this.reply;
    if (!key || pending?.enemy !== b.id || pending.key !== key || now - pending.at > 7) {
      delete this.reply;
    }
    if (!key) return false;
    if (this.reply && now - this.reply.at >= 4) {
      delete this.reply;
      const response = board(a, 'reply-' + key, 4, replies[key]);
      if (key !== 'ramming') response.channel = 'OFFENER KANAL';
      return this.send(response, now);
    }
    if (now - this.externalAt < 18 || now - this.at < 4) return false;
    if (!this.send(warning(b, key), now)) return false;
    this.externalAt = now;
    this.reply = { enemy: b.id, key, at: now };
    return true;
  }

  silence(): void {
    delete this.reply;
    this.message = '';
  }

  draw(ctx: CanvasRenderingContext2D, width: number, height: number, now: number): void {
    const age = now - this.at;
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
