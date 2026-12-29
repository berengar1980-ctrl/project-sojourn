import { shipAssetCanvasLengthMeters } from '../../core/ship-asset-scale';
import { getShipDefinition } from '../../systems/ships';
import { DRONE_DIAMETER_PX } from '../local-space/local-security-drone-visual';
import type { StrategicCombatSnapshot } from '../../systems/combat/strategic-combat-types';
import type { CombatCamera } from './combat-camera';
import { createShipScreenGeometry } from '../ships/field-ship-sprite';
import type { ShipScreenGeometry } from '../ships/ship-hardpoint-projector';

/** Shared native combat ship art and projected geometry for 1v1 and fleet. */
export class FleetNativeShipSprites {
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly frameGeometries = new Map<
    StrategicCombatSnapshot['attacker'],
    ShipScreenGeometry
  >();

  constructor(private readonly redraw: () => void) {}

  image(shipId: string, securityDrone = false): HTMLImageElement | null {
    const definition = getShipDefinition(shipId);
    if (!definition && !securityDrone) return null;
    const key = securityDrone ? 'security-drone-sprite' : shipId;
    const cached = this.images.get(key);
    if (cached) return cached;
    const image = new Image();
    image.onload = this.redraw;
    image.src = securityDrone ? '/drones/security-drone-gc87r8.webp' : definition!.sprite.assetUrl;
    this.images.set(key, image);
    return image;
  }

  destroy(): void {
    for (const image of this.images.values()) image.onload = null;
    this.images.clear();
    this.clearFrameGeometry();
  }

  /** Only drawing uses cached projections; picking always uses geometry directly. */
  clearFrameGeometry(): void {
    this.frameGeometries.clear();
  }

  frameGeometry(
    combatant: StrategicCombatSnapshot['attacker'],
    width: number,
    height: number,
    camera: CombatCamera,
    arena: StrategicCombatSnapshot['arena']
  ): ShipScreenGeometry {
    const cached = this.frameGeometries.get(combatant);
    if (cached) return cached;
    const geometry = this.geometry(combatant, width, height, camera, arena);
    this.frameGeometries.set(combatant, geometry);
    return geometry;
  }

  geometry(
    combatant: StrategicCombatSnapshot['attacker'],
    width: number,
    height: number,
    camera: CombatCamera,
    arena: StrategicCombatSnapshot['arena']
  ): ShipScreenGeometry {
    const isDrone = combatant.id.startsWith('security-drone:');
    const image = this.image(combatant.shipId, isDrone);
    const definition = getShipDefinition(combatant.shipId);
    const nominalLength = definition?.nominalLengthMeters ?? 60;
    const canvasScale = camera.scale(width, height, arena.width, arena.height);
    const shipWidth = isDrone
      ? DRONE_DIAMETER_PX * camera.zoom
      : shipAssetCanvasLengthMeters(definition?.sprite.hardpoints, nominalLength) * canvasScale;
    const fallbackAspect = isDrone
      ? 1
      : definition
        ? definition.sprite.widthPx / definition.sprite.heightPx
        : 2.2;
    return createShipScreenGeometry(
      camera.project(combatant.position, width, height, arena.width, arena.height),
      shipWidth,
      combatant.headingRadians,
      fallbackAspect,
      isDrone ? null : image,
      0.35
    );
  }
}
