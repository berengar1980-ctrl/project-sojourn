'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const { readModuleSource } = require('../module-source.cjs');
const read = (file) => readModuleSource(root, file);

const miningInput = read('src/ui/local-space/local-space-input.ts');
const miningPanel = read('src/ui/local-space/local-space-panel.ts');
const miningRenderer = read('src/ui/local-space/local-space-renderer.ts');
const salvageInput = read('src/ui/salvage/salvage-space-input.ts');
const salvagePanel = read('src/ui/salvage/salvage-space-panel.ts');
const salvageRenderer = read('src/ui/salvage/salvage-space-renderer.ts');
const engagements = read('src/systems/combat/star-map-engagement-service.ts');
const combatPanel = read('src/ui/combat/fleet-native-combat-panel.ts');
const combatRenderer = read('src/ui/combat/fleet-native-combat-renderer.ts');
const combatWeaponVisibility = read('src/ui/combat/fleet-native-combat-weapon-visibility.ts');
const controller = read('src/app/game-controller.ts');

assert(
  miningInput.indexOf('pickNpc') < miningInput.indexOf('pickAsteroid'),
  'mining-space input must prioritize NPC ships over asteroid hit areas'
);
assert(
  salvageInput.indexOf('pickNpc') < salvageInput.indexOf('pickWreck'),
  'salvage-space input must prioritize NPC ships over wreck hit areas'
);
assert(
  miningRenderer.includes('npcHitAreas') && salvageRenderer.includes('npcHitAreas'),
  'local renderers must publish clickable NPC hit areas'
);
assert(
  miningPanel.includes('local-attack-button') && salvagePanel.includes('salvage-attack-button'),
  'both local-space scenes must expose an attack action for selected ships'
);
assert(
  engagements.includes('engageNpcInArena') &&
    controller.includes('context.engagements.engageNpcInArena(id'),
  'local attacks must enter the shared combat service inside the active local arena'
);
assert(
  miningInput.includes('event.clientX - rect.left') &&
    salvageInput.includes('event.clientX - rect.left'),
  'local click coordinates must be measured against the canvas bounds'
);
assert(
  combatPanel.includes('strategic-combat-map') &&
    combatPanel.includes('FleetNativeCombatRenderer') &&
    combatRenderer.includes('drawVisibleCombatProjectiles') &&
    combatRenderer.includes('drawVisibleCombatBeams') &&
    combatWeaponVisibility.includes('drawVisibleCombatProjectiles') &&
    combatWeaponVisibility.includes('drawVisibleCombatBeams') &&
    combatRenderer.includes('ShieldImpactRenderer') &&
    combatRenderer.includes('drawMines') &&
    combatRenderer.includes('drawCombatImpactBatch'),
  'star-map combat contact must open a live tactical battle-map visualization'
);

assert(
  controller.includes("embeddedCombat = 'local-space'") &&
    controller.includes("embeddedCombat = 'salvage-space'") &&
    controller.includes('engageNpcInArena'),
  'attacks started inside mining or salvage space must stay embedded in that map'
);

console.log('PASS local NPC selection, embedded attacks and tactical combat rendering');
