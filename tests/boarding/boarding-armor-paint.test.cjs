'use strict';

const assert = require('node:assert/strict');
const { Group, Mesh, MeshStandardMaterial, Texture, BoxGeometry } = require('three');

async function main() {
  const { applyBoardingArmorPaint } = await import('../../src/ui/boarding/boarding-armor-paint.js');
  const armor = new MeshStandardMaterial({ name: 'Sojourn_Armor', map: new Texture() });
  const body = new MeshStandardMaterial({ name: 'Sojourn_Body' });
  const weapon = new MeshStandardMaterial({ name: 'Weapon' });
  const fallback = new MeshStandardMaterial({ name: 'Swat', color: '#222222' });
  const geometry = new BoxGeometry();
  const model = () => {
    const group = new Group();
    group.add(...[armor, armor, body, weapon, fallback].map((mat) => new Mesh(geometry, mat)));
    return group;
  };
  const blue = model();
  const red = model();
  const bluePaint = applyBoardingArmorPaint(blue, '#2255aa');
  const redPaint = applyBoardingArmorPaint(red, '#aa5522');
  assert.equal(bluePaint.length, 2);
  assert.equal(blue.children[0].material, blue.children[1].material);
  assert.notEqual(blue.children[0].material, red.children[0].material);
  assert.equal(blue.children[0].material.map, armor.map);
  assert.equal(blue.children[2].material, body);
  assert.equal(blue.children[3].material, weapon);
  assert.equal(blue.children[4].material.color.getHexString(), '2255aa');
  const shader = () => ({ uniforms: {}, fragmentShader: '#include <map_fragment>' });
  const [blueShader, redShader] = [shader(), shader()];
  bluePaint[0].onBeforeCompile(blueShader);
  redPaint[0].onBeforeCompile(redShader);
  assert.equal(blueShader.uniforms.boardingArmorTint.value.getHexString(), '2255aa');
  assert.equal(redShader.uniforms.boardingArmorTint.value.getHexString(), 'aa5522');
  assert(blueShader.fragmentShader.includes('warmPaint'));
  assert.equal(model().children[0].material, armor);
  assert.deepEqual(applyBoardingArmorPaint(model(), 'not-a-color'), []);
  console.log('PASS isolated armor paint, shared textures and unchanged skin/weapons');
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
