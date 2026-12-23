import type { ShipMineDefinition } from '../../core/combat-types';
import type {
  StrategicCombatRuntime,
  CombatPoint,
  StrategicCombatSide,
} from './strategic-combat-types';
import { relativePathDistance } from './combat-tractor-throw-aim';
import { recordRuntimeImpact } from './strategic-combat-runtime';

// The field has already advanced. Sweep both objects over the same interval.
export function mineFieldContact(
  runtime: StrategicCombatRuntime,
  mine: {
    owner: StrategicCombatSide;
    position: CombatPoint;
    definition: ShipMineDefinition;
    armedSeconds: number;
  },
  previous: CombatPoint,
  dt: number
): boolean {
  for (const body of runtime.arena?.asteroids ?? []) {
    const v = body.velocity ?? { x: 0, y: 0 };
    const start = { x: body.position.x - v.x * dt, y: body.position.y - v.y * dt };
    if (
      relativePathDistance(previous, mine.position, start, v, dt) >
      (body.collisionRadius ?? body.radius) + 1.5
    )
      continue;
    if (mine.armedSeconds <= 0)
      recordRuntimeImpact(runtime, {
        serial: ++runtime.impactSerial,
        target: mine.owner === 'attacker' ? 'defender' : 'attacker',
        layer: 'obstacle',
        damage: 0,
        position: { ...mine.position },
        mineBlast: {
          kind: mine.definition.kind,
          radiusMeters: mine.definition.blastRadiusMeters,
          heading: Math.atan2(mine.position.y - previous.y, mine.position.x - previous.x),
        },
      });
    return true;
  }
  return false;
}
