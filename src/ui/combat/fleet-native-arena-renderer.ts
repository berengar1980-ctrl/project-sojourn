import type { DustShip } from '../space/field-dust-wake';
import { drawFieldDust } from '../space/ambient-clouds';
import { drawAmbientSpaceParticles } from '../space/ambient-space-particles';
import { hash } from './strategic-combat-renderer-math';
import { isSecurityDrone } from '../../core/security-drone';
import type { StrategicCombatSnapshot } from '../../systems/combat/strategic-combat-service';
import { getShipDefinition } from '../../systems/ships';
import type { ShipScreenGeometry } from '../ships/ship-hardpoint-projector';
import {
  beginDetailLighting,
  drawDetailDarkness,
  shipDetailLights,
} from '../space/detail-space-lighting';
import type { ProceduralSpaceBodyRenderer } from '../space/procedural-space-body-renderer';
import { drawCombatAsteroids } from './combat-asteroid-renderer';
import type { CombatAsteroidBackdrop } from './combat-asteroid-backdrop';
import { drawCombatBackground } from './combat-background-renderer';
import type { CombatCamera } from './combat-camera';

export function beginNativeCombatLighting(
  context: CanvasRenderingContext2D,
  model: StrategicCombatSnapshot,
  hiddenIds: ReadonlySet<string>,
  geometry: (ship: StrategicCombatSnapshot['attacker']) => ShipScreenGeometry
): void {
  beginDetailLighting(context, () =>
    [model.attacker, model.defender]
      .filter((ship) => ship.hullHp > 0 && !hiddenIds.has(ship.id) && !isSecurityDrone(ship.id))
      .flatMap((ship) =>
        shipDetailLights(
          geometry(ship),
          ship.shipId,
          getShipDefinition(ship.shipId)?.sprite.hardpoints
        )
      )
  );
}

export function drawNativeCombatArena(
  context: CanvasRenderingContext2D,
  model: StrategicCombatSnapshot,
  camera: CombatCamera,
  backdrop: CombatAsteroidBackdrop,
  bodies: ProceduralSpaceBodyRenderer,
  frame: { width: number; height: number; timeSeconds: number },
  ships: readonly DustShip[]
): void {
  const { width, height, timeSeconds } = frame;
  drawCombatBackground(context, width, height, model.attacker.id, model.defender.id);
  backdrop.draw(width, height, camera);
  drawAmbientSpaceParticles(context, {
    width,
    height,
    offsetX: camera.offsetX,
    offsetY: camera.offsetY,
    timeSeconds,
    density: backdrop.isWreckField ? 0.35 : 0.8,
    seed: model.arena.backdropSeed ?? hash(model.attacker.id + ':' + model.defender.id),
  });
  drawDetailDarkness(context, width, height);
  drawFieldDust(
    context,
    width,
    height,
    model.arena.width,
    model.arena.height,
    (point) => camera.project(point, width, height, model.arena.width, model.arena.height),
    camera.scale(width, height, model.arena.width, model.arena.height),
    model.arena.backdropSeed ?? hash(model.attacker.id + ':' + model.defender.id),
    timeSeconds,
    0.7,
    ships,
    backdrop.isWreckField ? 'wreck' : 'dust'
  );
  drawCombatAsteroids(
    bodies,
    model.arena.asteroids ?? [],
    camera.scale(width, height, model.arena.width, model.arena.height),
    (point) => camera.project(point, width, height, model.arena.width, model.arena.height),
    context,
    timeSeconds
  );
}
