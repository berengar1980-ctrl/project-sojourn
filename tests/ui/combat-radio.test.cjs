'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule: load } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { CombatRadio } = load(root, 'src/ui/combat/combat-radio.ts');
const { personalRadioLines, radioLines } = load(root, 'src/ui/combat/combat-radio-lines.ts');
const { combatRadioCrew, createCrewMember } = load(root, 'src/systems/crew/crew-performance.ts');
const { crewDefinitions } = load(root, 'src/data/crew/crew-definitions.ts');

const member = (id) => createCrewMember(crewDefinitions.find((definition) => definition.id === id));
const crew = [
  { ...member('tiber_krane'), id: 'player' },
  member('torven_kray'),
  member('harlan_voss'),
  member('mira_sorn'),
  member('darius_vek'),
  { ...member('alrik_vane'), injuryState: 'incapacitated' },
];
const stations = [
  { id: 'helm', skill: 'piloting' },
  { id: 'engine', skill: 'engineering' },
  { id: 'auspex', skill: 'sensors' },
  { id: 'guns', skill: 'weapons' },
  { id: 'spare', skill: 'piloting' },
];
const assignments = {
  helm: 'torven_kray',
  engine: 'harlan_voss',
  auspex: 'mira_sorn',
  guns: 'darius_vek',
  spare: 'alrik_vane',
};
const voices = combatRadioCrew(crew, stations, assignments);
assert.equal(voices.length, 5);
assert.equal(voices.find((speaker) => speaker.id === 'harlan_voss').station, 'engineering');
assert.equal(voices.find((speaker) => speaker.id === 'player').captain, true);
assert.equal(
  voices.find((speaker) => speaker.id === 'player').portraitAssetUrl,
  '/crew/tiber_krane.webp'
);
assert(Object.isFrozen(voices) && Object.isFrozen(voices[0].socialTraits));
for (const definition of crewDefinitions) {
  const speaker = combatRadioCrew([createCrewMember(definition)], [], undefined)[0];
  for (const key of Object.keys(radioLines)) {
    const lines = personalRadioLines(key, speaker);
    assert.equal(new Set(lines).size, 5, definition.id + ': ' + key);
  }
}
assert.notDeepEqual(
  personalRadioLines('shield', voices[1]),
  personalRadioLines('shield', voices[2])
);

function encounter(own = {}) {
  const pilot = {
    id: 'one',
    hullHp: 100,
    hullMaxHp: 100,
    shieldHp: 100,
    subsystems: { engine: 100, tractor: 100 },
    shieldImpacts: [],
    radioCrew: voices,
    ...own,
  };
  const enemy = { ...pilot, id: 'two', factionId: 'pirates', radioCrew: undefined };
  const ally = { ...pilot, id: 'three' };
  const primary = { attacker: pilot, defender: enemy, beams: [], mines: [], recentImpacts: [] };
  const wing = { attacker: ally, defender: enemy, recentImpacts: [] };
  const teams = { one: 'a', two: 'b', three: 'a' };
  const old = new Map();
  const hidden = new Set();
  const radio = new CombatRadio(() => 0);
  function tick(now, replay = false) {
    radio.update([primary, wing], teams, hidden, old, now, replay);
    for (const ship of [pilot, enemy, ally]) old.set(ship.id, structuredClone(ship));
    return radio.current(now);
  }
  tick(0);
  return { pilot, enemy, ally, primary, wing, teams, hidden, tick, radio };
}

