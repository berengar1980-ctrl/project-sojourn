import type { ShipHardpoints } from '../../core/ship-types';
import type { StrategicCombatantSnapshot } from '../../systems/combat/strategic-combat-types';
import type { PvPMapCamera } from '../combat/pvp-map-camera';
import { drawEmbeddedCombatShipTelemetry } from '../combat/embedded-combat-ship-telemetry';
import { drawFieldNpcThrusters } from '../combat/embedded-combat-thrusters';
import { drawFieldShipSprite, FIELD_SHIP_FALLBACK_COLOR } from './field-ship-sprite';
import { type FleetDisplayPreferences } from '../combat/fleet-display-menu';
import type { ShipEngineEffectsRenderer } from './ship-engine-effects-renderer';
import type { ShieldImpactRenderer } from './shield-impact-renderer';
import type { ShipLightingRenderer } from './ship-lighting-renderer';
import type { ShipScreenGeometry } from './ship-hardpoint-projector';
import type { ScreenPoint } from '../map/map-camera';

export interface FieldNpcVisualShip {
  readonly position: { readonly x: number; readonly y: number };
  readonly nominalLengthMeters: number;
  readonly spriteAspectRatio: number;
  readonly headingRadians: number;
  readonly speed: number;
  readonly hardpoints: ShipHardpoints;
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
  display: FleetDisplayPreferences,
  kind: 'mining' | 'salvage'
): FieldNpcShipRenderResult {
  const point = camera.worldToScreen(npc.position, width, height);
  const shipWidth = camera.scale(npc.nominalLengthMeters);
  const geometry = {
    center: point,
    width: shipWidth,
    height: shipWidth / npc.spriteAspectRatio,
    angle: npc.headingRadians,
  };
  drawFieldNpcThrusters(
    context,
    npc.hardpoints,
    geometry,
    npc.speed,
    combatant,
    timeSeconds,
    'below',
    engineEffects,
    kind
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
    npc.speed,
    combatant,
    timeSeconds,
    'above',
    engineEffects,
    kind
  );
  if (combatant) {
    shieldImpacts.draw(context, combatant.shieldImpacts, npc.hardpoints, geometry);
    drawEmbeddedCombatShipTelemetry(context, combatant, geometry, display);
  }
  return { point, geometry };
}
