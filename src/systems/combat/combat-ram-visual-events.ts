import type {
  MutableCombatant,
  StrategicCombatRuntime,
  StrategicCombatSide,
} from './strategic-combat-types';
import {
  combatShieldCenter,
  combatShieldGeometry,
  combatShieldHeading,
} from './strategic-combat-damage';
import { rotate } from './strategic-combat-geometry';

interface RamContactVisual {
  readonly struckSide: StrategicCombatSide;
  readonly struckShielded: boolean;
}

/** Capture the initiator before the physics module clears ramApproach. */
export function captureRamVisuals(
  runtime: StrategicCombatRuntime,
  visualElapsed: number
): RamContactVisual {
  const { attacker, defender } = runtime;
  const attackerRams = attacker.ramApproach?.phase === 'impact';
  const defenderRams = defender.ramApproach?.phase === 'impact';
  if (attackerRams) attacker.ramImpactAt = visualElapsed;
  if (defenderRams) defender.ramImpactAt = visualElapsed;
  const struckSide = defenderRams && !attackerRams ? 'attacker' : 'defender';
  const struck = struckSide === 'attacker' ? attacker : defender;
  return { struckSide, struckShielded: struck.shieldHp > 0 };
}

/**
 * Purely visual spark at the point of contact. Never record a second combat
 * damage/log event or overwrite the last actual weapon impact.
 */
export function emitRamContactSpark(
  runtime: StrategicCombatRuntime,
  visual: RamContactVisual,
  firstDamage: number,
  secondDamage: number
): void {
  if (!runtime.recentImpacts || typeof runtime.impactSerial !== 'number') return;
  const { attacker, defender } = runtime;
  runtime.impactSerial += 1;
  runtime.recentImpacts.push({
    serial: runtime.impactSerial,
    target: visual.struckSide,
    layer: visual.struckShielded ? 'shield' : 'hull',
    damage: visual.struckSide === 'attacker' ? firstDamage : secondDamage,
    position: {
      x: (attacker.position.x + defender.position.x) * 0.5,
      y: (attacker.position.y + defender.position.y) * 0.5,
    },
  });
  if (runtime.recentImpacts.length > 64) runtime.recentImpacts.shift();
}

/** Local, visual-only shield reactions for both active collision envelopes. */
export function flashCombatShipContact(
  first: MutableCombatant,
  second: MutableCombatant,
  normal: { readonly x: number; readonly y: number },
  closing: number,
  firstDamage = 0,
  secondDamage = 0
): void {
  if (closing <= 0.01) return;
  const firstFacing =
    Math.cos(first.headingRadians) * normal.x + Math.sin(first.headingRadians) * normal.y;
  const secondFacing =
    -Math.cos(second.headingRadians) * normal.x - Math.sin(second.headingRadians) * normal.y;
  const headOn = Math.max(0, Math.min(firstFacing, secondFacing));
  const strength = Math.min(1, (closing / 145) * (0.75 + headOn * 0.45));
  for (const [ship, direction, damage] of [
    [first, normal, firstDamage],
    [second, { x: -normal.x, y: -normal.y }, secondDamage],
  ] as const) {
    if (ship.shieldHp <= 0 || !ship.setup || !ship.shieldImpacts) continue;
    const geometry = combatShieldGeometry(ship);
    const heading = combatShieldHeading(ship);
    const local = rotate(direction, -heading);
    const x = local.x / Math.max(1, geometry.radiusX);
    const y = local.y / Math.max(1, geometry.radiusY);
    const length = Math.hypot(x, y) || 1;
    const surfaceAnchor = { x: x / length, y: y / length };
    const center = combatShieldCenter(ship);
    const offset = rotate(
      { x: surfaceAnchor.x * geometry.radiusX, y: surfaceAnchor.y * geometry.radiusY },
      heading
    );
    const flashes = (ship.ramShieldImpacts ??= []);
    flashes.push({
      id: -1 - Math.round((Math.atan2(direction.y, direction.x) + Math.PI) * 1000),
      source: 'ship',
      point: { x: center.x + offset.x, y: center.y + offset.y },
      normal: direction,
      surfaceAnchor,
      damage,
      strength,
      lifetimeSeconds: 0.42 + strength * 0.68,
      ageSeconds: 0,
    });
    if (flashes.length > 8) flashes.shift();
  }
}
