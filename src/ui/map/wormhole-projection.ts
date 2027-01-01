import type { WorldPoint } from '../../core/world-types';
import {
  projectSpaceOffset,
  transformSpacePlane,
  type SpaceViewOrientation,
} from '../space/space-view-projection';

const TAU = Math.PI * 2;
const FLAT: SpaceViewOrientation = { yaw: 0, tilt: 0 };
// The generator's metal ring is at 0.78 of its symbol radius.
const APERTURE = 0.69;
const LENGTH = 2.15;
const SEGMENTS = 32;
const STRANDS = 7;

interface TunnelSection extends WorldPoint {
  readonly radius: number;
}

/** Cross-sections lie behind the generator's XY ring, along its negative Z axis. */
export function wormholeSection(
  radius: number,
  depth: number,
  orientation: SpaceViewOrientation
): TunnelSection {
  const offset = projectSpaceOffset(
    radius * 0.34 * depth * depth,
    radius * 0.12 * depth * depth,
    -radius * LENGTH * depth,
    orientation
  );
  return {
    x: offset.x,
    y: offset.y,
    radius: radius * APERTURE * (0.12 + 0.88 * Math.pow(1 - depth, 1.65)),
  };
}

function ellipse(context: CanvasRenderingContext2D, section: TunnelSection, tilt: number): void {
  context.beginPath();
  context.ellipse(section.x, section.y, section.radius, section.radius * Math.cos(tilt), 0, 0, TAU);
}

function drawTunnelVolume(
  context: CanvasRenderingContext2D,
  radius: number,
  orientation: SpaceViewOrientation
): void {
  // The tapered envelope remains visible even when looking across the ring rather than into it.
  context.beginPath();
  for (let i = 0; i <= 16; i++) {
    const section = wormholeSection(radius, i / 16, orientation);
    if (i === 0) context.moveTo(section.x - section.radius, section.y);
    else context.lineTo(section.x - section.radius, section.y);
  }
  for (let i = 16; i >= 0; i--) {
    const section = wormholeSection(radius, i / 16, orientation);
    context.lineTo(section.x + section.radius, section.y);
  }
  context.closePath();
  context.fillStyle = 'rgba(27,43,76,0.65)';
  context.fill();
  // Dark translucent cross-sections form a continuous throat instead of an opaque cone.
  for (let i = 16; i >= 0; i--) {
    const section = wormholeSection(radius, i / 16, orientation);
    ellipse(context, section, orientation.tilt);
    context.fillStyle = i === 0 ? 'rgba(5,12,29,0.58)' : 'rgba(6,15,34,0.12)';
    context.fill();
  }
}

function drawPulseRings(
  context: CanvasRenderingContext2D,
  radius: number,
  orientation: SpaceViewOrientation,
  time: number
): void {
  const cycle = (((time * 0.42) % 1) + 1) % 1;
  for (let i = 0; i < 9; i++) {
    const depth = (i + cycle) / 9;
    const section = wormholeSection(radius, depth, orientation);
    const fade = Math.sin(Math.PI * depth);
    ellipse(context, section, orientation.tilt);
    context.strokeStyle = 'rgba(109,172,255,' + fade * 0.42 + ')';
    context.lineWidth = Math.max(0.55, radius * 0.034 * (1 - depth * 0.65));
    context.stroke();
  }
}

function drawFilaments(
  context: CanvasRenderingContext2D,
  radius: number,
  orientation: SpaceViewOrientation,
  time: number
): void {
  for (let strand = 0; strand < STRANDS; strand++) {
    context.beginPath();
    for (let i = 0; i <= SEGMENTS; i++) {
      const depth = i / SEGMENTS;
      const section = wormholeSection(radius, depth, orientation);
      const angle = (strand * TAU) / STRANDS + depth * TAU * 1.3 - time * 1.55;
      const offset = projectSpaceOffset(
        section.radius * Math.cos(angle),
        section.radius * Math.sin(angle),
        0,
        orientation
      );
      const x = section.x + offset.x;
      const y = section.y + offset.y;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.strokeStyle = strand % 3 === 0 ? 'rgba(171,209,255,.66)' : 'rgba(112,103,236,.40)';
    context.lineWidth = Math.max(0.65, radius * (strand % 3 === 0 ? 0.045 : 0.027));
    context.stroke();
  }
}

function drawMouth(
  context: CanvasRenderingContext2D,
  radius: number,
  orientation: SpaceViewOrientation,
  time: number
): void {
  context.save();
  transformSpacePlane(context, { x: 0, y: 0 }, orientation);
  const mouth = radius * APERTURE;
  const glow = context.createRadialGradient(0, 0, mouth * 0.15, 0, 0, mouth * 1.18);
  glow.addColorStop(0, 'rgba(3,10,26,0.38)');
  glow.addColorStop(0.48, 'rgba(17,44,96,0.08)');
  glow.addColorStop(0.78, 'rgba(69,91,224,0.30)');
  glow.addColorStop(0.92, 'rgba(138,208,255,0.66)');
  glow.addColorStop(1, 'rgba(71,126,255,0)');
  context.fillStyle = glow;
  context.beginPath();
  context.arc(0, 0, mouth * 1.18, 0, TAU);
  context.fill();
  for (let i = 0; i < 3; i++) {
    context.beginPath();
    const phase = (i * TAU) / 3 + time * 0.8;
    context.arc(0, 0, mouth, phase, phase + 1.2);
    context.strokeStyle = 'rgba(190,235,255,.82)';
    context.lineWidth = Math.max(0.65, radius * 0.037);
    context.stroke();
  }
  context.restore();
}

/** One bounded Canvas effect shared by the physical view and the tilted 3D projection. */
export function drawWormholeProjection(
  context: CanvasRenderingContext2D,
  point: WorldPoint,
  radius: number,
  time: number,
  orientation: SpaceViewOrientation = FLAT
): void {
  if (radius <= 0) return;
  context.save();
  context.translate(point.x, point.y);
  drawTunnelVolume(context, radius, orientation);
  drawPulseRings(context, radius, orientation, time);
  drawFilaments(context, radius, orientation, time);
  drawMouth(context, radius, orientation, time);
  context.restore();
}