const e = encounter();
const shieldHit = (source, id, ageSeconds = 0) => ({ source, id, ageSeconds, damage: 10 });
e.pilot.shieldHp = 90;
e.pilot.shieldImpacts = [shieldHit('asteroid', 1)];
let message = e.tick(1);
assert.match(message.line, /Asteroiden/);
assert.doesNotMatch(message.line, /Beschuss/);
assert.equal(message.speaker, 'Torven Kray');
assert.equal(message.position, 'Steuerstand');
assert.equal(message.portrait, null);
assert.equal(message.channel, 'BORD');
assert.equal(message.side, 'player');
// A repeat is suppressed, then the next eligible occurrence must not repeat the same wording.
e.pilot.shieldHp = 80;
e.pilot.shieldImpacts = [shieldHit('asteroid', 2)];
assert.equal(e.tick(2).at, 1);
e.pilot.shieldHp = 70;
e.pilot.shieldImpacts = [shieldHit('asteroid', 3)];
assert.notEqual(e.tick(14).line, message.line);
e.pilot.shieldHp = 60;
e.pilot.shieldImpacts = [shieldHit('laser', 4)];
message = e.tick(20);
assert.match(message.line, /Beschuss/);
assert.equal(message.speaker, 'Harlan Voss');
assert.equal(message.position, 'Maschinenraum');
// The old laser effect is still visible, but a new asteroid loss is not gunfire.
e.pilot.shieldHp = 50;
e.pilot.shieldImpacts = [shieldHit('laser', 4, 0.5), shieldHit('asteroid', 5)];
assert.doesNotMatch(e.tick(27).line, /Beschuss/);
e.pilot.shieldHp = 40;
e.pilot.shieldImpacts = [shieldHit('ship', 6)];
assert.match(e.tick(33).line, /Kollision mit einem Schiff/);
e.pilot.shieldHp = 30;
e.pilot.shieldImpacts = [shieldHit('missile', 7)];
e.primary.recentImpacts = [
  { serial: 7, target: 'attacker', layer: 'shield', damage: 10, mineBlast: {} },
];
message = e.tick(40);
assert.match(message.line, /Mine/);
assert.equal(message.speaker, 'Mira Sorn');
e.pilot.shieldHp = 20;
e.pilot.shieldImpacts = [];
assert.doesNotMatch(e.tick(46).line, /Beschuss/);
e.pilot.shieldHp = 0;
e.pilot.shieldImpacts = [shieldHit('asteroid', 8)];
assert.match(e.tick(52).line, /Asteroiden.*Schilde ausgefallen/);
// A critical engine failure can preempt an ordinary message.
e.pilot.subsystems.engine = 0;
assert.match(e.tick(52.5).line, /Manövrierdüsen/);
assert.equal(e.tick(53, true), null);

const support = encounter();
support.ally.shieldHp = 0;
assert.notEqual(support.tick(1)?.channel, 'VERBAND');
support.ally.ramPhase = 'impact';
support.teams.three = 'c';
assert.notEqual(support.tick(8)?.channel, 'VERBAND');
support.teams.three = 'a';
support.ally.shipId = '24m-security-drone';
assert.notEqual(support.tick(15)?.channel, 'VERBAND');

const external = encounter();
external.primary.grapple = { owner: 'defender', resolved: true, success: true };
message = external.tick(1);
assert.equal(message.channel, 'OFFENER KANAL');
assert.equal(message.ship, 'two');
assert.equal(message.side, 'opponent');
assert.match(message.line, /Haken/);
message = external.tick(5);
assert.equal(message.channel, 'OFFENER KANAL');
assert.equal(message.speaker, 'Tiber Krane');
assert.equal(message.side, 'player');
assert.match(message.line, /Schleuse/);
assert.notEqual(external.tick(20)?.channel, 'OFFENER KANAL');
external.primary.grapple = null;
external.pilot.tactic = 'flee';
assert.equal(external.tick(25).speaker, 'Tiber Krane');
external.pilot.tractorLocked = true;
external.enemy.tractorRangeMeters = 200;
external.primary.beams = [{ kind: 'tractor', owner: 'defender' }];
assert.equal(external.tick(31).channel, 'OFFENER KANAL');
external.pilot.tractorLocked = false;
assert.notEqual(external.tick(38)?.channel, 'OFFENER KANAL');

// The direct opponent can hail without a grapple or other special maneuver.
const hail = encounter();
assert.equal(hail.tick(1).side, 'player');
assert.equal(hail.tick(9).side, 'opponent');
assert.equal(hail.radio.current(9).ship, 'two');
assert.equal(hail.radio.current(9).channel, 'OFFENER KANAL');
hail.primary.defender = { ...hail.enemy, id: 'new-target' };
assert.notEqual(hail.tick(10)?.ship, 'two', 'switching opponents clears the previous transmission');
const unrelated = encounter();
unrelated.wing.defender = { ...unrelated.enemy, id: 'unrelated' };
unrelated.wing.grapple = { owner: 'defender', resolved: true, success: true };
assert.notEqual(unrelated.tick(1)?.ship, 'unrelated');

const drone = encounter({ shipId: '24m-security-drone' });
drone.pilot.shieldHp = 0;
assert.equal(drone.tick(1), null);
const unmanned = encounter({ radioCrew: [] });
unmanned.pilot.shieldHp = 0;
assert.equal(unmanned.tick(1), null);

// Friendly weapon hits on the target must not be announced as our gunner's.
const weapon = encounter();
weapon.primary.recentImpacts = [
  {
    serial: 1,
    target: 'defender',
    layer: 'hull',
    damage: 2,
    weaponKind: 'laser',
    sourceShipId: 'three',
  },
];
weapon.tick(1);
weapon.primary.recentImpacts.push({
  serial: 2,
  target: 'defender',
  layer: 'hull',
  damage: 2,
  weaponKind: 'laser',
  sourceShipId: 'one',
});
assert.equal(weapon.tick(6).speaker, 'Darius Vek');
console.log(
  'PASS combat radio: provenance, speaker stations, five personal phrasings, cooldowns, priorities, crewless ships and independent channels'
);
