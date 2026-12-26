import { drawAsteroidGas } from '../space/ambient-clouds';
import type { SalvageSpaceViewModel } from '../../features/salvage/salvage-space-view-model';
import type { MapCamera } from '../map/map-camera';
import type { ProceduralSpaceBodyRenderer } from '../space/procedural-space-body-renderer';

/** Paint the actual mining-field bodies through the same native asteroid renderer. */
export function drawNativeDepotAsteroids(
  renderer: ProceduralSpaceBodyRenderer,
  camera: MapCamera,
  model: SalvageSpaceViewModel,
  width: number,
  height: number,
  context?: CanvasRenderingContext2D,
  timeSeconds = 0
): void {
  if (!model.nativeAsteroids?.length) return;
  const thrown = new Set((model.combat?.thrownAsteroids ?? []).map((rock) => rock.asteroidId));
  for (const rock of model.nativeAsteroids) {
    if (thrown.has(rock.id)) continue;
    const point = camera.worldToScreen(rock.position, width, height);
    const radius = Math.max(rock.kind === 'debris' ? 2 : 10, camera.scale(rock.radius));
    const padding = radius + 20;
    if (
      point.x < -padding ||
      point.y < -padding ||
      point.x > width + padding ||
      point.y > height + padding
    )
      continue;
    if (context && rock.kind === 'resource')
      drawAsteroidGas(context, rock.id, point, radius, rock.rotation, timeSeconds);
    renderer.drawAsteroid({
      id: rock.id,
      x: point.x,
      y: point.y,
      radius,
      rotation: rock.rotation,
      kind: rock.kind,
      light: { x: -0.72, y: -0.56 },
    });
  }
}
