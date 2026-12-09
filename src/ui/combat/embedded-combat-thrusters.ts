import type { ShipEffectLayer, ShipHardpoints } from '../../core/ship-types';
import type { ManeuveringShipControls } from '../../core/physical-ship-state';
import type { StrategicCombatantSnapshot } from '../../systems/combat/strategic-combat-types';
import { mainEngineThrust } from '../../systems/ships/ship-maneuver-thrusters';
import { ShipEngineEffectsRenderer } from '../ships/ship-engine-effects-renderer';
import { ShipManeuverEffectsRenderer } from '../ships/ship-maneuver-effects-renderer';
import type { ShipScreenGeometry } from '../ships/ship-hardpoint-projector';

const engines = new ShipEngineEffectsRenderer();
const maneuver = new ShipManeuverEffectsRenderer();

/** Observational rendering only: no inferred thrust from ship velocity. */
export function shipThrusterDemand(ship: Partial<ManeuveringShipControls> & { readonly rcsOnly?: boolean }) {
  const longitudinalThrust = ship.longitudinalThrust ?? 0;
  return {
    intensity: mainEngineThrust(ship),
    demand: {
      turnRateRadiansPerSecond: ship.turnRateRadiansPerSecond ?? 0,
      angularThrust: ship.angularThrust ?? 0,
      lateralThrust: ship.lateralThrust ?? 0,
      longitudinalThrust,
      ...(ship.rcsOnly ? { rcsOnly: true } : {}),
    },
  };
}

function drawPhysicalThrusters(
  context: CanvasRenderingContext2D,
  source: ShipHardpoints,
  geometry: ShipScreenGeometry,
  ship: Partial<ManeuveringShipControls>,
  timeSeconds: number,
  layer: ShipEffectLayer,
  engineRenderer: ShipEngineEffectsRenderer,
  maneuverRenderer: ShipManeuverEffectsRenderer,
  boosted = false
): void {
  const { intensity, demand } = shipThrusterDemand(ship);
  engineRenderer.drawExhaust(context, source, geometry, intensity, timeSeconds, layer, boosted);
  engineRenderer.drawGlow(context, source, geometry, intensity, timeSeconds, layer);
  maneuverRenderer.draw(context, source, geometry, demand, timeSeconds, layer);
}

/** Shared combat RCS and exhaust rendering, including standalone fleet and duel views. */
export function drawEmbeddedCombatThrusters(
  context: CanvasRenderingContext2D,
  source: ShipHardpoints,
  geometry: ShipScreenGeometry,
  combatant: StrategicCombatantSnapshot,
  timeSeconds: number,
  layer: ShipEffectLayer
): void {
  drawPhysicalThrusters(
    context,
    source,
    geometry,
    combatant,
    timeSeconds,
    layer,
    engines,
    maneuver,
    combatant.boostActive
  );
}

/** All mounted fields display the live physical controls of their current owner. */
export function drawFieldPlayerThrusters(
  context: CanvasRenderingContext2D,
  source: ShipHardpoints,
  geometry: ShipScreenGeometry,
  ship: Partial<ManeuveringShipControls>,
  combat: StrategicCombatantSnapshot | null,
  timeSeconds: number,
  layer: ShipEffectLayer,
  engineRenderer: ShipEngineEffectsRenderer,
  maneuverRenderer: ShipManeuverEffectsRenderer
): void {
  if (combat) {
    drawEmbeddedCombatThrusters(context, source, geometry, combat, timeSeconds, layer);
    return;
  }
  drawPhysicalThrusters(
    context,
    source,
    geometry,
    ship,
    timeSeconds,
    layer,
    engineRenderer,
    maneuverRenderer
  );
}

export function drawFieldNpcThrusters(
  context: CanvasRenderingContext2D,
  source: ShipHardpoints,
  geometry: ShipScreenGeometry,
  ship: Partial<ManeuveringShipControls>,
  combat: StrategicCombatantSnapshot | null,
  timeSeconds: number,
  layer: ShipEffectLayer,
  engineRenderer: ShipEngineEffectsRenderer
): void {
  drawFieldPlayerThrusters(
    context,
    source,
    geometry,
    ship,
    combat,
    timeSeconds,
    layer,
    engineRenderer,
    maneuver
  );
}
