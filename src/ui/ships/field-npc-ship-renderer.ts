import type { ShieldImpactEffect } from '../../core/shield-types';
import type { ShipHardpoints } from '../../core/ship-types';
import type { ManeuveringShipControls } from '../../core/physical-ship-state';
import type { StrategicCombatantSnapshot } from '../../systems/combat/strategic-combat-types';
import type { PvPMapCamera } from '../combat/pvp-map-camera';
import { drawEmbeddedCombatShipTelemetry } from '../combat/embedded-combat-ship-telemetry';
import { drawFieldNpcThrusters } from '../combat/embedded-combat-thrusters';
import {
  drawFieldShipSprite,
  FIELD_SHIP_FALLBACK_COLOR,
  projectFieldShipGeometry,
} from './field-ship-sprite';
import { type FleetDisplayPreferences } from '../combat/fleet-display-menu';
import type { ShipEngineEffectsRenderer } from './ship-engine-effects-renderer';
import type { ShieldImpactRenderer } from './shield-impact-renderer';
import type { ShipLightingRenderer } from './ship-lighting-renderer';
import type { ShipScreenGeometry } from './ship-hardpoint-projector';
import type { ScreenPoint } from '../map/map-camera';

export interface FieldNpcVisualShip extends Partial<ManeuveringShipControls> {
  readonly position: { readonly x: number; readonly y: number };
  readonly nominalLengthMeters: number;
  readonly spriteAspectRatio: number;
  readonly headingRadians: number;
  readonly speed: number;
  readonly hardpoints: ShipHardpoints;
  readonly shieldImpacts?: readonly ShieldImpactEffect[];
}

export interface FieldNpcShipRenderResult {
  readonly point: ScreenPoint;
  readonly geometry: ShipScreenGeometry;
}

/** One NPC hull/effects painter for normal local work fields and field combat. */
export function drawFieldNpcShipBase(
  context: CanvasRenderingContext2D,
  camera: Pick<PvPMapCamera, 'worldToScreen' | 'scale'>,
  npc: FieldNpcVisualShip,
  image: HTMLImageElement,
  combatant: StrategicCombatantSnapshot | null,
  width: number,
  height: number,
  timeSeconds: number,
  engineEffects: ShipEngineEffectsRenderer,
  shipLighting: ShipLightingRenderer,
  shieldImpacts: ShieldImpactRenderer,
  display: FleetDisplayPreferences
): FieldNpcShipRenderResult {
  const geometry = projectFieldShipGeometry(camera, npc, image, width, height);
  const point = geometry.center;
  drawFieldNpcThrusters(
    context,
    npc.hardpoints,
    geometry,
    npc,
    combatant,
    timeSeconds,
    'below',
    engineEffects
  );
  drawFieldShipSprite(
    context,
    shipLighting,
    image,
    npc.hardpoints,
    geometry,
    FIELD_SHIP_FALLBACK_COLOR
  );
  drawFieldNpcThrusters(
    context,
    npc.hardpoints,
    geometry,
    npc,
    combatant,
    timeSeconds,
    'above',
    engineEffects
  );
  shieldImpacts.draw(
    context,
    combatant ? combatant.shieldImpacts : (npc.shieldImpacts ?? []),
    npc.hardpoints,
    geometry
  );
  if (combatant) {
    drawEmbeddedCombatShipTelemetry(context, combatant, geometry, display);
  }
  return { point, geometry };
}
