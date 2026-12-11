import type { ShipEffectLayer, ShipHardpoints } from '../../core/ship-types';
import {
  activeManeuverThrusterBursts,
  type ManeuverDemand,
} from '../../systems/ships/ship-maneuver-thrusters';
import { projectHardpoint, type ShipScreenGeometry } from './ship-hardpoint-projector';
import { ThrusterGlowRenderer } from './thruster-glow-renderer';
import { hardpointHullReflection, type HullReflection } from './ship-hull-reflection';

function hashId(id: string): number {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function maneuverFlicker(timeSeconds: number, id: string): number {
  return (
    0.84 +
    Math.sin(timeSeconds * 31 + (hashId(id) % 11)) * 0.12 +
    Math.sin(timeSeconds * 53 + (hashId(id) % 7)) * 0.04
  );
}

export class ShipManeuverEffectsRenderer {
  private readonly glow = new ThrusterGlowRenderer();

  hullReflections(
    source: ShipHardpoints,
    demand: ManeuverDemand,
    timeSeconds: number
  ): readonly HullReflection[] {
    return activeManeuverThrusterBursts(source, demand, timeSeconds).flatMap((burst) => {
      const point = source.maneuverThrusters.find((candidate) => candidate.id === burst.id);
      if (!point) return [];
      const flicker = maneuverFlicker(timeSeconds, point.id);
      const width = point.width / source.sourceWidth;
      const reach = Math.min(0.24, Math.max(0.045, width * 4.5));
      return [
        hardpointHullReflection(
          source,
          point,
          reach * (0.65 + burst.intensity * 0.65) * flicker,
          Math.min(1, burst.intensity * 1.05) * flicker
        ),
      ];
    });
  }

  drawExhaust(
    context: CanvasRenderingContext2D,
    source: ShipHardpoints,
    geometry: ShipScreenGeometry,
    demand: ManeuverDemand,
    timeSeconds: number,
    layer: ShipEffectLayer = 'below'
  ): void {
    const bursts = activeManeuverThrusterBursts(source, demand, timeSeconds);
    for (const burst of bursts) {
      const thruster = source.maneuverThrusters.find((candidate) => candidate.id === burst.id);
      if (!thruster || (thruster.layer ?? 'below') !== layer) continue;
      this.drawThruster(context, source, geometry, thruster, burst.intensity, timeSeconds);
    }
  }

  drawGlow(
    context: CanvasRenderingContext2D,
    source: ShipHardpoints,
    geometry: ShipScreenGeometry,
    demand: ManeuverDemand,
    timeSeconds: number,
    layer: ShipEffectLayer = 'below'
  ): void {
    const bursts = activeManeuverThrusterBursts(source, demand, timeSeconds);
    for (const burst of bursts) {
      const thruster = source.maneuverThrusters.find((candidate) => candidate.id === burst.id);
      if (!thruster || (thruster.layer ?? 'below') !== layer) continue;

      const nozzle = projectHardpoint(thruster, source, geometry);
      const flicker = maneuverFlicker(timeSeconds, thruster.id);
      const nozzleWidth = Math.max(1.5, (thruster.width / source.sourceWidth) * geometry.width);

      this.glow.draw(context, {
        center: nozzle,
        radius: nozzleWidth * 2.7,
        intensity: burst.intensity,
        flicker,
        warmth: 0.08,
      });
    }
  }

  draw(
    context: CanvasRenderingContext2D,
    source: ShipHardpoints,
    geometry: ShipScreenGeometry,
    demand: ManeuverDemand,
    timeSeconds: number,
    layer: ShipEffectLayer = 'below'
  ): void {
    this.drawExhaust(context, source, geometry, demand, timeSeconds, layer);
    this.drawGlow(context, source, geometry, demand, timeSeconds, layer);
  }

  private drawThruster(
    context: CanvasRenderingContext2D,
    source: ShipHardpoints,
    geometry: ShipScreenGeometry,
    thruster: ShipHardpoints['maneuverThrusters'][number],
    intensity: number,
    timeSeconds: number
  ): void {
    const nozzle = projectHardpoint(thruster, source, geometry);
    const exhaustLocal = {
      x: -thruster.forceX,
      y: -thruster.forceY,
    };
    const exhaustWorld = {
      x: exhaustLocal.x * Math.cos(geometry.angle) - exhaustLocal.y * Math.sin(geometry.angle),
      y: exhaustLocal.x * Math.sin(geometry.angle) + exhaustLocal.y * Math.cos(geometry.angle),
    };
    const flicker = maneuverFlicker(timeSeconds, thruster.id);
    const nozzleWidth = Math.max(1.5, (thruster.width / source.sourceWidth) * geometry.width);
    const length = nozzleWidth * (0.3 + intensity * 3) * flicker;
    const tail = {
      x: nozzle.x + exhaustWorld.x * length,
      y: nozzle.y + exhaustWorld.y * length,
    };

    context.save();
    context.lineCap = 'round';
    context.shadowColor = 'rgba(177, 229, 255, .95)';
    context.shadowBlur = 4 + intensity * 5;
    context.strokeStyle = 'rgba(213, 244, 255, ' + (0.15 + intensity * 0.8) + ')';
    context.lineWidth = Math.max(1, nozzleWidth * 0.72);
    context.beginPath();
    context.moveTo(nozzle.x, nozzle.y);
    context.lineTo(tail.x, tail.y);
    context.stroke();

    context.strokeStyle = 'rgba(114, 190, 255, ' + (0.05 + intensity * 0.5) + ')';
    context.lineWidth = Math.max(1, nozzleWidth * 1.35);
    context.beginPath();
    context.moveTo(nozzle.x, nozzle.y);
    context.lineTo(
      nozzle.x + exhaustWorld.x * length * 0.72,
      nozzle.y + exhaustWorld.y * length * 0.72
    );
    context.stroke();
    context.restore();
  }
}
