import type { ShipHardpoints } from '../../core/ship-types';
import type { CombatMineSnapshot } from '../../systems/combat/strategic-combat-service';
import { type ShipScreenGeometry } from '../ships/ship-hardpoint-projector';
import type { ShipLightingRenderer } from '../ships/ship-lighting-renderer';
import { drawFieldShipSprite, FIELD_SHIP_FALLBACK_COLOR } from '../ships/field-ship-sprite';
import { drawFieldShipName } from '../ships/field-ship-annotations';

interface Point {
  readonly x: number;
  readonly y: number;
}

const MINE_SPRITE_PATHS: Record<CombatMineSnapshot['kind'], string> = {
  shaped_charge: '/mines/sojourn-shaped-charge.png',
  ion: '/mines/sojourn-ion.png',
  hunter: '/mines/sojourn-hunter.png',
};
const MINE_DIAMETER_METERS = 3;
// Render a readable contact at the fitted view without a fixed screen-pixel floor.
const MINE_VISUAL_SCALE = 5;
const mineImages = new Map<CombatMineSnapshot['kind'], HTMLImageElement>();

function mineSprite(kind: CombatMineSnapshot['kind']): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  let image = mineImages.get(kind);
  if (!image) {
    image = new Image();
    image.src = MINE_SPRITE_PATHS[kind];
    mineImages.set(kind, image);
  }
  return image.complete && image.naturalWidth > 0 ? image : null;
}

/** Bounded, deterministic visual motion only; the simulation position never changes. */
export function drawCombatMineMarker(
  context: CanvasRenderingContext2D,
  mine: CombatMineSnapshot,
  point: Point,
  scale = 4,
  timeSeconds = 0
): void {
  if (mine.detection === 'hidden') return;
  // Do not disclose a mine's type before its sensor contact is identified.
  const sprite = mine.detection === 'identified' ? mineSprite(mine.kind) : null;
  const size = MINE_DIAMETER_METERS * scale * MINE_VISUAL_SCALE;
  if (!(size > 0)) return;
  const phase = mine.id * 2.399963 + (mine.owner === 'attacker' ? 0 : Math.PI);
  const amplitude = mine.homingHeading === undefined ? size * 0.22 : 0;
  const direction = mine.id % 2 === 0 ? 1 : -1;
  context.save();
  context.translate(
    point.x + Math.sin(timeSeconds * 1.05 + phase) * amplitude,
    point.y + Math.sin(timeSeconds * 0.79 + phase * 1.7) * amplitude
  );
  if (sprite) {
    context.rotate(mine.homingHeading ?? (phase + timeSeconds * 0.16 * direction));
    context.globalAlpha *= mine.armed ? 1 : 0.65;
    context.imageSmoothingEnabled = true;
    context.drawImage(sprite, -size / 2, -size / 2, size, size);
    context.restore();
    return;
  }

  // Keep the generic contact marker while an image loads or the type is unknown.
  context.scale(size / 20, size / 20);
  context.strokeStyle = mine.armed ? 'rgba(226, 108, 82, .76)' : 'rgba(175, 177, 151, .48)';
  context.fillStyle = 'rgba(44, 49, 51, .9)';
  context.lineWidth = 1;
  context.beginPath();
  context.arc(0, 0, 6, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  for (let index = 0; index < 4; index += 1) {
    const angle = (Math.PI / 2) * index;
    context.beginPath();
    context.moveTo(Math.cos(angle) * 6, Math.sin(angle) * 6);
    context.lineTo(Math.cos(angle) * 10, Math.sin(angle) * 10);
    context.stroke();
  }
  context.restore();
}

/** Combat and field scenes share the same ship sprite, hardpoint offset, and lighting. */
export function drawCombatShipBody(
  context: CanvasRenderingContext2D,
  geometry: ShipScreenGeometry,
  hullRatio: number,
  image: HTMLImageElement | null,
  hardpoints: ShipHardpoints | undefined,
  lighting: ShipLightingRenderer
): void {
  drawFieldShipSprite(
    context,
    lighting,
    image,
    hardpoints,
    geometry,
    FIELD_SHIP_FALLBACK_COLOR,
    hullRatio
  );
}

export function drawCombatShipCaption(
  context: CanvasRenderingContext2D,
  name: string,
  hullRatio: number,
  geometry: ShipScreenGeometry
): void {
  drawFieldShipName(
    context,
    name.toUpperCase(),
    geometry.center,
    geometry,
    hullRatio > 0.35 ? 'rgba(220, 232, 238, .78)' : '#d88673'
  );
}

/** A screen-space reticle remains legible at the minimum map zoom. */
export function drawCombatPlayerMarker(
  context: CanvasRenderingContext2D,
  geometry: ShipScreenGeometry
): void {
  const radius = Math.max(15, Math.max(geometry.width, geometry.height) * 0.52 + 5);
  context.save();
  context.translate(geometry.center.x, geometry.center.y);
  context.strokeStyle = '#7fffea';
  context.lineWidth = 2;
  context.beginPath();
  for (let index = 0; index < 4; index += 1) {
    const angle = (index * Math.PI) / 2;
    context.arc(0, 0, radius, angle + 0.25, angle + Math.PI / 2 - 0.25);
    context.stroke();
    context.beginPath();
  }
  context.restore();
}
