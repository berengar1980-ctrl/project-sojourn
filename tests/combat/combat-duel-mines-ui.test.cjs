'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const lobby = read('src/ui/start/duel-lobby.ts');
const setup = read('src/ui/start/duel-combatant-setup.ts');
const panel = read('src/ui/combat/fleet-native-combat-panel.ts');
const mines = read('src/systems/combat/strategic-combat-mines.ts');
assert(lobby.includes('mineSelectors(draft, ship, rerender)'), 'mine selector exists for players');
assert(
  setup.includes('mines: combatEquippedMines(installed.mine ?? [])'),
  'mine loadout reaches combat setup'
);
assert(lobby.includes('MINES_PER_SLOT'), 'slot label shows shared ammunition capacity');
assert(!lobby.includes('DUEL_ENCOUNTERS'), 'curated encounter setup removed from lobby');
assert(!lobby.includes('Kampfprofil'), '1vs1 has no campaign profile selector');
assert(!lobby.includes('campaign-combat-preset'), '1vs1 lobby has no NPC preset dependency');
assert(!setup.includes('campaignNpcId'), '1vs1 combatant setup only accepts manual loadouts');
assert(setup.includes('shipCrewFromCaptain(ship, crew)'), 'manual duels retain shared crews');
assert(panel.includes('combatant.mineCount'), 'HUD shows real mine supply');
assert(panel.includes('Keine Minen ausgerüstet'), 'empty mine loadout is explained');
assert(mines.includes('tacticalMine'), 'equipped combat AI can deploy opportunistically');
const marker = read('src/ui/combat/combat-ship-detail-renderer.ts');
const painter = read('src/ui/combat/combat-native-weapon-painters.ts');
const overlay = read('src/ui/combat/parallel-native-duel-overlay.ts');
const renderer = read('src/ui/combat/fleet-native-combat-renderer.ts');
for (const [kind, name] of [
  ['shaped_charge', 'shaped-charge'],
  ['ion', 'ion'],
  ['hunter', 'hunter'],
]) {
  const relative = `mines/sojourn-${name}.png`;
  assert(marker.includes(`${kind}: '/${relative}'`), 'mine type has its assigned sprite');
  const png = fs.readFileSync(path.join(root, 'public', relative));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 64, 'compact mine texture width');
  assert.equal(png.readUInt32BE(20), 64, 'compact mine texture height');
}
assert(marker.includes("mine.detection === 'identified'"), 'sensor contact privacy is preserved');
assert(marker.includes('MINE_DIAMETER_METERS = 3'), 'small world-space mine size');
assert(marker.includes('context.rotate('), 'mine rotates visually');
assert(marker.includes('point.x + Math.sin('), 'mine floats around its projected position');
assert(painter.includes('project(mine.position), scale, timeSeconds'), 'native mine animation');
assert(overlay.includes('project(mine.position), scale, timeSeconds'), 'parallel mine animation');
assert(renderer.includes('this.drawMines(width, height, timeSeconds)'), 'shared render clock');
console.log('PASS selectable mines, free duel, actual ammo visibility and mine sprites');
