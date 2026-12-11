import type { SalvageSpaceViewModel } from '../../features/salvage/salvage-space-view-model';
import { getShipsByRole } from '../../systems/ships';
import type { MapCamera } from '../map/map-camera';
import { projectHardpoint, type ShipScreenGeometry } from '../ships/ship-hardpoint-projector';
import { drawGrappleHook, drawTetherLine } from '../ships/tether-visual';
import { drawFieldShipSprite, projectFieldShipGeometry } from '../ships/field-ship-sprite';
import type { ShipLightingRenderer } from '../ships/ship-lighting-renderer';

export function drawDistressTow(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  model: SalvageSpaceViewModel,
  width: number,
  height: number,
  geometry: ShipScreenGeometry,
  lighting: ShipLightingRenderer,
  loadImage: (url: string) => HTMLImageElement
): void {
  const tow = model.distressTow;
  const event = model.sectorEvent;
  if (!tow || !event) return;
  const mounts = model.ship.hardpoints;
  const mount = mounts.grapplingHooks?.[0];
  const anchor = mount ? projectHardpoint(mount, mounts, geometry) : geometry.center;
  const cargo = camera.worldToScreen(tow.position, width, height);
  const role = wreckRole(event.wreckKind);
  const variants = getShipsByRole(role);
  const ship = variants[(event.fieldSeed >>> 0) % variants.length];
  const image = ship ? loadImage(ship.sprite.assetUrl) : null;
  const wreckMounts = ship?.sprite.hardpoints;
  const ratio =
    wreckMounts && wreckMounts.sourceHeight > 0
      ? wreckMounts.sourceWidth / wreckMounts.sourceHeight
      : 2;
  const towGeometry = ship
    ? projectFieldShipGeometry(
        camera,
        {
          position: tow.position,
          nominalLengthMeters: ship.nominalLengthMeters,
          hardpoints: ship.sprite.hardpoints,
          spriteAspectRatio: ratio,
          headingRadians: tow.headingRadians,
        },
        image,
        width,
        height
      )
    : null;
  const wreckHook = wreckMounts?.grapplingHooks?.[0];
  const attachment =
    wreckMounts && wreckHook && towGeometry
      ? projectHardpoint(wreckHook, wreckMounts, towGeometry)
      : cargo;
  const dx = attachment.x - anchor.x;
  const dy = attachment.y - anchor.y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const time = tow.elapsedSeconds;
  context.save();
  drawTowCable(context, model, tow, anchor, cargo, attachment, dx, dy, distance, time);
  if (!tow.attached) {
    const progress = Math.min(1, time / 0.65);
    const tip = { x: anchor.x + dx * progress, y: anchor.y + dy * progress };
    drawGrappleHook(context, tip, Math.atan2(dy, dx), '#a5adb2');
  }
  if (towGeometry && ship) {
    context.save();
    context.globalAlpha = 0.88;
    drawFieldShipSprite(context, lighting, image, wreckMounts, towGeometry);
    context.restore();
  } else {
    context.save();
    context.translate(cargo.x, cargo.y);
    context.rotate(tow.headingRadians);
    context.strokeStyle = '#c6d4da';
    context.lineWidth = 3;
    context.strokeRect(-55, -20, 110, 40);
    context.restore();
  }
  context.restore();
}

function drawTowCable(
  context: CanvasRenderingContext2D,
  model: SalvageSpaceViewModel,
  tow: NonNullable<SalvageSpaceViewModel['distressTow']>,
  anchor: { x: number; y: number },
  cargo: { x: number; y: number },
  attachment: { x: number; y: number },
  dx: number,
  dy: number,
  distance: number,
  time: number
): void {
  if (!tow.attached) {
    const progress = Math.min(1, time / 0.65);
    const tip = { x: anchor.x + dx * progress, y: anchor.y + dy * progress };
    drawTetherLine(context, anchor, tip, {
      strokeStyle: '#606a70',
      lineWidth: 2,
      lineDash: [8, 5],
    });
  } else {
    const slack = Math.max(0, 1 - tow.cableTension);
    const lateralDrift =
      -Math.sin(model.ship.headingRadians) * tow.velocity.x +
      Math.cos(model.ship.headingRadians) * tow.velocity.y;
    const sway =
      Math.max(-65, Math.min(65, lateralDrift * 0.15)) +
      Math.min(24, distance * 0.07) * slack * Math.sin(time * 3.2);
    const bend = { x: (-dy / distance) * sway, y: (dx / distance) * sway };
    const middle = {
      x: (anchor.x + cargo.x) / 2 + bend.x,
      y: (anchor.y + cargo.y) / 2 + bend.y,
    };
    drawTetherLine(context, anchor, attachment, {
      strokeStyle: tow.cableTension > 0.65 ? '#919b9f' : '#636c72',
      lineWidth: 2.2,
      controlPoint: middle,
    });
    drawTetherLine(context, anchor, attachment, {
      strokeStyle: 'rgba(210, 214, 215, 0.22)',
      lineWidth: 0.65,
      controlPoint: middle,
    });
  }
}

function wreckRole(
  kind: NonNullable<SalvageSpaceViewModel['sectorEvent']>['wreckKind']
): 'salvage' | 'mining' | 'patrol' | 'freighter' {
  if (kind === 'salvager') return 'salvage';
  if (kind === 'miner') return 'mining';
  if (kind === 'patrol') return 'patrol';
  return 'freighter';
}
