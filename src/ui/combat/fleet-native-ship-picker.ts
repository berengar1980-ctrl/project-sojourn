import type { StrategicCombatSnapshot } from '../../systems/combat/strategic-combat-service';
import type { ShipScreenGeometry } from '../ships/ship-hardpoint-projector';

export function pickNativeCombatShip(
  ships: readonly StrategicCombatSnapshot['attacker'][],
  hiddenShipIds: ReadonlySet<string>,
  x: number,
  y: number,
  geometryOf: (ship: StrategicCombatSnapshot['attacker']) => ShipScreenGeometry
): string | null {
  let selected: { readonly id: string; readonly distance: number } | null = null;
  for (const ship of ships) {
    if (ship.hullHp <= 0 || hiddenShipIds.has(ship.id)) continue;
    const geometry = geometryOf(ship);
    const distance = Math.hypot(x - geometry.center.x, y - geometry.center.y);
    const hitRadius = Math.max(14, Math.max(geometry.width, geometry.height) * 0.48);
    if (distance <= hitRadius && (!selected || distance < selected.distance))
      selected = { id: ship.id, distance };
  }
  return selected?.id ?? null;
}
