'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const { smokeCanvasFixture, smokeVisibilityFixture } = require('../smoke-canvas-fixture.cjs');
const atlas = smokeCanvasFixture();
const root = path.resolve(__dirname, '../..');
const { DistressDamageParticles } = loadStandaloneTypeScriptModule(
  root,
  'src/ui/salvage/distress-damage-particles.ts'
);
const particles = new DistressDamageParticles();
let smokeDraws = 0;
const context = {
  save() {},
  restore() {},
  beginPath() {},
  arc() {},
  fill() {},
  globalAlpha: 1,
  translate() {},
  rotate() {},
  drawImage(sprite) {
    assert(sprite.pixels.some((pixel) => pixel > 0));
    smokeDraws++;
  },
  set fillStyle(_) {},
};
const camera = { worldToScreen: (p) => p, scale: (n) => n };
for (let i = 1; i <= 80; i++) {
  particles.update(i / 20, { x: i * 4, y: 0 }, i * 0.02, 80, camera, context, 800, 600);
}
assert(smokeDraws > 100, 'distress smoke is rendered with cached textured wisps');
assert.equal(atlas.textures.length, 6);
assert.equal(particles.intensity, 1, 'damage must remain active before repair');
particles.beginExtinguish();
for (let i = 81; i <= 210; i++) {
  particles.update(i / 20, { x: 320 + i, y: 0 }, 0, 80, camera, context, 800, 600);
}
assert(particles.intensity <= 0.01, 'fire and smoke emission must fade to zero');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
for (let i = 211; i <= 330; i++) {
  particles.update(i / 20, { x: 320 + i, y: 0 }, 0, 80, camera, context, 800, 600);
}
const before = smokeDraws;
particles.update(331 / 20, { x: 651, y: 0 }, 0, 80, camera, context, 800, 600);
assert.equal(smokeDraws, before, 'all smoke dissipates after repair');
function smokeTrace(hideUntil) {
  const effects = new DistressDamageParticles();
  let frame = 0;
  const trace = [];
  const ctx = {
    ...context,
    ...smokeVisibilityFixture(() => frame <= hideUntil),
    drawImage(sprite, x, y, w, h) {
      trace.push({ frame, sprite, x, y, w, h, alpha: this.globalAlpha });
    },
  };
  for (frame = 1; frame <= 80; frame++) {
    effects.update(frame / 20, { x: 100 + frame, y: 100 }, 0, 80, camera, ctx, 800, 600);
  }
  return trace;
}
const visibleTrace = smokeTrace(0);
assert(visibleTrace.some((draw) => draw.frame <= 40));
assert.deepEqual(
  smokeTrace(40),
  visibleTrace.filter((draw) => draw.frame > 40),
  'local map smoke keeps aging and drifting while outside the canvas'
);
atlas.restore();
assert(read('src/ui/salvage/distress-damage-particles.ts').includes('SOURCES = ['));
assert(read('src/app/game-controller-events.ts').includes('beginDistressRepair()'));
assert(read('src/ui/salvage/salvage-space-renderer.ts').includes('distressParticles.drawScene('));
console.log('PASS 3 distress emitters, inertia, and gradual repair extinguishing');
