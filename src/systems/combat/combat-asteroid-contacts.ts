import { applyShieldHit } from '../shields/shield-service';
import { resolveShieldCollisions } from '../local-space/local-space-collision';
import { nativeCombatAsteroids, syncCombatAsteroidMotion } from './combat-asteroid-motion';
import { directionalHullDamage } from './strategic-combat-damage';
import type { MutableCombatant, StrategicCombatArenaOptions } from './strategic-combat-types';
import { shipContactMassProperties } from '../../core/ship-contact-mass';
import { getShipDefinition } from '../ships';
import type { AsteroidImpactClaim } from './field-contact-authority';
import { shipPhysicalContactGeometry, shipShieldGeometry } from '../../core/ship-contact-geometry';

export function resolveCombatAsteroidContacts(
  ship: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  claimImpact?: AsteroidImpactClaim
): void {
  if (!arena.asteroids?.length) return;
  const geometry = ship.setup.shieldGeometry;
  const definition = getShipDefinition(ship.setup.shipId);
  const shield = geometry ?? (definition ? shipShieldGeometry(definition) : undefined);
  const length = ship.setup.nominalLengthMeters ?? definition?.nominalLengthMeters ?? 60;
  const contactShield = shield ?? {
    centerOffset: { x: 0, y: 0 },
    radiusX: 30,
    radiusY: 20,
  };
  const native = nativeCombatAsteroids(arena);
  const hits = resolveShieldCollisions(
    ship,
    ship.velocity,
    native,
    shipPhysicalContactGeometry(length, contactShield, ship.shieldHp > 0),
    shipContactMassProperties(length, shield).mass,
    undefined,
    claimImpact ? (asteroid) => claimImpact(ship.setup.id, asteroid.id) : undefined
  );
  native.forEach((body, index) => syncCombatAsteroidMotion(arena.asteroids![index]!, body, arena));
  for (const hit of hits) {
    const damage =
      Math.min(14, Math.max(0, hit.impactSpeed - 7) * 0.22) /
      Math.max(0.1, geometry?.modifier ?? 1);
    if (damage <= 0) continue;
    if (ship.shieldHp <= 0) {
      ship.hullHp = Math.max(0, ship.hullHp - directionalHullDamage(ship, damage, hit.point));
      continue;
    }
    const effect = applyShieldHit(
      { maxHp: Math.max(1, ship.shieldMaxHp), modifier: 1, currentHp: ship.shieldHp },
      {
        source: 'asteroid',
        point: hit.point,
        normal: hit.normal,
        surfaceAnchor: hit.surfaceAnchor,
        directDamage: damage,
      },
      Math.floor((ship.shieldImpacts.length + 1) * 100000 + hit.impactSpeed * 100)
    );
    ship.shieldHp -= effect.absorbedDamage;
    ship.hullHp = Math.max(
      0,
      ship.hullHp - directionalHullDamage(ship, effect.overflowDamage, hit.point)
    );
    ship.shieldImpacts.push(effect.impact);
  }
}
