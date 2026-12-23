'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { CombatRadio } = loadStandaloneTypeScriptModule(root, 'src/ui/combat/combat-radio.ts');

const pilot = {
  id: 'one',
  hullHp: 100,
  hullMaxHp: 100,
  shieldHp: 100,
  subsystems: { engine: 100, tractor: 100 },
};
const enemy = { ...pilot, id: 'two', factionId: 'pirates' };
const ally = { ...pilot, id: 'three' };
const primary = { attacker: pilot, defender: enemy, beams: [] };
const wing = { attacker: ally, defender: enemy };
const teams = { one: 'a', two: 'b', three: 'a' };
const ctx = {
  save() {},
  restore() {},
  fillRect() {},
  measureText: () => ({ width: 100 }),
  fillText: (line) => (ctx.line = line),
};
const old = new Map();
const radio = new CombatRadio();
function tick(now, replay = false) {
  radio.update([primary, wing], teams, new Set(), old, now, replay);
  for (const ship of [pilot, enemy, ally]) old.set(ship.id, structuredClone(ship));
  ctx.line = '';
  radio.draw(ctx, 1200, 800, now);
  return ctx.line;
}

assert.equal(tick(0), '');
pilot.subsystems.engine = 75;
assert.match(tick(1), /^BORD.*Antrieb/);
pilot.subsystems.engine = 50;
assert.equal(tick(9), '');
radio.silence();
pilot.subsystems.engine = 25;
assert.equal(tick(50), '');
pilot.subsystems.engine = 0;
assert.match(tick(55), /Manövrierdüsen/);
ally.shieldHp = 0;
assert.match(tick(60), /^VERBAND.*three/);
ally.ramPhase = 'impact';
teams.three = 'c';
assert.equal(tick(65), '');
teams.three = 'a';
ally.shipId = '24m-security-drone';
assert.equal(tick(70), '');
primary.grapple = { owner: 'defender', resolved: true, success: true };
assert.match(tick(75), /^OFFENER KANAL.*two.*Haken/);
assert.match(tick(79), /^OFFENER KANAL.*one.*Schleuse/);
assert.equal(tick(110), '');
primary.grapple = null;
pilot.tactic = 'flee';
assert.match(tick(115), /^BORD/);
pilot.tractorLocked = true;
enemy.tractorRangeMeters = 200;
primary.beams = [{ kind: 'tractor', owner: 'defender' }];
assert.match(tick(120), /^OFFENER KANAL/);
pilot.tractorLocked = false;
assert.equal(tick(124), '');
pilot.shieldHp = 0;
assert.equal(tick(130, true), '');
assert.equal(tick(140), '');
