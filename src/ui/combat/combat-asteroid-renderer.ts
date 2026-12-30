import { drawAsteroidGas } from '../space/ambient-clouds';
import { applyDetailBodyLighting } from '../space/detail-space-lighting';
import type { CombatVisualAsteroid } from '../../systems/combat/strategic-combat-types';
import type { ProceduralSpaceBodyRenderer } from '../space/procedural-space-body-renderer';
import { drawCombatScrap, isCombatScrap } from './combat-scrap-renderer';
import { drawWreckResidualEffects, wreckEffectSeed } from '../space/wreck-field-atmosphere';

function drawLitCombatScrap(
  context: CanvasRenderingContext2D,
  asteroid: CombatVisualAsteroid,
  center: { readonly x: number; readonly y: number },
  radius: number,
  timeSeconds: number
): void {
  context.save();
  applyDetailBodyLighting(context, center, radius);
  context.translate(center.x, center.y);
  drawCombatScrap(context, asteroid, radius, timeSeconds);
  if (asteroid.combatWreckVariant || asteroid.sectionVariant) {
    drawWreckResidualEffects(
      context,
      radius,
      asteroid.rotation3d?.z ?? asteroid.rotation,
      timeSeconds,
      wreckEffectSeed(asteroid.id, asteroid.effectSeed)
    );
  }
  context.restore();
}

export function drawCombatAsteroids(
  renderer: ProceduralSpaceBodyRenderer,
  asteroids: readonly CombatVisualAsteroid[],
  scale: number,
  project: (point: { readonly x: number; readonly y: number }) => {
    readonly x: number;
    readonly y: number;
  },
  context?: CanvasRenderingContext2D,
  timeSeconds = 0
): void {
  // Cull all asteroid types before expensive procedural rendering, not just scrap.
  const viewportWidth = context?.canvas.clientWidth ?? Number.POSITIVE_INFINITY;
  const viewportHeight = context?.canvas.clientHeight ?? Number.POSITIVE_INFINITY;
  for (const asteroid of asteroids) {
    const center = project(asteroid.position);
    const radius = Math.max(asteroid.kind === 'debris' ? 2 : 5, asteroid.radius * scale);
    if (
      context &&
      (center.x < -radius * 2 ||
        center.y < -radius * 2 ||
        center.x > viewportWidth + radius * 2 ||
        center.y > viewportHeight + radius * 2)
    )
      continue;

    if (context && isCombatScrap(asteroid)) {
      drawLitCombatScrap(context, asteroid, center, radius, timeSeconds);
      continue;
    }
    if (context && asteroid.kind === 'resource')
      drawAsteroidGas(context, asteroid.id, center, radius, asteroid.rotation, timeSeconds);
    renderer.drawAsteroid({
      id: asteroid.id,
      x: center.x,
      y: center.y,
      radius,
      rotation: asteroid.rotation,
      kind: asteroid.kind,
      light: { x: -0.72, y: -0.56 },
    });
  }
}
