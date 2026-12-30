import type { StrategicCombatSnapshot } from '../../systems/combat/strategic-combat-service';
import type { ParallelNativeDuelSnapshot } from '../../systems/combat/parallel-native-duels';
import type { PvPMapCamera } from '../combat/pvp-map-camera';
import type { ShipScreenGeometry } from '../ships/ship-hardpoint-projector';
import {
  fieldShipInView,
  projectFieldShipGeometry,
  type FieldShipGeometrySource,
} from '../ships/field-ship-sprite';
import { drawFieldDust, type FieldAtmosphere } from './ambient-clouds';
import { drawAmbientSpaceParticles } from './ambient-space-particles';
import { beginDetailLighting, drawDetailDarkness, shipDetailLights } from './detail-space-lighting';
import { careerDustShips } from './field-dust-actors';
import type { DustShip } from './field-dust-wake';

interface CareerAmbientModel {
  readonly backgroundSeed: number;
  readonly width: number;
  readonly height: number;
  readonly ship: Omit<DustShip, 'id'>;
  readonly npcShips: readonly DustShip[];
  readonly combat: StrategicCombatSnapshot | null;
  readonly fleet?: ParallelNativeDuelSnapshot | null;
  readonly npcCombats?: readonly StrategicCombatSnapshot[];
}

export function drawCareerFieldAmbient(
  ctx: CanvasRenderingContext2D,
  model: CareerAmbientModel,
  camera: PvPMapCamera,
  width: number,
  height: number,
  timeSeconds: number,
  density: number,
  atmosphere: FieldAtmosphere = 'dust'
): void {
  const center = camera.getCenter();
  const zoom = camera.getZoom();
  drawAmbientSpaceParticles(ctx, {
    width,
    height,
    offsetX: -center.x * zoom,
    offsetY: -center.y * zoom,
    timeSeconds,
    density: atmosphere === 'wreck' ? density * 0.45 : density,
    seed: model.backgroundSeed,
  });
  drawDetailDarkness(ctx, width, height);
  drawFieldDust(
    ctx,
    width,
    height,
    model.width,
    model.height,
    (point) => camera.worldToScreen(point, width, height),
    zoom,
    model.backgroundSeed,
    timeSeconds,
    density,
    careerDustShips(model.ship, model.npcShips, model.combat, [
      ...(model.fleet?.duels ?? []),
      ...(model.fleet?.supporters ?? []),
      ...(model.npcCombats ?? []),
    ]),
    atmosphere
  );
}

interface LitFieldShip extends FieldShipGeometrySource {
  readonly spriteUrl: string;
}

export function beginCareerFieldLighting(
  ctx: CanvasRenderingContext2D,
  camera: PvPMapCamera,
  model: { readonly ship: LitFieldShip; readonly npcShips: readonly LitFieldShip[] },
  geometry: ShipScreenGeometry,
  width: number,
  height: number,
  imageFor: (url: string) => HTMLImageElement
): void {
  beginDetailLighting(ctx, () => [
    ...shipDetailLights(geometry, model.ship.spriteUrl, model.ship.hardpoints),
    ...model.npcShips
      .filter((npc) => fieldShipInView(camera, npc, width, height))
      .slice(0, 8)
      .flatMap((npc) => {
        const image = imageFor(npc.spriteUrl);
        const npcGeometry = projectFieldShipGeometry(camera, npc, image, width, height);
        return shipDetailLights(npcGeometry, npc.spriteUrl, npc.hardpoints);
      }),
  ]);
}
