import {
  atlasCell,
  INSIGNIA_ASSET,
  INSIGNIA_CELL_SIZE,
  pirateInsignia,
  type ShipInsignia,
} from '../../core/ship-insignia';
import type { ShipScreenGeometry } from './ship-hardpoint-projector';

export type PirateInsignia = 'broken-spear' | 'black-tide';
let atlas: HTMLImageElement | undefined;
const tintedTiles = new Map<string, HTMLCanvasElement>();
const CACHE_LIMIT = 128;

/** Crop and tint once; ship painting only performs a rotated drawImage. */
function tintedTile(insignia: ShipInsignia): HTMLCanvasElement | undefined {
  if (!atlas) {
    atlas = new Image();
    atlas.src = INSIGNIA_ASSET;
  }
  if (!atlas.complete || !atlas.naturalWidth) return undefined;
  const key = insignia.symbol + ':' + insignia.color;
  const cached = tintedTiles.get(key);
  if (cached) return cached;
  const tile = document.createElement('canvas');
  tile.width = tile.height = INSIGNIA_CELL_SIZE;
  const ctx = tile.getContext('2d')!;
  const { x, y } = atlasCell(insignia.symbol);
  const size = INSIGNIA_CELL_SIZE;
  ctx.drawImage(atlas, x, y, size, size, 0, 0, size, size);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = insignia.color;
  ctx.fillRect(0, 0, size, size);
  if (tintedTiles.size >= CACHE_LIMIT) tintedTiles.delete(tintedTiles.keys().next().value!);
  tintedTiles.set(key, tile);
  return tile;
}

export function drawShipInsignia(
  context: CanvasRenderingContext2D,
  insignia: ShipInsignia | undefined,
  geometry: ShipScreenGeometry
): void {
  if (!insignia || geometry.width < 10) return;
  const tile = tintedTile(insignia);
  if (!tile) return;
  // Match the old pirate mark footprint (1.04 × size plus 1.35px stroke).
  // The actual atlas motif occupies 96px out of each 128px cell.
  const size = Math.max(5, Math.min(10, geometry.width * 0.42));
  const cellWidth = (size * 1.04 + 1.35) * (128 / 96);
  context.save();
  context.translate(geometry.center.x, geometry.center.y);
  context.rotate(geometry.angle);
  context.globalAlpha *= 0.92;
  context.drawImage(tile, -cellWidth / 2, -cellWidth / 2, cellWidth, cellWidth);
  context.restore();
}

export function drawPirateInsignia(
  context: CanvasRenderingContext2D,
  mark: PirateInsignia,
  geometry: ShipScreenGeometry
): void {
  drawShipInsignia(context, pirateInsignia(mark), geometry);
}

/** Shared resolution preserves legacy pirate marks when a view predates an explicit insignia. */
export function drawContactInsignia(
  context: CanvasRenderingContext2D,
  contact: { readonly insignia?: ShipInsignia; readonly pirateMark?: PirateInsignia },
  geometry: ShipScreenGeometry
): void {
  if (contact.insignia) drawShipInsignia(context, contact.insignia, geometry);
  else if (contact.pirateMark) drawPirateInsignia(context, contact.pirateMark, geometry);
}
