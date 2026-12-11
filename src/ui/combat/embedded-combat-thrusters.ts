import type { ShipEffectLayer, ShipHardpoints } from '../../core/ship-types';
import type { ManeuveringShipControls } from '../../core/physical-ship-state';
import type { StrategicCombatantSnapshot } from '../../systems/combat/strategic-combat-types';
import {
  mainEngineThrust,
  ThrusterPresentation,
} from '../../systems/ships/ship-maneuver-thrusters';
import { ShipEngineEffectsRenderer } from '../ships/ship-engine-effects-renderer';
import { ShipManeuverEffectsRenderer } from '../ships/ship-maneuver-effects-renderer';
import type { ShipScreenGeometry } from '../ships/ship-hardpoint-projector';
import { HullReflectionAfterglow, setThrusterHullReflections } from '../ships/ship-hull-reflection';
import { detailLightingActive } from '../space/detail-space-lighting';

const engines = new ShipEngineEffectsRenderer();
const maneuver = new ShipManeuverEffectsRenderer();

interface ThrusterPresentationEntry {
  readonly presentation: ThrusterPresentation;
  readonly afterglow: HullReflectionAfterglow;
  seenAt: number;
}

interface ThrusterScene {
  readonly ships: Map<string, ThrusterPresentationEntry>;
  lastSweep: number;
}

const scenes = new WeakMap<CanvasRenderingContext2D, ThrusterScene>();

function scenePresentation(
  context: CanvasRenderingContext2D,
  ship: Partial<ManeuveringShipControls> & { readonly id?: string },
  time: number
): ThrusterPresentationEntry {
  let scene = scenes.get(context);
  if (!scene) {
    scene = { ships: new Map(), lastSweep: time };
    scenes.set(context, scene);
  }
  if (time < scene.lastSweep) scene.ships.clear();
  if (time < scene.lastSweep || time - scene.lastSweep >= 1) {
    for (const [id, entry] of scene.ships) {
      if (time - entry.seenAt > 1) scene.ships.delete(id);
    }
    scene.lastSweep = time;
  }
  const key = ship.id ?? 'field-player';
  let entry = scene.ships.get(key);
  if (!entry) {
    entry = {
      presentation: new ThrusterPresentation(),
      afterglow: new HullReflectionAfterglow(),
      seenAt: time,
    };
    scene.ships.set(key, entry);
  }
  entry.seenAt = time;
  return entry;
}

/** Observational rendering only: no inferred thrust from ship velocity. */
export function shipThrusterDemand(ship: Partial<ManeuveringShipControls>) {
  const longitudinalThrust = ship.longitudinalThrust ?? 0;
  return {
    intensity: mainEngineThrust(ship),
    demand: {
      turnRateRadiansPerSecond: ship.turnRateRadiansPerSecond ?? 0,
      angularThrust: ship.angularThrust ?? 0,
      lateralThrust: ship.lateralThrust ?? 0,
      longitudinalThrust,
      ...(ship.cruiseThrust ? { cruiseThrust: true } : {}),
      ...(ship.lateralCruiseThrust ? { lateralCruiseThrust: ship.lateralCruiseThrust } : {}),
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
  const raw = shipThrusterDemand(ship).demand;
  const entry = scenePresentation(context, ship, timeSeconds);
  const demand = entry.presentation.update(source, raw, timeSeconds);
  const intensity = mainEngineThrust(demand);
  if (layer === 'below' && detailLightingActive(context)) {
    const lights = [
      ...engineRenderer.hullReflections(source, intensity, timeSeconds, boosted),
      ...maneuverRenderer.hullReflections(source, demand, timeSeconds),
    ];
    setThrusterHullReflections(geometry, entry.afterglow.update(lights, timeSeconds));
  } else if (layer === 'below') {
    entry.afterglow.reset();
  }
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
