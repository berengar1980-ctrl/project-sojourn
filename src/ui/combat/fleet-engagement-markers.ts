import type { NativeFleetEngagement } from '../../systems/combat/parallel-native-duels';
import type {
  StrategicCombatantSnapshot,
  StrategicCombatSnapshot,
} from '../../systems/combat/strategic-combat-types';
import type { ShipScreenGeometry } from '../ships/ship-hardpoint-projector';
import type { FleetDisplayPreferences } from './fleet-display-menu';
import { paintFleetShipAnnotations } from './fleet-native-ship-annotations';
import { drawCombatRamEffect } from './combat-ram-effect-renderer';

export interface FleetShipBadge {
  readonly id: string;
  readonly label: string;
  readonly role: 'duel' | 'support' | 'linked';
}

/** A primary pair shares D1...D5. Additional/reassigned actors get +1...+5. */
export function fleetShipBadges(
  engagements: readonly NativeFleetEngagement[]
): readonly FleetShipBadge[] {
  const byShip = new Map<string, FleetShipBadge>();
  for (const link of engagements) {
    const label = link.role === 'duel' ? 'D' + link.label : '+' + link.label;
    byShip.set(link.sourceId, { id: link.sourceId, label, role: link.role });
    if (link.role === 'duel') {
      byShip.set(link.targetId, { id: link.targetId, label, role: 'duel' });
    }
  }
  return [...byShip.values()];
}

function livingShips(
  duels: readonly StrategicCombatSnapshot[],
  escaped: ReadonlySet<string>
): ReadonlyMap<string, StrategicCombatantSnapshot> {
  const living = new Map<string, StrategicCombatantSnapshot>();
  for (const duel of duels) {
    for (const ship of [duel.attacker, duel.defender]) {
      if (ship.hullHp > 0 && !escaped.has(ship.id)) living.set(ship.id, ship);
    }
  }
  return living;
}

/** Draw behind vessels, never intercepting mouse/drag/zoom input. */
export function paintFleetEngagementLines(
  context: CanvasRenderingContext2D,
  duels: readonly StrategicCombatSnapshot[],
  engagements: readonly NativeFleetEngagement[],
  escaped: ReadonlySet<string>,
  geometry: (ship: StrategicCombatantSnapshot) => ShipScreenGeometry
): void {
  const ships = livingShips(duels, escaped);
  const drawn = new Set<string>();
  context.save();
  for (const link of engagements) {
    const a = ships.get(link.sourceId);
    const b = ships.get(link.targetId);
    if (!a || !b) continue;
    const key = [a.id, b.id].sort().join('|');
    if (drawn.has(key)) continue;
    drawn.add(key);
    const start = geometry(a).center;
    const end = geometry(b).center;
    context.beginPath();
    context.setLineDash(link.role === 'duel' ? [] : link.role === 'linked' ? [8, 5] : [5, 7]);
    context.lineWidth = link.role === 'duel' ? 1.1 : 1.8;
    context.strokeStyle =
      link.role === 'linked'
        ? 'rgba(255,76,76,0.92)'
        : link.role === 'support'
          ? 'rgba(255,190,86,0.66)'
          : 'rgba(122,207,227,0.38)';
    context.moveTo(start.x, start.y);
    context.lineTo(end.x, end.y);
    context.stroke();
  }
  context.restore();
}

/** Fixed-pixel badges remain legible at the full 5v5 zoom level. */
export function paintFleetShipBadges(
  context: CanvasRenderingContext2D,
  duels: readonly StrategicCombatSnapshot[],
  engagements: readonly NativeFleetEngagement[],
  escaped: ReadonlySet<string>,
  geometry: (ship: StrategicCombatantSnapshot) => ShipScreenGeometry,
  width: number,
  height: number
): void {
  const ships = livingShips(duels, escaped);
  context.save();
  context.font = 'bold 11px ui-monospace, monospace';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const badge of fleetShipBadges(engagements)) {
    const ship = ships.get(badge.id);
    if (!ship) continue;
    const shape = geometry(ship);
    const x = shape.center.x - Math.min(52, Math.max(23, shape.width * 0.52));
    const y = shape.center.y - Math.min(48, Math.max(22, shape.height * 0.72));
    if (x < -35 || x > width + 35 || y < -35 || y > height + 35) continue;
    const tagWidth = 33;
    const tagHeight = 23;
    context.fillStyle = 'rgba(7,19,26,0.94)';
    context.strokeStyle =
      badge.role === 'linked' ? '#ff5d5d' : badge.role === 'support' ? '#f2bc6a' : '#83d6e7';
    context.lineWidth = 1.7;
    context.fillRect(x - tagWidth / 2, y - tagHeight / 2, tagWidth, tagHeight);
    context.strokeRect(x - tagWidth / 2, y - tagHeight / 2, tagWidth, tagHeight);
    context.fillStyle =
      badge.role === 'linked' ? '#ffb5b5' : badge.role === 'support' ? '#ffdc9d' : '#e4f9ff';
    context.fillText(badge.label, x, y + 0.5);
  }
  context.restore();
}

/** Keeps FleetCombat's optional line/role overlay state out of the core canvas renderer. */
export class FleetEngagementMarkerPainter {
  private duels: readonly StrategicCombatSnapshot[] = [];
  private engagements: readonly NativeFleetEngagement[] = [];
  private escaped: ReadonlySet<string> = new Set();
  private showLines = true;
  private showBadges = true;
  private display: FleetDisplayPreferences | null = null;
  private cinematic = false;

  setCinematic(active: boolean): void {
    this.cinematic = active;
  }

  update(
    duels: readonly StrategicCombatSnapshot[],
    engagements: readonly NativeFleetEngagement[],
    escaped: ReadonlySet<string>,
    display: FleetDisplayPreferences
  ): void {
    this.duels = duels;
    this.engagements = engagements;
    this.escaped = escaped;
    this.display = display;
    this.showLines = display.lines;
    this.showBadges = display.assignments;
  }

  drawLines(
    context: CanvasRenderingContext2D,
    geometry: (ship: StrategicCombatantSnapshot) => ShipScreenGeometry
  ): void {
    if (this.cinematic || !this.showLines) return;
    paintFleetEngagementLines(context, this.duels, this.engagements, this.escaped, geometry);
  }

  drawBadges(
    context: CanvasRenderingContext2D,
    geometry: (ship: StrategicCombatantSnapshot) => ShipScreenGeometry
  ): void {
    if (this.cinematic || !this.showBadges) return;
    const rect = context.canvas.getBoundingClientRect();
    paintFleetShipBadges(
      context,
      this.duels,
      this.engagements,
      this.escaped,
      geometry,
      rect.width,
      rect.height
    );
  }

  paintAnnotations(
    context: CanvasRenderingContext2D,
    ship: StrategicCombatantSnapshot,
    geometry: ShipScreenGeometry,
    hullRatio: number,
    visualElapsed: number
  ): void {
    if (this.cinematic) drawCombatRamEffect(context, ship, geometry, visualElapsed);
    else paintFleetShipAnnotations(context, ship, geometry, hullRatio, visualElapsed, this.display);
  }
}
