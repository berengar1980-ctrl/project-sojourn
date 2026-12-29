'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../ts-module-loader.cjs');
const { smokeCanvasFixture, smokeVisibilityFixture } = require('../smoke-canvas-fixture.cjs');
const atlas = smokeCanvasFixture();
const root = path.resolve(__dirname, '../..');
const load = (file) => loadStandaloneTypeScriptModule(root, file);
const { addHullScar } = load('src/systems/combat/combat-hull-scars.ts');
const { CombatHullParticles } = load('src/ui/combat/combat-damage-visual.ts');
const ship = {
  position: { x: 200, y: 100 },
  velocity: { x: 0, y: 0 },
  headingRadians: 0,
  hullHp: 80,
  hullMaxHp: 100,
};
addHullScar(ship, { x: 220, y: 104 }, 0);
assert.equal(ship.hullScars, undefined, 'zero hull damage leaves no marks');
addHullScar(ship, { x: 220, y: 104 }, 20);
assert.deepEqual(ship.hullScars[0].local, { x: 20, y: 4 });
ship.headingRadians = Math.PI / 2;
ship.hullHp = 65;
addHullScar(ship, { x: 196, y: 120 }, 15, { x: 100, y: 120 });
assert(Math.abs(ship.hullScars[1].local.x - 20) < 0.00001);
assert(Math.abs(ship.hullScars[1].local.y - 4) < 0.00001);
assert.equal(ship.hullScars.length, 2, 'different hits retain their individual marks');
assert(Math.abs(ship.hullScars[1].weaponSource.x - 20) < 0.00001);
assert(Math.abs(ship.hullScars[1].weaponSource.y - 100) < 0.00001);

function simulate(severity, hideUntil = 0) {
  let frame = 0;
  const effects = new CombatHullParticles();
  const colors = new Map();
  const smoke = [];
  const alphaStack = [];
  const context = {
    ...smokeVisibilityFixture(() => frame <= hideUntil),
    save() {
      alphaStack.push(this.globalAlpha);
    },
    restore() {
      this.globalAlpha = alphaStack.pop();
    },
    translate() {},
    rotate() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    arc() {},
    globalAlpha: 1,
    drawImage(sprite, x, y, w, h) {
      smoke.push({ frame, sprite, x, y, w, h, opacity: this.globalAlpha });
    },
    set fillStyle(value) {
      this.color = value;
    },
    fill() {
      colors.set(this.color, (colors.get(this.color) ?? 0) + 1);
    },
  };
  const fighter = {
    ...ship,
    hullScars: [{ id: 1, local: { x: 10, y: 0 }, damage: 15, severity }],
  };
  const geometry = { center: { x: 200, y: 100 }, angle: 0, width: 80, height: 40 };
  for (let i = 1; i <= 100; i += 1) {
    frame = i;
    effects.update(context, fighter, geometry, null, undefined, 80, i * 0.05, 1);
  }
  return { colors, smoke };
}
assert.equal(simulate(0.1).smoke.length, 0, 'light hits do not emit persistent smoke');
const medium = simulate(0.5);
assert(medium.smoke.length > 50, 'medium hits emit textured smoke at their impact');
assert.equal(atlas.textures.length, 6, 'bounded atlas, not per-puff texture allocation');
assert(new Set(medium.smoke.map((draw) => draw.sprite)).size > 2, 'varied cloud shapes');
assert(medium.smoke.every((draw) => draw.opacity > 0 && draw.opacity <= 1));
assert(
  Math.max(...medium.smoke.map((draw) => draw.w)) >
    Math.min(...medium.smoke.map((draw) => draw.w)) * 2,
  'puffs visibly expand during their lifetime'
);
for (const texture of atlas.textures) {
  const alpha = texture.pixels.filter((_, i) => i % 4 === 3);
  assert.equal(alpha[0], 0);
  assert(
    alpha.some((a) => a > 130),
    'visible denser smoke interior'
  );
  assert(new Set(alpha).size > 100, 'soft textured opacity, not a filled circle');
  assert(new Set(texture.pixels.filter((_, i) => i % 4 === 0)).size > 30, 'varied density shading');
}

const hidden = simulate(0.5, 50);
assert(
  hidden.smoke.every((draw) => draw.frame > 50),
  'invisible smoke does not draw'
);
assert.deepEqual(
  hidden.smoke,
  medium.smoke.filter((draw) => draw.frame > 50),
  'returning camera reveals the same living puffs without restarting their simulation'
);

const heavy = simulate(1);
assert(heavy.colors.has('#ff8427'), 'heavy hits emit fire');
assert(heavy.colors.has('#a4a8aa'), 'heavy hits eject temporary metal fragments');
const rendererPath = path.join(root, 'src/ui/combat/fleet-native-combat-renderer.ts');
const render = fs.readFileSync(rendererPath, 'utf8');
assert(render.includes('drawCombatDamageParticles('));
assert(!render.includes('DistressDamageParticles'), 'no scripted distress emitters');
assert.equal(atlas.textures.length, 6, 'all combat hulls reuse the same smoke atlas');
const { damageSmokeAppearance, smokeVentVelocity } = load('src/ui/ships/damage-smoke.ts');
const young = damageSmokeAppearance(0.15, 5, 0.4);
const old = damageSmokeAppearance(0.85, 5, 0.4);
assert(old.radius > young.radius && old.opacity < young.opacity);
assert.equal(damageSmokeAppearance(1, 5, 0.4).opacity, 0);
const velocity = smokeVentVelocity({ x: 70, y: -30 }, Math.PI / 2, 0.5, () => 0.5);
assert(
  Math.abs(velocity.x - 70) < 1e-8 && velocity.y > -30,
  'gas inherits ship velocity and vents outward'
);
atlas.restore();
console.log('PASS ship-local hull scars and severity-dependent smoke, fire and debris');
