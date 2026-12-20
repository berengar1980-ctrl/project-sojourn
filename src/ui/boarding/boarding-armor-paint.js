import { Color } from 'three';

function paintMaterial(original, tint) {
  const material = original.clone();
  if (!material.map) {
    material.color.copy(tint);
    return material;
  }
  // Replace only the warm, colored paint in the original armor texture.
  // Normal maps, black seams, metal wear and texture lighting remain intact.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.boardingArmorTint = { value: tint };
    shader.fragmentShader =
      'uniform vec3 boardingArmorTint;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
      vec3 originalPaint = diffuseColor.rgb;
      float warmPaint = smoothstep(0.06, 0.32,
        (originalPaint.r - originalPaint.b) / max(originalPaint.r, 0.01));
      warmPaint *= step(originalPaint.g, originalPaint.r);
      float paintLight = max(max(originalPaint.r, originalPaint.g), originalPaint.b);
      vec3 recolored = boardingArmorTint * paintLight * 3.0;
      diffuseColor.rgb = mix(originalPaint, recolored, warmPaint);`
      );
  };
  material.customProgramCacheKey = () => 'sojourn-armor-paint-v1';
  return material;
}

function isArmor(material) {
  if (!material.color) return false;
  if (/^Sojourn_(Armor|Helmet)$/.test(material.name)) return true;
  if (material.name === 'Swat') return true;
  // The fallback spacesuit uses the same material names on dark fabric and
  // orange armor. Only its colored armor sections should change.
  return (
    /^SciFi_(Main|MainDark|Light)$/.test(material.name) && material.color.r > material.color.b * 1.5
  );
}

/** Clone only painted materials; the actor owns these, not shared GLB textures. */
export function applyBoardingArmorPaint(model, color) {
  if (!/^#[0-9a-f]{6}$/i.test(color ?? '')) return [];
  const tint = new Color(color);
  const replacements = new Map();
  const replace = (material) => {
    if (!isArmor(material)) return material;
    if (!replacements.has(material)) replacements.set(material, paintMaterial(material, tint));
    return replacements.get(material);
  };
  model.traverse((object) => {
    if (!object.isMesh) return;
    object.material = Array.isArray(object.material)
      ? object.material.map(replace)
      : replace(object.material);
  });
  return [...replacements.values()];
}
