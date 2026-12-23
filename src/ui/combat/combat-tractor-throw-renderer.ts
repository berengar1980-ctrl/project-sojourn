import { drawCombatTractorLink } from './combat-tractor-visual';
import type { ThrownAsteroidSnapshot } from '../../systems/combat/strategic-combat-types';

interface Point {
  readonly x: number;
  readonly y: number;
}

function drawTractorLink(
  ctx: CanvasRenderingContext2D,
  rock: ThrownAsteroidSnapshot,
  center: Point,
  project: (point: Point) => Point
): void {
  const start = project(rock.origin);
  const charge = rock.phase === 'charge';
  const energy = charge ? Math.min(1, Math.max(0, (rock.ageSeconds - 0.65) / 0.85)) : 0.2;
  drawCombatTractorLink(ctx, start, center, rock.ageSeconds, 'pull', 0.6 + energy * 0.4);
}

import { ProceduralSpaceBodyRenderer } from '../space/procedural-space-body-renderer';
import { drawCombatMineMarker } from './combat-ship-detail-renderer';
const renders = new WeakMap<CanvasRenderingContext2D, ProceduralSpaceBodyRenderer>();
export function drawTractorThrows(
  ctx: CanvasRenderingContext2D,
  rocks: readonly ThrownAsteroidSnapshot[],
  scale: number,
  project: (point: Point) => Point,
  renderScrap?: (
    context: CanvasRenderingContext2D,
    rock: ThrownAsteroidSnapshot,
    radius: number
  ) => boolean
): void {
  for (const rock of rocks) {
    const center = project(rock.position);
    const radius = Math.max(3, rock.radius * scale);
    const charging = rock.phase === 'charge';
    const flying = rock.phase === 'flight';
    const charge = charging ? Math.min(1, Math.max(0, (rock.ageSeconds - 0.65) / 0.85)) : 0;
    ctx.save();
    if (!flying) drawTractorLink(ctx, rock, center, project);
    if (flying) {
      const tail = Math.max(radius * 4, 18);
      const velocity = Math.hypot(rock.velocity.x, rock.velocity.y) || 1;
      const back = {
        x: center.x - (rock.velocity.x / velocity) * tail,
        y: center.y - (rock.velocity.y / velocity) * tail,
      };
      const trail = ctx.createLinearGradient(back.x, back.y, center.x, center.y);
      trail.addColorStop(0, 'rgba(85, 236, 215, 0)');
      trail.addColorStop(1, 'rgba(135, 255, 229, .85)');
      ctx.strokeStyle = trail;
      ctx.lineWidth = Math.max(2, radius * 0.95);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(back.x, back.y);
      ctx.lineTo(center.x, center.y);
      ctx.stroke();
    }
    ctx.translate(center.x, center.y);
    ctx.shadowColor = '#64ecd7';
    ctx.shadowBlur = 13 + charge * 22;
    ctx.strokeStyle = 'rgba(109, 243, 217, 0.78)';
    ctx.lineWidth = 1.8 + charge * 2;
    ctx.beginPath();
    ctx.ellipse(
      0,
      0,
      radius * (1.35 + charge * 0.65 + Math.sin(rock.ageSeconds * 22) * 0.1),
      radius * (0.62 + charge * 0.45),
      rock.ageSeconds * 2,
      0,
      Math.PI * 2
    );
    ctx.stroke();
    if (charging) {
      ctx.beginPath();
      ctx.arc(0, 0, radius * (1.6 + charge), 0, Math.PI * 2 * charge);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    if (rock.mineDefinition) {
      const m = rock.mineDefinition;
      drawCombatMineMarker(
        ctx,
        {
          id: Number(rock.asteroidId.slice(5)) || 0,
          owner: rock.owner,
          mineId: m.id,
          kind: m.kind,
          name: m.name,
          tier: m.tier,
          position: rock.position,
          armed: true,
          homingHeading: Math.atan2(rock.velocity.y, rock.velocity.x),
          radius: rock.radius,
          detection: 'identified',
        },
        { x: 0, y: 0 },
        scale,
        rock.ageSeconds
      );
    } else if (
      !(
        rock.debrisVariant ||
        rock.sectionVariant ||
        rock.containerVariant ||
        rock.combatWreckVariant
      ) ||
      !renderScrap?.(ctx, rock, radius)
    ) {
      drawPayloadRock(ctx, rock, radius);
    }
    ctx.restore();
  }
}

function drawPayloadRock(
  ctx: CanvasRenderingContext2D,
  rock: ThrownAsteroidSnapshot,
  radius: number
) {
  let renderer = renders.get(ctx);
  if (!renderer) {
    renderer = new ProceduralSpaceBodyRenderer(ctx);
    renders.set(ctx, renderer);
  }
  renderer.drawAsteroid({
    id: rock.asteroidId,
    x: 0,
    y: 0,
    radius,
    rotation: (rock.initialRotation ?? 0) + rock.ageSeconds * 1.6,
    kind: rock.asteroidKind ?? 'resource',
    light: { x: -0.6, y: -0.8 },
  });
}
