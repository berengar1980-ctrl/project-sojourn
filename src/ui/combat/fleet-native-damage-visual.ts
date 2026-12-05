import type { StrategicCombatSnapshot } from '../../systems/combat/strategic-combat-types';
import type { ShipScreenGeometry } from '../ships/ship-hardpoint-projector';
import { type CombatHullParticles, drawCombatDamageParticles } from './combat-damage-visual';
import { getShipDefinition } from '../../systems/ships';

type Fighter = StrategicCombatSnapshot['attacker'];

/** Fleet-only particle filter. Shared ships must emit damage effects once. */
export function drawFleetCombatDamageShip(
  context: CanvasRenderingContext2D,
  fighter: Fighter,
  geometry: (fighter: Fighter) => ShipScreenGeometry,
  particles: Map<string, CombatHullParticles>,
  now: number,
  _width: number,
  _height: number,
  hidden: ReadonlySet<string>,
  painted: Set<string>
): void {
  if (fighter.hullHp <= 0 || hidden.has(fighter.id)) {
    particles.delete(fighter.id);
    return;
  }
  if (painted.has(fighter.id)) return;
  painted.add(fighter.id);
  const screen = geometry(fighter);
  const length = getShipDefinition(fighter.shipId)?.nominalLengthMeters ?? 60;
  drawCombatDamageParticles(
    context,
    fighter,
    screen,
    particles,
    now,
    null,
    undefined,
    length,
    screen.width / length
  );
}

export function drawFleetCombatDamagePair(
  context: CanvasRenderingContext2D,
  combatants: readonly [Fighter, Fighter],
  geometryFor: (combatant: Fighter) => ShipScreenGeometry,
  particlesById: Map<string, CombatHullParticles>,
  now: number,
  width: number,
  height: number,
  hiddenIds: ReadonlySet<string> = new Set(),
  paintedIds: Set<string> = new Set()
): void {
  for (const fighter of combatants) {
    drawFleetCombatDamageShip(
      context,
      fighter,
      geometryFor,
      particlesById,
      now,
      width,
      height,
      hiddenIds,
      paintedIds
    );
  }
}

/** Keep the shared-actor rule outside the already lengthy overlay painter. */
export function drawFleetDuelDamage(
  context: CanvasRenderingContext2D,
  duel: StrategicCombatSnapshot,
  supporting: boolean,
  geometry: (combatant: Fighter) => ShipScreenGeometry,
  particles: Map<string, CombatHullParticles>,
  now: number,
  width: number,
  height: number,
  hidden: ReadonlySet<string> = new Set(),
  painted: Set<string> = new Set()
): void {
  if (supporting) {
    drawFleetCombatDamageShip(
      context,
      duel.attacker,
      geometry,
      particles,
      now,
      width,
      height,
      hidden,
      painted
    );
  } else {
    drawFleetCombatDamagePair(
      context,
      [duel.attacker, duel.defender],
      geometry,
      particles,
      now,
      width,
      height,
      hidden,
      painted
    );
  }
}
