'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = (pathName) => fs.readFileSync(path.join(root, pathName), 'utf8');
const panel = read('src/ui/combat/fleet-native-combat-panel.ts');
assert(panel.includes('hudView(model, options.spectator, fleet)'));
assert(
  panel.includes('clock: model.elapsedSeconds') &&
    panel.includes('finished: model.winner !== null'),
  'ordinary duels retain their own clock and completion'
);
assert(
  panel.includes('const { elapsedSeconds, focus, finished } = fleetSpectatorView(fleet)') &&
    panel.includes('clock: elapsedSeconds,') &&
    panel.includes('lastHudTime = clock;'),
  'spectator throttling advances with the fleet clock'
);
const lobby = read('src/ui/start/duel-lobby.ts');
assert(
  panel.includes('if (clock - lastHudTime < 0.1 && !finished) return;'),
  'HTML HUD updates are throttled while the canvas renders at frame rate'
);
assert(
  panel.includes('renderer.updateEncounter(') &&
    panel.indexOf('renderer.updateEncounter(') < panel.indexOf('if (clock - lastHudTime'),
  'canvas must render even when HUD is throttled'
);
assert(
  lobby.includes('generation !== duelGeneration'),
  'stale duel frame callbacks cannot continue into another match'
);
assert(
  lobby.includes('activePanel?.destroy();'),
  'previous canvas resources are destroyed when restarting'
);
assert(
  lobby.includes('simulationMs:') && lobby.includes('renderMs:'),
  'long frames distinguish simulation stalls from rendering stalls'
);
console.log('PASS combat frame-loop lifecycle and HUD performance contracts');
