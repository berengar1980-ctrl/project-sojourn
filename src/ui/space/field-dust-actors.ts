import type { StrategicCombatSnapshot } from '../../systems/combat/strategic-combat-service';
import { getShipDefinition } from '../../systems/ships';
import type { DustShip } from './field-dust-wake';

export function combatDustShips(
  duels: readonly StrategicCombatSnapshot[],
  hidden: ReadonlySet<string> = new Set()
): DustShip[] {
  const ships = new Map<string, DustShip>();
  for (const duel of duels) {
    for (const ship of [duel.attacker, duel.defender]) {
      if (ship.hullHp <= 0 || hidden.has(ship.id)) continue;
      ships.set(ship.id, {
        ...ship,
        nominalLengthMeters: getShipDefinition(ship.shipId)?.nominalLengthMeters ?? 60,
      });
    }
  }
  return [...ships.values()];
}

export function careerDustShips(
  player: Omit<DustShip, 'id'>,
  npcs: readonly DustShip[],
  combat: StrategicCombatSnapshot | null,
  additional: readonly StrategicCombatSnapshot[] = []
): DustShip[] {
  const ships = new Map(npcs.map((ship) => [ship.id, ship]));
  const battleShips = combatDustShips(combat ? [combat, ...additional] : additional);
  for (const ship of battleShips) ships.set(ship.id, ship);
  const combatPlayer = combat && ships.get(combat.attacker.id);
  if (combatPlayer) ships.delete(combatPlayer.id);
  ships.set('field-player', { ...(combatPlayer || player), id: 'field-player' });
  return [...ships.values()];
}
